import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { applyEdits, modify, parse, type ParseError } from "jsonc-parser";
import { parse as parseToml } from "smol-toml";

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
  resources: { databaseId: string; kvId: string },
  accountId?: string,
) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(resources.databaseId) ||
    !/^[0-9a-f]{32}$/i.test(resources.kvId)
  )
    throw new Error("Provider returned invalid database or namespace ids");
  const config = parseConfig(text);
  const db = bindingIndex(config, "d1_databases", "DB", true);
  const bucket = bindingIndex(config, "r2_buckets", "BUCKET", true);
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
  set(["name"], settings.saasName);
  set(["account_id"], accountId);
  set(["d1_databases", db, "database_name"], settings.databaseName);
  set(["d1_databases", db, "database_id"], resources.databaseId);
  set(["d1_databases", db, "preview_database_id"], undefined);
  set(["r2_buckets", bucket, "bucket_name"], settings.bucketName);
  set(["r2_buckets", bucket, "preview_bucket_name"], undefined);
  set(["kv_namespaces", kv], { binding: "KV", id: resources.kvId });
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
  if (accountId && !/^[0-9a-f]{32}$/i.test(accountId))
    throw new Error("Provide a valid Cloudflare account id");
  const saasConfig = resolve(options.root, "apps/saas/wrangler.jsonc");
  const contentConfig = resolve(options.root, "apps/content/wrangler.toml");
  const sourceSaas = read(saasConfig);
  const sourceContent = read(contentConfig);
  // Validate both files before provisioning or writing anything.
  configureSaas(
    sourceSaas,
    settings,
    { databaseId: "00000000-0000-4000-8000-000000000001", kvId: "0".repeat(32) },
    accountId,
  );
  configureContent(sourceContent, settings, accountId);
  if (options.dryRun) {
    log(
      `Would find or create ${settings.databaseName}, ${settings.bucketName}, ${settings.kvName}.`,
    );
    log(
      `Would configure ${settings.saasName} and ${settings.contentName} for the selected account.`,
    );
    log(`SaaS origin: ${settings.saasUrl}`);
    log(`Content origin: ${settings.contentUrl}`);
    log("Would apply local migrations.");
    if (options.deploy)
      log(
        "Would apply remote migrations, ensure an auth secret, build, deploy and verify both sites.",
      );
    log("Dry run: no commands executed and no files written.");
    return;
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
  const accountEnv: Record<string, string> = accountId ? { CLOUDFLARE_ACCOUNT_ID: accountId } : {};
  const wrangler = (args: string[], config = provisionConfig, extra: RunOptions = {}) =>
    run(["--filter", "@sextant/saas", "exec", "wrangler", ...args, "--config", config], {
      ...extra,
      // Some account-level Wrangler commands deliberately skip config loading.
      env: { ...extra.env, ...accountEnv },
    });
  let databases = jsonList(wrangler(["d1", "list", "--json"], provisionConfig, { capture: true }));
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
  if (typeof namespace?.id !== "string") throw new Error("Could not resolve the project namespace");
  write(
    saasConfig,
    configureSaas(
      sourceSaas,
      settings,
      { databaseId: database.uuid, kvId: namespace.id },
      accountId,
    ),
  );
  write(contentConfig, configureContent(sourceContent, settings, accountId));
  run(["db:migrate:local"]);
  if (!options.deploy) {
    log("Resources and configuration are ready. Deployment was skipped.");
    return;
  }
  wrangler(["d1", "migrations", "apply", "DB", "--remote"], saasConfig);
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
}
