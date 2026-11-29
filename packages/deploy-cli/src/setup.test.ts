import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import {
  configureContent,
  configureSaas,
  isMissingWorkerError,
  parseConfig,
  projectSettings,
  runSetup,
  type RunOptions,
} from "./setup.js";

const repository = resolve(import.meta.dirname, "../../..");
const source = readFileSync(resolve(repository, "apps/saas/wrangler.jsonc"), "utf8");
const content = readFileSync(resolve(repository, "apps/content/wrangler.toml"), "utf8");
const settings = projectSettings("New Project", "test-account");
const databaseId = "11111111-1111-4111-8111-111111111111";
const kvId = "1".repeat(32);

function fixture(reuse = false, existingSecret = false) {
  const root = resolve(repository, ".sextant.local/fixture-only");
  const files = new Map([
    [resolve(root, "apps/saas/wrangler.jsonc"), source],
    [resolve(root, "apps/content/wrangler.toml"), content],
  ]);
  const writes: string[] = [];
  const calls: { args: string[]; options: RunOptions }[] = [];
  const messages: string[] = [];
  let databaseExists = reuse;
  let namespaceExists = reuse;
  return {
    files,
    writes,
    calls,
    messages,
    options: {
      root,
      settings,
      accountId: "a".repeat(32),
      deploy: true,
      dryRun: false,
      read: (path: string) => files.get(path)!,
      write: (path: string, text: string) => {
        writes.push(path);
        files.set(path, text);
      },
      log: (message: string) => messages.push(message),
      run: (args: string[], options: RunOptions = {}) => {
        calls.push({ args, options });
        const command = args.slice(4);
        if (command[0] === "d1" && command[1] === "create") databaseExists = true;
        if (command[0] === "d1" && command[1] === "list")
          return JSON.stringify(
            databaseExists ? [{ name: settings.databaseName, uuid: databaseId }] : [],
          );
        if (command[0] === "r2" && command[1] === "bucket" && command[2] === "list")
          return `Listing buckets...\nname: ${settings.bucketName}${reuse ? "" : "-backup"}\n`;
        if (command[0] === "kv" && command[2] === "create") namespaceExists = true;
        if (command[0] === "kv" && command[2] === "list")
          return JSON.stringify(namespaceExists ? [{ title: settings.kvName, id: kvId }] : []);
        if (command[0] === "secret" && command[1] === "list")
          return JSON.stringify(existingSecret ? [{ name: "BETTER_AUTH_SECRET" }] : []);
        return "";
      },
    },
  };
}

test("already-configured template bindings and origins are replaced by structure, preserving unrelated options", () => {
  const configured = parseConfig(
    configureSaas(source, settings, { databaseId, kvId }, "a".repeat(32)),
  );
  expect(configured).toMatchObject({
    name: settings.saasName,
    account_id: "a".repeat(32),
    d1_databases: [
      {
        binding: "DB",
        database_name: settings.databaseName,
        database_id: databaseId,
        migrations_dir: "drizzle",
      },
    ],
    r2_buckets: [{ binding: "BUCKET", bucket_name: settings.bucketName }],
    kv_namespaces: [{ binding: "KV", id: kvId }],
    vars: { PUBLIC_SITE_URL: settings.saasUrl, APP_ENV: "production" },
    ...(parseConfig(source).ai ? { ai: { binding: "AI" } } : {}),
  });
  expect(configured.ai).toEqual(parseConfig(source).ai);
  const fresh = { ...parseConfig(source), kv_namespaces: undefined };
  expect(
    parseConfig(configureSaas(JSON.stringify(fresh), settings, { databaseId, kvId })).kv_namespaces,
  ).toEqual([{ binding: "KV", id: kvId }]);
});

test("root content name/account change without altering named environments", () => {
  const text = `name = 'old-content'\naccount_id = "${"b".repeat(32)}"\n[env.preview]\nname = "keep-preview"\n`;
  const configured = configureContent(text, settings);
  expect(configured).toContain(`name = "${settings.contentName}"`);
  expect(configured).not.toContain("account_id");
  expect(configured).toContain('name = "keep-preview"');
  expect(() => configureContent('name = "old"\ninvalid = [', settings)).toThrow("Invalid content");
});

test("dry run makes no provider calls or filesystem writes", () => {
  const item = fixture();
  runSetup({ ...item.options, dryRun: true });
  expect(item.calls).toEqual([]);
  expect(item.writes).toEqual([]);
});

test("resource creation precedes correct configuration, remote migrations, secrets and explicit builds/deploys", () => {
  const item = fixture();
  runSetup(item.options);
  const commands = item.calls.map(({ args }) => args.join(" "));
  expect(commands.filter((command) => command.includes(" create "))).toHaveLength(3);
  expect(
    commands
      .filter((command) => command.includes(" create "))
      .every((command) => command.includes("--no-update-config")),
  ).toBe(true);
  expect(
    item.calls
      .filter(({ args }) => args.includes("wrangler"))
      .every(({ options }) => options.env?.CLOUDFLARE_ACCOUNT_ID === "a".repeat(32)),
  ).toBe(true);
  const firstDeploy = commands.findIndex((command) => command.includes("wrangler deploy"));
  expect(
    commands.findIndex((command) => command.includes("migrations apply DB --remote")),
  ).toBeLessThan(firstDeploy);
  expect(
    commands.findIndex((command) => command.includes("secret put BETTER_AUTH_SECRET")),
  ).toBeLessThan(firstDeploy);
  const put = item.calls.find(({ args }) => args.includes("put"))!;
  expect(put.options.private).toBe(true);
  expect(put.options.input!.trim().length).toBeGreaterThanOrEqual(43);
  expect(item.messages.join("\n")).not.toContain(put.options.input!.trim());
  const provision = JSON.parse(item.files.get(item.writes[0])!);
  expect(provision).toEqual({
    name: settings.saasName,
    account_id: "a".repeat(32),
    compatibility_date: "2025-09-02",
  });
  const build = item.calls.find(({ args }) => args[0] === "build:content")!;
  expect(build.options.env).toMatchObject({
    PUBLIC_SITE_URL: settings.contentUrl,
    PUBLIC_SAAS_SITE_URL: settings.saasUrl,
  });
  expect(commands.some((command) => command.includes("apps/saas/dist/server/wrangler.json"))).toBe(
    true,
  );
  expect(
    commands.some((command) => command.includes("apps/content/dist/client/wrangler.json")),
  ).toBe(true);
  expect(item.calls.slice(-2).map(({ args }) => args.at(-1))).toEqual([
    settings.saasUrl,
    settings.contentUrl,
  ]);
});

test("rerunning setup reuses exact resource names and never rotates an existing auth secret", () => {
  const item = fixture(true, true);
  runSetup(item.options);
  const commands = item.calls.map(({ args }) => args.join(" "));
  expect(commands.some((command) => command.includes(" create "))).toBe(false);
  expect(commands.some((command) => command.includes("secret put"))).toBe(false);
});

test("setup-only provisions and migrates locally without hosted migrations, secrets or deployments", () => {
  const item = fixture();
  runSetup({ ...item.options, deploy: false });
  const commands = item.calls.map(({ args }) => args.join(" "));
  expect(commands.filter((command) => command.includes(" create "))).toHaveLength(3);
  expect(commands).toContain("db:migrate:local");
  expect(commands.some((command) => /--remote|secret|build:|wrangler deploy/.test(command))).toBe(
    false,
  );
  expect(item.writes).toHaveLength(3);
});

test("invalid source configuration fails before provisioning or writing", () => {
  const item = fixture();
  item.files.set(resolve(item.options.root, "apps/saas/wrangler.jsonc"), "{ malformed");
  expect(() => runSetup(item.options)).toThrow("Invalid SaaS");
  expect(item.calls).toEqual([]);
  expect(item.writes).toEqual([]);
});

test("unparseable provider output stops before source updates and deployment", () => {
  const item = fixture();
  expect(() => runSetup({ ...item.options, run: () => "not a resource list" })).toThrow(
    "Could not parse Wrangler",
  );
  expect(item.writes).toHaveLength(1);
  expect(item.writes[0]).toContain("-provision.json");
});

test("project and account validation rejects invalid destinations", () => {
  expect(() => projectSettings("!!!", "test-account")).toThrow();
  expect(() => projectSettings("project", "https://other.example")).toThrow();
  expect(() => projectSettings("x".repeat(51), "test-account")).toThrow();
});

test("only Wrangler's exact missing-Worker secret-list error means a new Worker has no secrets", () => {
  const missing = {
    status: 1,
    stderr:
      `Worker "${settings.saasName}" not found.\n\n` +
      "If this is a new Worker, run `wrangler deploy` first to create it.\n",
  };
  expect(isMissingWorkerError(missing, settings.saasName)).toBe(true);
  expect(isMissingWorkerError(missing, "other-saas")).toBe(false);
  expect(
    isMissingWorkerError(
      { status: 1, stderr: "Authentication error [code: 10000]" },
      settings.saasName,
    ),
  ).toBe(false);
  expect(isMissingWorkerError({ status: 1, stderr: "Network error" }, settings.saasName)).toBe(
    false,
  );
});

const postgresOptions = {
  database: "postgres",
  hyperdrive: "c".repeat(32),
  migrationUrl:
    "postgresql://owner:private-test-password@db.example.com:5432/postgres?sslmode=require",
};

test("PostgreSQL setup checks first, never touches D1, keeps credentials private and migrates before deploy", () => {
  const item = fixture();
  runSetup({ ...item.options, ...postgresOptions });
  const commands = item.calls.map(({ args }) => args.join(" "));
  expect(commands[0]).toContain("scripts/database.mjs check");
  expect(item.calls[0].options.private).toBe(true);
  expect(item.calls[0].options.env?.DATABASE_MIGRATION_URL).toBe(postgresOptions.migrationUrl);
  expect(commands.some((command) => /\bd1\b|db:migrate:local/.test(command))).toBe(false);
  expect(commands.filter((command) => command.includes(" create "))).toHaveLength(2);
  expect(commands.findIndex((command) => command.startsWith("db:migrate:remote"))).toBeLessThan(
    commands.findIndex((command) => command.includes("wrangler deploy")),
  );
  expect([...item.files.values(), ...item.messages, ...commands].join("\n")).not.toContain(
    "private-test-password",
  );
  const configured = parseConfig(
    item.files.get(resolve(item.options.root, "apps/saas/wrangler.jsonc"))!,
  );
  expect(configured).toMatchObject({
    vars: { DATABASE_PROVIDER: "postgres" },
    d1_databases: [],
    hyperdrive: [{ binding: "HYPERDRIVE", id: postgresOptions.hyperdrive }],
  });
});

test("failed PostgreSQL preflight cannot write configurations or provision resources", () => {
  const item = fixture();
  expect(() =>
    runSetup({
      ...item.options,
      ...postgresOptions,
      run: () => {
        throw new Error("Preflight rejected");
      },
    }),
  ).toThrow("Preflight rejected");
  expect(item.writes).toEqual([]);
});

test("PostgreSQL dry run and setup-only never migrate a hosted database", () => {
  const dry = fixture();
  runSetup({ ...dry.options, ...postgresOptions, migrationUrl: undefined, dryRun: true });
  expect(dry.calls).toEqual([]);
  expect(dry.writes).toEqual([]);
  const item = fixture();
  runSetup({ ...item.options, ...postgresOptions, deploy: false });
  expect(
    item.calls
      .map(({ args }) => args.join(" "))
      .some((command) => /db:migrate|secret|wrangler deploy/.test(command)),
  ).toBe(false);
});

test("invalid PostgreSQL options fail before any command or write", () => {
  for (const invalid of [
    { database: "unknown" },
    { ...postgresOptions, hyperdrive: "invalid" },
    { ...postgresOptions, migrationUrl: undefined },
    { ...postgresOptions, migrationUrl: "postgresql://owner:secret@host/db" },
  ]) {
    const item = fixture();
    expect(() => runSetup({ ...item.options, ...invalid })).toThrow();
    expect(item.calls).toEqual([]);
    expect(item.writes).toEqual([]);
  }
});

test("changing provider restores the selected binding and preserves unrelated databases", () => {
  const original = parseConfig(source);
  (original.d1_databases as unknown[]).push({ binding: "OTHER", database_id: databaseId });
  const postgres = configureSaas(JSON.stringify(original), settings, {
    hyperdriveId: postgresOptions.hyperdrive,
    kvId,
  });
  expect(parseConfig(postgres).d1_databases).toEqual([
    { binding: "OTHER", database_id: databaseId },
  ]);
  const d1 = parseConfig(configureSaas(postgres, settings, { databaseId, kvId }));
  expect(d1.hyperdrive).toEqual([]);
  expect(d1.vars).toMatchObject({ DATABASE_PROVIDER: "d1" });
  expect(d1.d1_databases).toHaveLength(2);
});

test("provider-double setup preserves paused Cron and omits unselected resources on repeated runs", () => {
  const item = fixture(true, true);
  const path = resolve(item.options.root, "apps/saas/wrangler.jsonc");
  const configured = parseConfig(source);
  configured.triggers = { crons: [] };
  configured.r2_buckets = [];
  configured.kv_namespaces = [];
  configured.queues = { producers: [], consumers: [] };
  delete configured.ai;
  item.files.set(path, JSON.stringify(configured));
  runSetup(item.options);
  runSetup(item.options);
  expect(parseConfig(item.files.get(path)!)).toMatchObject({
    triggers: { crons: [] },
    r2_buckets: [],
    kv_namespaces: [],
  });
  const calls = item.calls.map(({ args }) => args.join(" "));
  expect(calls.some((s) => /r2 bucket|kv namespace|jobs-setup|secret put/.test(s))).toBe(false);
  expect(calls.filter((s) => s.includes("wrangler deploy"))).toHaveLength(4);
});

test("setup retains an existing chosen recovery schedule instead of adding a default", () => {
  const configured = { ...parseConfig(source), triggers: { crons: ["0 * * * *"] } };
  expect(
    parseConfig(configureSaas(JSON.stringify(configured), settings, { databaseId, kvId })).triggers,
  ).toEqual({ crons: ["0 * * * *"] });
});

test("malformed schedules stop before provider calls or writes", () => {
  const item = fixture();
  const path = resolve(item.options.root, "apps/saas/wrangler.jsonc");
  item.files.set(
    path,
    JSON.stringify({ ...parseConfig(source), triggers: { crons: ["*/0 * * * *"] } }),
  );
  expect(() => runSetup(item.options)).toThrow("Cron");
  expect(item.calls).toEqual([]);
  expect(item.writes).toEqual([]);
});

test("deployment receipts require both successful URL checks and a generated project", () => {
  const item = fixture();
  const id = "c".repeat(32);
  item.files.set(resolve(item.options.root, "sextant.project.json"), JSON.stringify({ id }));
  runSetup(item.options);
  const path = resolve(item.options.root, ".sextant.local/adoption-deployment.json");
  expect(JSON.parse(item.files.get(path)!)).toMatchObject({
    version: 1,
    projectId: id,
    database: "d1",
  });
  const failed = fixture();
  failed.files.set(resolve(failed.options.root, "sextant.project.json"), JSON.stringify({ id }));
  expect(() =>
    runSetup({
      ...failed.options,
      run(args, options) {
        if (
          args.at(-1) === settings.contentUrl &&
          args.includes("packages/deploy/src/verify-url.mjs")
        )
          throw new Error("content unavailable");
        return failed.options.run(args, options);
      },
    }),
  ).toThrow("content unavailable");
  expect(failed.files.has(path)).toBe(false);
  const skipped = fixture();
  skipped.files.set(resolve(skipped.options.root, "sextant.project.json"), JSON.stringify({ id }));
  runSetup({ ...skipped.options, deploy: false });
  expect(skipped.files.has(path)).toBe(false);
});
