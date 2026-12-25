import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function migratePostgres(
  connectionString,
  folder = resolve(import.meta.dirname, "../drizzle-postgres"),
) {
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 10_000 });
  let closing = false;
  pool.on("error", (error) => {
    if (closing || error?.code === "57P01") return;
    console.error("PostgreSQL pool error:", error?.code ?? "unknown");
  });
  let client;
  try {
    client = await pool.connect();
    // Serialize migration runners, including first setup before the journal exists.
    await client.query("SELECT pg_advisory_lock(1936029812)");
    await migrate(drizzle(client), { migrationsFolder: folder });
  } finally {
    try {
      if (client) await client.query("SELECT pg_advisory_unlock(1936029812)");
    } finally {
      client?.release();
      closing = true;
      await pool.end();
    }
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const url = process.env.DATABASE_MIGRATION_URL;
  if (!url) throw new Error("Set DATABASE_MIGRATION_URL to the dedicated migration connection");
  try {
    await migratePostgres(url);
    console.log("PostgreSQL migrations applied");
  } catch {
    // Drivers can include credential-bearing connection strings in errors.
    console.error("PostgreSQL migration failed; verify connectivity and migration permissions");
    process.exitCode = 1;
  }
}
