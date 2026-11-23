export type DatabaseProvider = "d1" | "postgres";
interface DatabaseEnvironment {
  DATABASE_PROVIDER?: string;
  APP_ENV?: string;
  DB?: unknown;
  HYPERDRIVE?: { connectionString: string };
  DATABASE_URL?: string;
}

export function databaseProvider(env: DatabaseEnvironment): DatabaseProvider {
  const provider = env.DATABASE_PROVIDER ?? "d1";
  if (provider !== "d1" && provider !== "postgres") throw new Error("Invalid DATABASE_PROVIDER");
  return provider;
}

/** Hosted Workers use Hyperdrive; direct URLs are restricted to local development. */
export function postgresConnection(env: DatabaseEnvironment): string {
  if (env.HYPERDRIVE?.connectionString) return env.HYPERDRIVE.connectionString;
  if (env.APP_ENV !== "test" && env.APP_ENV !== "development")
    throw new Error("PostgreSQL deployment requires the HYPERDRIVE binding");
  try {
    const url = new URL(env.DATABASE_URL ?? "");
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    )
      throw new Error();
    return url.toString();
  } catch {
    throw new Error("Local PostgreSQL requires a loopback DATABASE_URL");
  }
}
