import { getEnv } from "../env";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createD1Store } from "./d1";
import { getDb } from "./d1/client";
import type { AppStore } from "./contracts";

/** Resolve per request; database clients must never cross Worker request contexts. */
export function getStore(): AppStore {
  return createD1Store();
}

/** Better Auth owns authentication persistence through its official adapter. */
export function getAuthDatabase() {
  return drizzleAdapter(getDb(), { provider: "sqlite" });
}

export const databaseConfigured = () => Boolean(getEnv().DB);
