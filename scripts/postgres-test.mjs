import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { saas } from "./local-paths.mjs";
import { migratePostgres } from "../apps/saas/scripts/postgres.mjs";

const { Pool } = createRequire(resolve(saas, "package.json"))("pg");

/** An explicit CI server or a disposable Docker database; never reuse application data. */
export async function startTestPostgres(options = {}) {
  let container;
  let adminUrl = process.env.SEXTANT_TEST_POSTGRES_URL;
  const password = randomBytes(24).toString("hex");
  let admin;
  let closing = false;
  let parsed;
  const database = `sextant_test_${randomBytes(8).toString("hex")}`;
  let created = false;
  async function close() {
    closing = true;
    try {
      if (created) await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
    } finally {
      await admin?.end();
      if (container) execFileSync("docker", ["stop", container], { stdio: "pipe" });
    }
  }
  try {
    if (!adminUrl) {
      container = `sextant-test-${randomBytes(6).toString("hex")}`;
      execFileSync(
        "docker",
        [
          "run",
          "--rm",
          "-d",
          "--name",
          container,
          "-p",
          "127.0.0.1::5432",
          "-e",
          "POSTGRES_USER=sextant_test",
          "-e",
          `POSTGRES_PASSWORD=${password}`,
          "postgres:17-alpine",
        ],
        { stdio: "pipe" },
      );
      const address = execFileSync("docker", ["port", container, "5432/tcp"], {
        encoding: "utf8",
      }).trim();
      adminUrl = `postgresql://sextant_test:${password}@${address}/postgres`;
    }
    parsed = new URL(adminUrl);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
      throw new Error("Test PostgreSQL must be loopback-only");
    admin = new Pool({ connectionString: adminUrl, max: 1, connectionTimeoutMillis: 1000 });
    admin.on("error", (error) => {
      if (closing || error?.code === "57P01") return;
      console.error("PostgreSQL pool error:", error?.code ?? "unknown");
    });
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        await admin.query("SELECT 1");
        ready = true;
        break;
      } catch {
        await new Promise((done) => setTimeout(done, 250));
      }
    }
    if (!ready) throw new Error("Test PostgreSQL did not become ready");
    await admin.query(`CREATE DATABASE "${database}"`);
    created = true;
    parsed.pathname = `/${database}`;
    const url = parsed.toString();
    if (options.migrate !== false) await migratePostgres(url);
    return { url, close };
  } catch {
    try {
      await close();
    } catch {
      /* Preserve the sanitized setup failure. */
    }
    throw new Error("Test PostgreSQL setup failed; verify Docker or the loopback CI service");
  }
}
