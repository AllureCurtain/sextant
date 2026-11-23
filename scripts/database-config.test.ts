import { expect, test } from "vitest";
import {
  databaseBinding,
  databaseProvider,
  postgresUrl,
  stagingDatabase,
  validateHyperdrive,
} from "./database-config.mjs";

const id = "a".repeat(32);
const url = "postgresql://owner:private-password@db.example.com:5432/postgres?sslmode=require";
const config = {
  id,
  caching: { disabled: true },
  origin: {
    scheme: "postgresql",
    host: "db.example.com",
    port: 5432,
    user: "owner",
    database: "postgres",
  },
};

test("only explicit supported providers and a single selected binding are accepted", () => {
  expect(databaseProvider()).toBe("d1");
  expect(() => databaseProvider("supabase")).toThrow();
  expect(
    databaseBinding({
      vars: { DATABASE_PROVIDER: "postgres" },
      hyperdrive: [{ binding: "HYPERDRIVE", id }],
    }).provider,
  ).toBe("postgres");
  expect(() =>
    databaseBinding({ vars: { DATABASE_PROVIDER: "postgres" }, d1_databases: [{ binding: "DB" }] }),
  ).toThrow("HYPERDRIVE");
  expect(() => databaseBinding({ hyperdrive: [{ binding: "HYPERDRIVE", id }] })).toThrow("DB");
});

test("local URLs cannot reach hosted databases and hosted URLs require TLS without parameter overrides", () => {
  expect(postgresUrl("postgres://owner:password@127.0.0.1/app", { local: true }).hostname).toBe(
    "127.0.0.1",
  );
  for (const value of [url, "file:///etc/passwd", "postgres://owner@127.0.0.1/app"])
    expect(() => postgresUrl(value, { local: true })).toThrow();
  for (const value of [
    url.replace("sslmode=require", "sslmode=disable"),
    url + "&host=elsewhere",
    url + "&sslmode=disable",
    url.replace("db.example.com", "localhost"),
    "private-password",
  ])
    expect(() => postgresUrl(value)).toThrow();
  expect(postgresUrl(url).hostname).toBe("db.example.com");
});

test("Hyperdrive requires caching disabled and exactly the migration database origin", () => {
  expect(() => validateHyperdrive(JSON.stringify(config), id, url)).not.toThrow();
  for (const invalid of [
    { ...config, id: "b".repeat(32) },
    { ...config, caching: { disabled: false } },
    { ...config, caching: {} },
    ...["host", "port", "database", "user", "scheme"].map((field) => ({
      ...config,
      origin: { ...config.origin, [field]: "other" },
    })),
  ])
    expect(() => validateHyperdrive(JSON.stringify(invalid), id, url)).toThrow();
  expect(() => validateHyperdrive("private-password", id, url)).toThrow("provider values omitted");
});

test("PostgreSQL staging uses separate names/state and rejects known production resources", () => {
  expect(stagingDatabase({})).toMatchObject({
    provider: "d1",
    directory: "staging",
    prefix: "sextant-staging",
  });
  const env = {
    STAGING_DATABASE_PROVIDER: "postgres",
    STAGING_HYPERDRIVE_ID: id,
    STAGING_DATABASE_MIGRATION_URL: url,
  };
  expect(stagingDatabase(env)).toMatchObject({
    provider: "postgres",
    directory: "staging-postgres",
    prefix: "sextant-staging-postgres",
  });
  expect(() => stagingDatabase({ ...env, HYPERDRIVE_ID: id })).toThrow("dedicated staging");
  expect(() =>
    stagingDatabase({
      ...env,
      DATABASE_MIGRATION_URL: url.replace("private-password", "other-password"),
    }),
  ).toThrow("dedicated staging");
});
