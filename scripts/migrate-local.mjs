// Keep the established command as an alias for the provider-aware migration runner.
import { parseArgs } from "node:util";
const { values } = parseArgs({ options: { config: { type: "string" } } });
const { migrateDatabase } = await import("./database.mjs");
const { resolve } = await import("node:path");
const { saas } = await import("./local-paths.mjs");
try {
  await migrateDatabase({
    configPath: resolve(
      values.config ?? process.env.SEXTANT_WRANGLER_CONFIG ?? resolve(saas, "wrangler.jsonc"),
    ),
    local: true,
  });
} catch {
  console.error(
    "Local database migration failed; verify provider and local connection configuration",
  );
  process.exitCode = 1;
}
