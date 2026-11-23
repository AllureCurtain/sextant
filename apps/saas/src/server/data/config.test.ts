import { expect, test } from "vitest";
import { databaseProvider, postgresConnection } from "./config";

test("database selection defaults to D1 and rejects unknown backends", () => {
  expect(databaseProvider({})).toBe("d1");
  expect(databaseProvider({ DATABASE_PROVIDER: "postgres" })).toBe("postgres");
  expect(() => databaseProvider({ DATABASE_PROVIDER: "supabse" })).toThrow(
    "Invalid DATABASE_PROVIDER",
  );
});

test("hosted connections require Hyperdrive and direct development connections stay local", () => {
  const url = "postgresql://owner:secret@localhost:5432/test";
  expect(postgresConnection({ APP_ENV: "test", DATABASE_URL: url })).toBe(url);
  expect(postgresConnection({ HYPERDRIVE: { connectionString: url } })).toBe(url);
  expect(() => postgresConnection({ APP_ENV: "production", DATABASE_URL: url })).toThrow(
    "HYPERDRIVE",
  );
  for (const value of [
    "invalid",
    "https://localhost/db",
    "postgres://owner:secret@remote.example/db",
  ]) {
    expect(() => postgresConnection({ APP_ENV: "test", DATABASE_URL: value })).toThrow(
      "loopback DATABASE_URL",
    );
  }
});
