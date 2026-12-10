import { expect, test } from "vitest";
import { compareSchemas } from "./check-schema-parity.mjs";

test("compareSchemas passes when sqliteTable and pgTable definitions match", () => {
  const sqlite = `
    export const project = sqliteTable("project", {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull(),
      createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    });
  `;
  const pg = `
    export const project = pgTable("project", {
      id: text("id").primaryKey(),
      userId: text("user_id").notNull(),
      createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    });
  `;
  expect(compareSchemas(sqlite, pg)).toEqual({
    ok: true,
    tableCount: 1,
    issues: [],
  });
});

test("compareSchemas detects missing Postgres table or drifted columns", () => {
  const sqlite = `
    export const project = sqliteTable("project", {
      id: text("id").primaryKey(),
      slug: text("slug").notNull(),
    });
    export const bookmark = sqliteTable("bookmark", {
      id: text("id").primaryKey(),
    });
  `;
  const pg = `
    export const project = pgTable("project", {
      id: text("id").primaryKey(),
    });
  `;
  const result = compareSchemas(sqlite, pg);
  expect(result.ok).toBe(false);
  expect(result.issues).toEqual([
    'Table "project" ("project") is missing columns in postgres-schema.ts: slug',
    'Table export "bookmark" ("bookmark") exists in src/db/schema.ts (D1) but is missing from src/db/postgres-schema.ts.',
  ]);
});
