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
    }).enableRLS();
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
    }).enableRLS();
  `;
  const result = compareSchemas(sqlite, pg);
  expect(result.ok).toBe(false);
  expect(result.issues).toEqual([
    'Table "project" ("project") is missing columns in postgres-schema.ts: slug',
    'Table export "bookmark" ("bookmark") exists in src/db/schema.ts (D1) but is missing from src/db/postgres-schema.ts.',
  ]);
});

test("compareSchemas fails when a pgTable definition omits .enableRLS()", () => {
  const sqlite = `
    export const project = sqliteTable("project", {
      id: text("id").primaryKey(),
    });
    export const audit = sqliteTable(
      "audit_entry",
      {
        id: text("id").primaryKey(),
        createdAt: integer("created_at").notNull(),
      },
      (t) => [index("audit_created_idx").on(t.createdAt)],
    );
  `;
  const pg = `
    export const project = pgTable("project", {
      id: text("id").primaryKey(),
    });
    export const audit = pgTable(
      "audit_entry",
      {
        id: text("id").primaryKey(),
        createdAt: bigint("created_at", { mode: "number" }).notNull(),
      },
      (t) => [index("audit_created_idx").on(t.createdAt)],
    );
  `;
  const result = compareSchemas(sqlite, pg);
  expect(result.ok).toBe(false);
  expect(result.issues).toEqual([
    'Table "project" ("project") in postgres-schema.ts is missing .enableRLS().',
    'Table "audit" ("audit_entry") in postgres-schema.ts is missing .enableRLS().',
  ]);
});
