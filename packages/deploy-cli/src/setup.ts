import { cronSchedule } from "../../../scripts/deployment-profile.mjs";
import { jobsConfig } from "../../../scripts/jobs-config.mjs";

import { rateLimitBindings } from "../../../scripts/rate-limit-config.mjs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser";
import { parse as parseToml } from "smol-toml";

import { databaseProvider, hyperdriveId, postgresUrl } from "../../../scripts/database-config.mjs";

type JsonObject = Record<string, unknown>;

export interface ProjectSettings {
  saasName: string;
  contentName: string;
  databaseName: string;
  bucketName: string;
  kvName: string;
  saasUrl: string;
  contentUrl: string;
}

export interface RunOptions {
  capture?: boolean;
  input?: string;
  private?: boolean;
  env?: Record<string, string>;
  missingWorker?: string;
}

export interface SetupOptions {
  root: string;
  settings: ProjectSettings;
  accountId?: string;
  database?: string;
  hyperdrive?: string;
  migrationUrl?: string;
  dryRun: boolean;
  deploy: boolean;
  read: (path: string) => string;
  write: (path: string, text: string) => void;
  run: (args: string[], options?: RunOptions) => string;
  log: (message: string) => void;
}

export function projectSettings(name: string, subdomain: string): ProjectSettings {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!slug || slug.length > 50) throw new Error("Use a project name of 1–50 letters or digits");
  const account = subdomain.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(account))
    throw new Error("Provide the Cloudflare workers.dev subdomain, without a URL or path");
  return {
    saasName: `${slug}-saas`,
    contentName: `${slug}-content`,
    databaseName: `${slug}-db`,
    bucketName: `${slug}-files`,
    kvName: `${slug}-kv`,
    saasUrl: `https://${slug}-saas.${account}.workers.dev`,
    contentUrl: `https://${slug}-content.${account}.workers.dev`,
  };
}

function object(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected an object in deployment configuration or provider output");
  return value as JsonObject;
}

export function parseConfig(text: string): JsonObject {
  const errors: ParseError[] = [];
  const value: unknown = parse(text, errors, { allowTrailingComma: true });
  if (errors.length) throw new Error("Invalid SaaS Wrangler JSONC configuration");
  return object(value);
}

export function isMissingWorkerError(error: unknown, workerName: string): boolean {
  if (!error || typeof error !== "object" || !("status" in error) || error.status !== 1)
    return false;
  if (!("stderr" in error)) return false;
  const stderr = stripVTControlCharacters(
    typeof error.stderr === "string"
      ? error.stderr
      : Buffer.isBuffer(error.stderr)
        ? error.stderr.toString("utf8")
        : "",
  );
  return (
    stderr.includes(`Worker "${workerName}" not found.`) &&
    stderr.includes("If this is a new Worker, run `wrangler deploy` first to create it.")
  );
}

function bindingIndex(config: JsonObject, section: string, binding: string, required: boolean) {
  const rows = config[section] ?? [];
  if (!Array.isArray(rows)) throw new Error(`Invalid ${section} binding configuration`);
  const indexes = rows.flatMap((row, index) => (object(row).binding === binding ? [index] : []));
  if (indexes.length > 1 || (required && indexes.length !== 1))
    throw new Error(`Expected exactly one ${binding} binding`);
  return indexes[0] ?? rows.length;
}

export function configureSaas(
  text: string,
  settings: ProjectSettings,
  resources: {
    databaseId?: string;
    hyperdriveId?: string;
    kvId?: string;
    files?: boolean;
    jobs?: boolean;
  },
  accountId?: string,
) {
  const postgres = resources.hyperdriveId !== undefined;
  if (postgres) hyperdriveId(resources.hyperdriveId);
  if (
    (!postgres &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        resources.databaseId ?? "",
      )) ||
    (resources.kvId !== undefined && !/^[0-9a-f]{32}$/i.test(resources.kvId))
  )
    throw new Error("Provider returned invalid database or namespace ids");
  const config = parseConfig(text);
  const db = bindingIndex(config, "d1_databases", "DB", false);
  const hyperdrive = bindingIndex(config, "hyperdrive", "HYPERDRIVE", false);
  const bucket = bindingIndex(config, "r2_buckets", "BUCKET", resources.files !== false);
  const kv = bindingIndex(config, "kv_namespaces", "KV", false);
  if (config.vars !== undefined) object(config.vars);
  const set = (path: (string | number)[], value: unknown) => {
    text = applyEdits(
      text,
      modify(text, path, value, {
        formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" },
      }),
    );
  };
  const jobs = jobsConfig(settings.saasName);
  const queues = config.queues === undefined ? {} : object(config.queues);
  const producers = (queues.producers ?? []) as JsonObject[];
  const consumers = (queues.consumers ?? []) as JsonObject[];
  if (!Array.isArray(producers) || !Array.isArray(consumers))
    throw new Error("Invalid queue configuration");
  const oldNames = new Set(producers.filter((p) => p.binding === "JOBS").map((p) => p.queue));
  set(
    ["queues", "producers"],
    [
      ...producers.filter((p) => p.binding !== "JOBS"),
      ...(resources.jobs === false ? [] : jobs.producers),
    ],
  );
  set(
    ["queues", "consumers"],
    [
      ...consumers.filter((c) => !oldNames.has(c.queue)),
      ...(resources.jobs === false ? [] : jobs.consumers),
    ],
  );
  const triggers = config.triggers === undefined ? {} : object(config.triggers);
  const crons = triggers.crons ?? [];
  if (!Array.isArray(crons)) throw new Error("Invalid cron configuration");
  crons.forEach(cronSchedule);
  if (crons.length && resources.jobs === false)
    throw new Error("Cron recovery requires the JOBS binding");
  // Re-running setup must preserve an explicitly paused schedule.
  set(["triggers", "crons"], crons);

  set(
    ["ratelimits"],
    rateLimitBindings(settings.saasName, config.ratelimits as unknown[] | undefined),
  );
  set(["name"], settings.saasName);
  set(["account_id"], accountId);
  if (postgres) {
    if (Array.isArray(config.d1_databases) && db < config.d1_databases.length)
      set(["d1_databases", db], undefined);
    set(["hyperdrive", hyperdrive], { binding: "HYPERDRIVE", id: resources.hyperdriveId });
  } else {
    if (Array.isArray(config.hyperdrive) && hyperdrive < config.hyperdrive.length)
      set(["hyperdrive", hyperdrive], undefined);
    set(["d1_databases", db], {
      ...(Array.isArray(config.d1_databases) ? object(config.d1_databases[db] ?? {}) : {}),
      binding: "DB",
      database_name: settings.databaseName,
      database_id: resources.databaseId,
      migrations_dir: "drizzle",
    });
    set(["d1_databases", db, "preview_database_id"], undefined);
  }
  set(["vars", "DATABASE_PROVIDER"], postgres ? "postgres" : "d1");
  set(["vars", "DATABASE_URL"], undefined);
  set(["vars", "DATABASE_MIGRATION_URL"], undefined);
  if (resources.files !== false) {
    set(["r2_buckets", bucket, "bucket_name"], settings.bucketName);
    set(["r2_buckets", bucket, "preview_bucket_name"], undefined);
  } else if (Array.isArray(config.r2_buckets) && bucket < config.r2_buckets.length)
    set(["r2_buckets", bucket], undefined);
  if (resources.kvId) set(["kv_namespaces", kv], { binding: "KV", id: resources.kvId });
  else if (Array.isArray(config.kv_namespaces) && kv < config.kv_namespaces.length)
    set(["kv_namespaces", kv], undefined);
  set(["vars", "PUBLIC_SITE_URL"], settings.saasUrl);
  set(["vars", "APP_ENV"], "production");
  set(["vars", "APP_REVISION"], undefined);
  return text;
}

export function configureContent(text: string, settings: ProjectSettings, accountId?: string) {
  try {
    if (typeof parseToml(text).name !== "string") throw new Error("Missing name");
  } catch {
    throw new Error("Invalid content Wrangler TOML configuration");
  }
  // Edit only root scalars; named environments and other TOML tables stay intact.
  const firstTable = text.search(/^\s*\[/m);
  let header = firstTable < 0 ? text : text.slice(0, firstTable);
  const rest = firstTable < 0 ? "" : text.slice(firstTable);
  const names = header.match(/^name\s*=\s*(?:"[^"]*"|'[^']*')\s*(?:#.*)?$/gm);
  if (names?.length !== 1) throw new Error("Expected one root Worker name in content TOML");
  header = header.replace(
    /^name\s*=\s*(?:"[^"]*"|'[^']*')\s*(?:#.*)?$/m,
    `name = "${settings.contentName}"`,
  );
  header = header.replace(/^account_id\s*=.*(?:\r?\n|$)/gm, "");
  if (accountId) header = `account_id = "${accountId}"\n` + header;
  return header + rest;
}

function jsonList(text: string): JsonObject[] {
  const clean = stripVTControlCharacters(text);
  const start = clean.search(/^(?:\[|{)/m);
  let value: unknown;
  try {
    value = JSON.parse(start < 0 ? clean : clean.slice(start));
  } catch {
    throw new Error("Could not parse Wrangler resource-list output; deployment stopped");
  }
  if (!Array.isArray(value)) throw new Error("Expected a Wrangler resource list");
  return value.map(object);
}

export function runSetup(options: SetupOptions) {
  const { settings, accountId, read, write, run, log } = options;
  const provider = databaseProvider(options.database);
  if (provider === "postgres") {
    hyperdriveId(options.hyperdrive);
    if (options.migrationUrl || !options.dryRun) postgresUrl(options.migrationUrl);
  } else if (options.hyperdrive) throw new Error("Hyperdrive requires --database postgres");
  if (accountId && !/^[0-9a-f]{32}$/i.test(accountId))
    throw new Error("Provide a valid Cloudflare account id");
  const saasConfig = resolve(options.root, "apps/saas/wrangler.jsonc");
  const contentConfig = resolve(options.root, "apps/content/wrangler.toml");
  const sourceSaas = read(saasConfig);
  const sourceContent = read(contentConfig);
  const sourceConfig = parseConfig(sourceSaas);
  const hasBinding = (key: string, name: string) =>
    Array.isArray(sourceConfig[key]) &&
    (sourceConfig[key] as JsonObject[]).some((row) => row.binding === name);
  const useFiles = hasBinding("r2_buckets", "BUCKET");
  const useKv = hasBinding("kv_namespaces", "KV");
  const producers = sourceConfig.queues ? object(sourceConfig.queues).producers : undefined;
  const useJobs = Array.isArray(producers) && producers.some((p) => object(p).binding === "JOBS");
  // Validate both files before provisioning or writing anything.
  configureSaas(
    sourceSaas,
    settings,
    {
      databaseId: "00000000-0000-4000-8000-000000000001",
      hyperdriveId: provider === "postgres" ? options.hyperdrive : undefined,
      kvId: useKv ? "0".repeat(32) : undefined,
      files: useFiles,
      jobs: useJobs,
    },
    accountId,
  );
  configureContent(sourceContent, settings, accountId);
  if (options.dryRun) {
    log(
      `Would find or create ${[provider === "d1" ? settings.databaseName : null, useFiles ? settings.bucketName : null, useKv ? settings.kvName : null, useJobs ? settings.saasName + "-jobs" : null].filter(Boolean).join(", ")}.`,
    );
    log(
      `Would configure ${settings.saasName} and ${settings.contentName} for the selected account.`,
    );
    log(`SaaS origin: ${settings.saasUrl}`);
    log(`Content origin: ${settings.contentUrl}`);
    log(
      provider === "d1"
        ? "Would apply local migrations."
        : "Would validate dedicated Hyperdrive, disabled caching and the migration connection. Local PostgreSQL is managed separately.",
    );
    if (options.deploy)
      log(
        "Would apply remote migrations, ensure an auth secret, build, deploy and verify both sites.",
      );
    log("Dry run: no commands executed and no files written.");
    return;
  }

  const accountEnv: Record<string, string> = accountId ? { CLOUDFLARE_ACCOUNT_ID: accountId } : {};
  if (provider === "postgres") {
    // Read-only validation precedes any resource creation or config write.
    run(["exec", "node", "scripts/database.mjs", "check", "--hyperdrive-id", options.hyperdrive!], {
      private: true,
      env: { ...accountEnv, DATABASE_MIGRATION_URL: options.migrationUrl! },
    });
  }

  // Account-level provisioning must not inherit the source template's account/resources.
  const provisionConfig = resolve(
    options.root,
    ".sextant.local/deploy",
    `${settings.saasName}-provision.json`,
  );
  write(
    provisionConfig,
    JSON.stringify(
      { name: settings.saasName, account_id: accountId, compatibility_date: "2025-09-02" },
      null,
      2,
    ) + "\n",
  );
  const wrangler = (args: string[], config = provisionConfig, extra: RunOptions = {}) =>
    run(["--filter", "@sextant/saas", "exec", "wrangler", ...args, "--config", config], {
      ...extra,
      // Some account-level Wrangler commands deliberately skip config loading.
      env: { ...extra.env, ...accountEnv },
    });
  if (useJobs)
    run(
      [
        "exec",
        "node",
        "scripts/jobs-setup.mjs",
        "--worker",
        settings.saasName,
        "--config",
        provisionConfig,
      ],
      { env: accountEnv },
    );
  let databaseId: string | undefined;
  if (provider === "d1") {
    let databases = jsonList(
      wrangler(["d1", "list", "--json"], provisionConfig, { capture: true }),
    );
    let database = databases.find((row) => row.name === settings.databaseName);
    if (!database) {
      wrangler(["d1", "create", settings.databaseName, "--no-update-config"]);
      databases = jsonList(wrangler(["d1", "list", "--json"], provisionConfig, { capture: true }));
      database = databases.find((row) => row.name === settings.databaseName);
    }
    if (
      typeof database?.uuid !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(database.uuid)
    )
      throw new Error("Could not resolve the project database");
    databaseId = database.uuid;
  }
  if (useFiles) {
    const bucketOutput = stripVTControlCharacters(
      wrangler(["r2", "bucket", "list"], provisionConfig, { capture: true }),
    );
    const buckets = [...bucketOutput.matchAll(/^\s*name:\s*([^\r\n]+)$/gm)].map((match) =>
      match[1].trim(),
    );
    if (!buckets.length && !bucketOutput.includes("Listing buckets..."))
      throw new Error("Could not parse Wrangler bucket-list output; deployment stopped");
    if (!buckets.includes(settings.bucketName))
      wrangler(["r2", "bucket", "create", settings.bucketName, "--no-update-config"]);
  }
  let namespaceId: string | undefined;
  if (useKv) {
    let namespaces = jsonList(
      wrangler(["kv", "namespace", "list"], provisionConfig, { capture: true }),
    );
    let namespace = namespaces.find((row) => row.title === settings.kvName);
    if (!namespace) {
      wrangler(["kv", "namespace", "create", settings.kvName, "--no-update-config"]);
      namespaces = jsonList(
        wrangler(["kv", "namespace", "list"], provisionConfig, { capture: true }),
      );
      namespace = namespaces.find((row) => row.title === settings.kvName);
    }
    if (typeof namespace?.id !== "string")
      throw new Error("Could not resolve the project namespace");
    namespaceId = namespace.id;
  }
  write(
    saasConfig,
    configureSaas(
      sourceSaas,
      settings,
      {
        databaseId,
        hyperdriveId: provider === "postgres" ? options.hyperdrive : undefined,
        kvId: namespaceId,
        files: useFiles,
        jobs: useJobs,
      },
      accountId,
    ),
  );
  write(contentConfig, configureContent(sourceContent, settings, accountId));
  if (provider === "d1") run(["db:migrate:local"], { env: { DATABASE_PROVIDER: "d1" } });
  else
    log(
      "Configure a separate loopback PostgreSQL database for local development; hosted credentials are not written locally.",
    );
  if (!options.deploy) {
    log("Resources and configuration are ready. Deployment was skipped.");
    return;
  }
  if (provider === "d1") wrangler(["d1", "migrations", "apply", "DB", "--remote"], saasConfig);
  else
    run(["db:migrate:remote", "--config", saasConfig], {
      private: true,
      env: {
        ...accountEnv,
        DATABASE_PROVIDER: provider,
        DATABASE_MIGRATION_URL: options.migrationUrl!,
      },
    });
  const secrets = jsonList(
    wrangler(["secret", "list"], saasConfig, {
      capture: true,
      missingWorker: settings.saasName,
    }),
  );
  if (!secrets.some((secret) => secret.name === "BETTER_AUTH_SECRET")) {
    wrangler(["secret", "put", "BETTER_AUTH_SECRET"], saasConfig, {
      input: randomBytes(32).toString("base64url") + "\n",
      capture: true,
      private: true,
    });
    log("Created the missing Worker auth signing secret (value omitted).");
  }
  run(["build:saas"], { env: { SEXTANT_WRANGLER_CONFIG: saasConfig } });
  wrangler(["deploy"], resolve(options.root, "apps/saas/dist/server/wrangler.json"));
  run(["build:content"], {
    env: {
      SEXTANT_WRANGLER_CONFIG: contentConfig,
      PUBLIC_SITE_URL: settings.contentUrl,
      PUBLIC_SAAS_SITE_URL: settings.saasUrl,
    },
  });
  run(
    [
      "--filter",
      "@sextant/content",
      "exec",
      "wrangler",
      "deploy",
      "--config",
      resolve(options.root, "apps/content/dist/client/wrangler.json"),
    ],
    { env: accountEnv },
  );
  for (const url of [settings.saasUrl, settings.contentUrl])
    run(["exec", "node", "packages/deploy/src/verify-url.mjs", url]);
  log("Both sites deployed and verified.");
  // Local evidence only; never transmit project identity or creation progress.
  try {
    const manifest = JSON.parse(read(resolve(options.root, "sextant.project.json")));
    if (/^[a-f0-9]{32}$/.test(manifest.id)) {
      write(
        resolve(options.root, ".sextant.local/adoption-deployment.json"),
        JSON.stringify(
          {
            version: 1,
            projectId: manifest.id,
            verifiedAt: new Date().toISOString(),
            database: provider,
          },
          null,
          2,
        ) + "\n",
      );
      log("Local deployment receipt saved. Run pnpm project:adoption to inspect progress.");
    }
  } catch {
    log("No local adoption receipt saved; deployment remains verified by the checks above.");
  }
}
