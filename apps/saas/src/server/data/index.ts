import { getEnv } from "../env";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createD1Store } from "./d1";
import { getDb as d1 } from "./d1/client";
import { createPostgresStore } from "./postgres";
import { getDb as postgres } from "./postgres/client";
import * as postgresSchema from "../../db/postgres-schema";
import { databaseProvider, postgresConnection } from "./config";
import type { AppStore } from "./contracts";

export function getStore(): AppStore {
  return databaseProvider(getEnv()) === "postgres" ? createPostgresStore() : createD1Store();
}

export function getAuthDatabase() {
  return databaseProvider(getEnv()) === "postgres"
    ? drizzleAdapter(postgres(), { provider: "pg", schema: postgresSchema })
    : drizzleAdapter(d1(), { provider: "sqlite" });
}

export function databaseConfigured() {
  const env = getEnv();
  if (databaseProvider(env) === "d1") return Boolean(env.DB);
  try {
    return Boolean(postgresConnection(env));
  } catch {
    return false;
  }
}
