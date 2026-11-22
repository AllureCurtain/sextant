import { eq } from "drizzle-orm";
import { PRODUCTS } from "../../config/products";
import { product } from "../../db/schema";
import { getDb } from "../db";
import { getEnv } from "../env";

/** Price ids are environment configuration; all other catalogue fields are server policy. */
export async function getCatalog() {
  const db = getDb();
  for (const item of Object.values(PRODUCTS)) {
    const stripePriceId = getEnv()[item.priceEnv] || null;
    await db
      .insert(product)
      .values({ ...item, stripePriceId })
      .onConflictDoUpdate({ target: product.code, set: { stripePriceId } });
  }
  return db.select().from(product).where(eq(product.active, true));
}
