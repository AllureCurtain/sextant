import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "../../../db/postgres-schema";
import { getEnv } from "../../env";
import { dataContext } from "../context";
import { postgresConnection } from "../config";

function createDatabase() {
  const pool = new Pool({
    connectionString: postgresConnection(getEnv()),
    max: 2,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 10_000,
  });
  let closing = false;
  // node-postgres can receive a final socket-close event during Worker cleanup.
  pool.on("error", () => {
    if (!closing) console.error("Database connection failed");
  });
  dataContext().close.push(async () => {
    closing = true;
    await pool.end();
  });
  return drizzle(pool, { schema });
}
export type PostgresDatabase = ReturnType<typeof createDatabase>;
export type PostgresTransaction = Parameters<Parameters<PostgresDatabase["transaction"]>[0]>[0];

export function getDb(): PostgresDatabase {
  const context = dataContext();
  let db = context.resources.get("postgres") as PostgresDatabase | undefined;
  if (!db) {
    db = createDatabase();
    context.resources.set("postgres", db);
  }
  return db;
}
