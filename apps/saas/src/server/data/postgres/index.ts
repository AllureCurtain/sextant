import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import * as s from "../../../db/postgres-schema";
import { getDb } from "./client";
import { consumeCredits, getOrCreateEntitlement, grantCredits } from "./credits";
import { reconcilePaymentEvent } from "./billing";
import type { AppStore } from "../contracts";

export function createPostgresStore(): AppStore {
  const db = getDb();
  return {
    users: {
      find: (id) => db.query.user.findFirst({ where: eq(s.user.id, id) }),
      list: () => db.select().from(s.user),
    },
    credits: {
      ensure: getOrCreateEntitlement,
      consume: consumeCredits,
      grant: grantCredits,
      list: (userId) =>
        db
          .select()
          .from(s.creditLedger)
          .where(eq(s.creditLedger.userId, userId))
          .orderBy(desc(s.creditLedger.createdAt))
          .limit(100),
      accounts: () => db.select().from(s.entitlement),
    },
    keys: {
      async create(input) {
        await db.insert(s.apiKey).values(input);
        return db.query.apiKey.findFirst({ where: eq(s.apiKey.id, input.id) });
      },
      findByHash: (hash) => db.query.apiKey.findFirst({ where: eq(s.apiKey.keyHash, hash) }),
      findOwned: (id, userId) =>
        db.query.apiKey.findFirst({ where: and(eq(s.apiKey.id, id), eq(s.apiKey.userId, userId)) }),
      list: (userId) =>
        db
          .select({
            id: s.apiKey.id,
            name: s.apiKey.name,
            prefix: s.apiKey.prefix,
            lastUsedAt: s.apiKey.lastUsedAt,
            createdAt: s.apiKey.createdAt,
            revokedAt: s.apiKey.revokedAt,
          })
          .from(s.apiKey)
          .where(eq(s.apiKey.userId, userId))
          .orderBy(desc(s.apiKey.createdAt)),
      async touch(id) {
        await db.update(s.apiKey).set({ lastUsedAt: new Date() }).where(eq(s.apiKey.id, id));
      },
      async revoke(id, userId) {
        await db
          .update(s.apiKey)
          .set({ revokedAt: new Date() })
          .where(and(eq(s.apiKey.id, id), eq(s.apiKey.userId, userId)));
      },
    },
    usage: {
      list: (userId) =>
        db
          .select({
            id: s.usageEvent.id,
            action: s.usageEvent.action,
            creditsUsed: s.usageEvent.creditsUsed,
            metadata: s.usageEvent.metadata,
            createdAt: s.usageEvent.createdAt,
          })
          .from(s.usageEvent)
          .where(eq(s.usageEvent.userId, userId))
          .orderBy(desc(s.usageEvent.createdAt))
          .limit(50),
    },
    notifications: {
      async create(input) {
        await db.insert(s.notification).values(input);
      },
      list: (userId) =>
        db
          .select()
          .from(s.notification)
          .where(eq(s.notification.userId, userId))
          .orderBy(desc(s.notification.createdAt))
          .limit(50),
      findOwned: (id, userId) =>
        db.query.notification.findFirst({
          where: and(eq(s.notification.id, id), eq(s.notification.userId, userId)),
        }),
      async read(id, userId) {
        await db
          .update(s.notification)
          .set({ readAt: new Date() })
          .where(and(eq(s.notification.id, id), eq(s.notification.userId, userId)));
      },
      async readAll(userId) {
        await db
          .update(s.notification)
          .set({ readAt: new Date() })
          .where(and(eq(s.notification.userId, userId), isNull(s.notification.readAt)));
      },
    },
    files: {
      async create(input) {
        await db.insert(s.userFile).values(input);
      },
      list: (userId) =>
        db
          .select()
          .from(s.userFile)
          .where(eq(s.userFile.userId, userId))
          .orderBy(desc(s.userFile.createdAt))
          .limit(100),
      findOwned: (id, userId) =>
        db.query.userFile.findFirst({
          where: and(eq(s.userFile.id, id), eq(s.userFile.userId, userId)),
        }),
      async delete(id, userId) {
        await db
          .delete(s.userFile)
          .where(and(eq(s.userFile.id, id), eq(s.userFile.userId, userId)));
      },
    },
    waitlist: {
      async join(email, source) {
        const created = await db
          .insert(s.waitlistEntry)
          .values({ id: crypto.randomUUID(), email, source })
          .onConflictDoNothing()
          .returning({ id: s.waitlistEntry.id });
        return created.length > 0;
      },
    },
    newsletter: {
      async subscribe(email) {
        const created = await db
          .insert(s.newsletterSubscriber)
          .values({ id: crypto.randomUUID(), email, confirmedAt: new Date() })
          .onConflictDoNothing()
          .returning({ id: s.newsletterSubscriber.id });
        if (!created.length)
          await db
            .update(s.newsletterSubscriber)
            .set({ unsubscribedAt: null })
            .where(eq(s.newsletterSubscriber.email, email));
        return created.length > 0;
      },
      async unsubscribe(email) {
        const updated = await db
          .update(s.newsletterSubscriber)
          .set({ unsubscribedAt: new Date() })
          .where(eq(s.newsletterSubscriber.email, email))
          .returning({ id: s.newsletterSubscriber.id });
        return updated.length > 0;
      },
      list: () => db.select().from(s.newsletterSubscriber),
    },
    products: {
      async upsertPrice(item) {
        await db
          .insert(s.product)
          .values(item)
          .onConflictDoUpdate({
            target: s.product.code,
            set: { stripePriceId: item.stripePriceId },
          });
      },
      list: () => db.select().from(s.product).where(eq(s.product.active, true)),
    },
    orders: {
      findOwned: (id, userId) =>
        db.query.billingOrder.findFirst({
          where: and(eq(s.billingOrder.id, id), eq(s.billingOrder.userId, userId)),
        }),
      findByRequest: (userId, requestKey) =>
        db.query.billingOrder.findFirst({
          where: and(eq(s.billingOrder.userId, userId), eq(s.billingOrder.requestKey, requestKey)),
        }),
      list: (userId) =>
        db
          .select()
          .from(s.billingOrder)
          .where(eq(s.billingOrder.userId, userId))
          .orderBy(desc(s.billingOrder.createdAt))
          .limit(50),
      async hasActiveSubscription(userId) {
        return Boolean(
          await db.query.billingSubscription.findFirst({
            where: and(
              eq(s.billingSubscription.userId, userId),
              inArray(s.billingSubscription.status, [
                "active",
                "trialing",
                "past_due",
                "incomplete",
              ]),
            ),
          }),
        );
      },
      async create(input) {
        await db.insert(s.billingOrder).values(input).onConflictDoNothing();
      },
      async attachCustomer(userId, orderId, customerId) {
        await db
          .update(s.entitlement)
          .set({ stripeCustomerId: customerId })
          .where(eq(s.entitlement.userId, userId));
        await db
          .update(s.billingOrder)
          .set({ customerId })
          .where(and(eq(s.billingOrder.id, orderId), eq(s.billingOrder.userId, userId)));
      },
      async markCheckout(id, sessionId, url) {
        await db
          .update(s.billingOrder)
          .set({
            checkoutSessionId: sessionId,
            checkoutUrl: url,
            status: sql`CASE WHEN ${s.billingOrder.status}='creating' THEN 'pending' ELSE ${s.billingOrder.status} END`,
            updatedAt: Date.now(),
          })
          .where(eq(s.billingOrder.id, id));
      },
    },
    billing: {
      async eventSeen(id) {
        return Boolean(await db.query.stripeEvent.findFirst({ where: eq(s.stripeEvent.id, id) }));
      },
      applyEvent: reconcilePaymentEvent,
    },
  };
}
