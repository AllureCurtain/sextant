import { beforeEach, expect, test, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  remove: vi.fn(),
  exists: vi.fn(() => false),
  wrangler: vi.fn(),
  migrate: vi.fn(async () => {}),
  query: vi.fn(async () => ({})),
  end: vi.fn(async () => {}),
}));
vi.mock("node:fs", () => ({
  readFileSync: fixture.read,
  existsSync: fixture.exists,
  mkdtempSync: () => "/private/preflight",
  writeFileSync: fixture.write,
  rmSync: fixture.remove,
}));
vi.mock("./local-paths.mjs", () => ({
  checkout: "/project",
  saas: "/project/apps/saas",
  state: "/private/state",
  wrangler: fixture.wrangler,
}));
vi.mock("../apps/saas/scripts/postgres.mjs", () => ({ migratePostgres: fixture.migrate }));
vi.mock("node:module", () => ({
  createRequire: () => (name: string) =>
    name === "pg"
      ? {
          Pool: class {
            query = fixture.query;
            end = fixture.end;
          },
        }
      : { parse: (text: string) => JSON.parse(text) },
}));
// JavaScript tooling is exercised as a public command boundary.
// @ts-expect-error Node tooling intentionally has no application type declaration.
import { migrateDatabase, preflightPostgres } from "./database.mjs";

const id = "a".repeat(32);
const url = "postgresql://owner:private-password@db.example.com:5432/app?sslmode=require";
const config = {
  vars: { DATABASE_PROVIDER: "postgres" },
  hyperdrive: [{ binding: "HYPERDRIVE", id }],
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "b".repeat(32));
  vi.stubEnv("DATABASE_PROVIDER", "");
  vi.stubEnv("DATABASE_MIGRATION_URL", url);
  fixture.read.mockReturnValue(JSON.stringify(config));
  fixture.wrangler.mockReturnValue(
    JSON.stringify({
      id,
      caching: { disabled: true },
      origin: {
        scheme: "postgresql",
        host: "db.example.com",
        port: 5432,
        database: "app",
        user: "owner",
      },
    }),
  );
});

test("remote PostgreSQL validates binding, cache, target and connectivity before migration without invoking D1", async () => {
  await migrateDatabase({ configPath: "/config.json" });
  expect(fixture.migrate).toHaveBeenCalledWith(url);
  expect(JSON.parse(fixture.write.mock.calls[0][1])).toMatchObject({ account_id: "b".repeat(32) });
  expect(fixture.remove).toHaveBeenCalledWith("/private/preflight", {
    recursive: true,
    force: true,
  });
  expect(fixture.query).toHaveBeenCalledWith("SELECT 1");
  expect(fixture.wrangler).toHaveBeenCalledOnce();
  expect(fixture.wrangler).toHaveBeenCalledWith(
    ["hyperdrive", "get", id, "--config", "/private/preflight/wrangler.json"],
    {
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  expect(fixture.query.mock.invocationCallOrder[0]).toBeLessThan(
    fixture.migrate.mock.invocationCallOrder[0],
  );
});

test("mismatched provider, cache or migration target cannot apply a migration", async () => {
  vi.stubEnv("DATABASE_PROVIDER", "d1");
  await expect(migrateDatabase({ configPath: "/config.json" })).rejects.toThrow("disagrees");
  expect(fixture.wrangler).not.toHaveBeenCalled();
  vi.stubEnv("DATABASE_PROVIDER", "");
  fixture.wrangler.mockReturnValue(JSON.stringify({ id, caching: { disabled: false } }));
  await expect(migrateDatabase({ configPath: "/config.json" })).rejects.toThrow("caching disabled");
  expect(fixture.migrate).not.toHaveBeenCalled();
});

test("connection failure closes the pool and omits driver details", async () => {
  fixture.query.mockRejectedValueOnce(new Error(url));
  await expect(preflightPostgres(id, url)).rejects.toThrow("connection details omitted");
  expect(fixture.end).toHaveBeenCalledOnce();
  expect(fixture.migrate).not.toHaveBeenCalled();
});

test("D1 remote migrations retain the explicit config and do not connect to PostgreSQL", async () => {
  fixture.read.mockReturnValue(
    JSON.stringify({
      d1_databases: [{ binding: "DB", database_id: "11111111-1111-4111-8111-111111111111" }],
    }),
  );
  await migrateDatabase({ configPath: "/config.json" });
  expect(fixture.wrangler).toHaveBeenCalledWith([
    "d1",
    "migrations",
    "apply",
    "DB",
    "--remote",
    "--config",
    "/config.json",
  ]);
  expect(fixture.query).not.toHaveBeenCalled();
  expect(fixture.migrate).not.toHaveBeenCalled();
});

test("local migration refuses a hosted credential and a different runtime database", async () => {
  vi.stubEnv("DATABASE_PROVIDER", "postgres");
  vi.stubEnv("DATABASE_URL", "postgres://owner:password@127.0.0.1/app");
  await expect(migrateDatabase({ configPath: "/config.json", local: true })).rejects.toThrow(
    "loopback",
  );
  vi.stubEnv("DATABASE_MIGRATION_URL", "postgres://owner:password@127.0.0.1/other");
  await expect(migrateDatabase({ configPath: "/config.json", local: true })).rejects.toThrow(
    "same database",
  );
  expect(fixture.migrate).not.toHaveBeenCalled();
  expect(fixture.wrangler).not.toHaveBeenCalled();
});
