import { stripVTControlCharacters } from "node:util";

export function databaseProvider(value = "d1") {
  if (value !== "d1" && value !== "postgres") throw new Error("Invalid DATABASE_PROVIDER");
  return value;
}

export function postgresUrl(value, { local = false } = {}) {
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.username ||
      !url.password ||
      !url.hostname ||
      url.pathname.length < 2 ||
      url.hash ||
      url.searchParams.getAll("sslmode").length > 1 ||
      [...url.searchParams.keys()].some((key) => key !== "sslmode") ||
      (local && !loopback) ||
      (!local &&
        (loopback || !["require", "verify-full"].includes(url.searchParams.get("sslmode"))))
    )
      throw new Error();
    // Decode now so malformed escapes cannot leak the input through a later error.
    decodeURIComponent(url.username);
    decodeURIComponent(url.password);
    decodeURIComponent(url.pathname.slice(1));
    return url;
  } catch {
    throw new Error(
      local
        ? "Local PostgreSQL requires a complete loopback connection URL"
        : "Hosted PostgreSQL requires a complete non-loopback connection URL with sslmode=require or verify-full",
    );
  }
}

export function hyperdriveId(value) {
  if (typeof value !== "string" || !/^[0-9a-f]{32}$/i.test(value))
    throw new Error("Provide a valid HYPERDRIVE_ID");
  return value;
}

export function validateHyperdrive(text, id, migrationUrl) {
  const url = postgresUrl(migrationUrl);
  let config;
  try {
    const clean = stripVTControlCharacters(text);
    const begin = clean.search(/^\{/m);
    config = JSON.parse(begin < 0 ? clean : clean.slice(begin));
  } catch {
    throw new Error("Could not parse Hyperdrive configuration (provider values omitted)");
  }
  if (config?.id !== hyperdriveId(id) || config?.caching?.disabled !== true)
    throw new Error(
      "Use the selected dedicated Hyperdrive configuration with query caching disabled",
    );
  const origin = config.origin;
  if (
    !origin ||
    !["postgres", "postgresql"].includes(origin.scheme) ||
    typeof origin.host !== "string" ||
    origin.host.toLowerCase() !== url.hostname.toLowerCase() ||
    Number(origin.port) !== Number(url.port || 5432) ||
    origin.database !== decodeURIComponent(url.pathname.slice(1)) ||
    origin.user !== decodeURIComponent(url.username)
  )
    throw new Error(
      "Hyperdrive origin and migration connection must use the same host, port, database and owner",
    );
}

export function databaseBinding(config) {
  const provider = databaseProvider(config.vars?.DATABASE_PROVIDER);
  const rows = provider === "d1" ? config.d1_databases : config.hyperdrive;
  const name = provider === "d1" ? "DB" : "HYPERDRIVE";
  const bindings = Array.isArray(rows) ? rows.filter((row) => row.binding === name) : [];
  if (bindings.length !== 1) throw new Error(`Expected exactly one ${name} binding`);
  if (provider === "postgres") hyperdriveId(bindings[0].id);
  else if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bindings[0].database_id)
  )
    throw new Error("Provide a valid D1 database id");
  return { provider, binding: bindings[0] };
}

export function stagingDatabase(env) {
  const provider = databaseProvider(env.STAGING_DATABASE_PROVIDER || "d1");
  if (provider === "postgres") {
    hyperdriveId(env.STAGING_HYPERDRIVE_ID);
    postgresUrl(env.STAGING_DATABASE_MIGRATION_URL);
    if (env.STAGING_HYPERDRIVE_ID === env.HYPERDRIVE_ID)
      throw new Error("Use a dedicated staging Hyperdrive configuration");
    if (env.DATABASE_MIGRATION_URL) {
      const production = postgresUrl(env.DATABASE_MIGRATION_URL);
      const staging = postgresUrl(env.STAGING_DATABASE_MIGRATION_URL);
      if (production.hostname === staging.hostname && production.pathname === staging.pathname)
        throw new Error("Use a dedicated staging PostgreSQL database");
    }
  }
  return {
    provider,
    directory: provider === "d1" ? "staging" : "staging-postgres",
    prefix: provider === "d1" ? "sextant-staging" : "sextant-staging-postgres",
    hyperdriveId: provider === "postgres" ? env.STAGING_HYPERDRIVE_ID : undefined,
    migrationUrl: provider === "postgres" ? env.STAGING_DATABASE_MIGRATION_URL : undefined,
  };
}
