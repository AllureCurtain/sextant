import { getEnv } from "../../env";
export function requireD1() {
  const db = getEnv().DB;
  if (!db) throw new Error("D1 deployment requires the DB binding");
  return db;
}
