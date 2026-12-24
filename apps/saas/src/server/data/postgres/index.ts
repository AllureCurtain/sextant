import { planLimits } from "../../../config/entitlements";
import { paymentAlertStore } from "./payment-alerts";

import { AVATAR_PREFIX } from "../../avatar";
import { newsletterStore } from "./newsletter";
import { investigationStore } from "../investigations";
import { adminStore } from "./admin";
import { adminControlStore } from "./admin-control";
import { taskStore } from "./tasks";
import { accountDeletionStore } from "./account-deletion";
import { fileStore } from "./files";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import * as s from "../../../db/postgres-schema";
import { getDb } from "./client";
import {
  consumeCredits,
  expireCredits,
  getOrCreateEntitlement,
  grantCredits,
  listCreditAllocations,
  listCreditLots,
} from "./credits";
import { redemptionStore } from "./redemptions";
import { reconcilePaymentEvent } from "./billing";
import type { AppStore } from "../contracts";

export function createPostgresStore(): AppStore {
  const db = getDb();
  return {
    analytics: {
      async claimEvent(userId, id) {
        const rows = await db
          .insert(s.analyticsEvent)
          .values({ id, userId, createdAt: Date.now() })
          .onConflictDoNothing()
          .returning({ id: s.analyticsEvent.id });
        return rows.length === 1;
      },
      preference: (userId) =>
        db.query.analyticsPreference.findFirst({ where: eq(s.analyticsPreference.userId, userId) }),
      async setPreference(userId, granted, campaign) {
        await db
          .insert(s.analyticsPreference)
          .values({ userId, granted, campaign: granted ? campaign : null, updatedAt: Date.now() })
          .onConflictDoUpdate({
            target: s.analyticsPreference.userId,
            set: { granted, campaign: granted ? campaign : null, updatedAt: Date.now() },
          });
      },
      async activate(userId, now) {
        const rows = await db
          .update(s.analyticsPreference)
          .set({ activatedAt: now })
          .where(
            and(
              eq(s.analyticsPreference.userId, userId),
              eq(s.analyticsPreference.granted, true),
              isNull(s.analyticsPreference.activatedAt),
            ),
          )
          .returning({ userId: s.analyticsPreference.userId });
        return rows.length === 1;
      },
    },
    admin: adminStore(),
    adminControl: adminControlStore(),
    investigations: investigationStore({
      postgres: true,
      rows: async (statement) => (await db.execute(statement)).rows,
      async write(statement, audit) {
        if (!audit) {
          await db.execute(statement);
          return;
        }
        await db.transaction(async (tx) => {
          await tx.execute(statement);
          await tx.execute(audit);
        });
      },
    }),
    paymentAlerts: paymentAlertStore(),
    tasks: taskStore(),
    async health() {
      await db.select({ id: s.user.id }).from(s.user).limit(1);
    },
    accountDeletion: accountDeletionStore(),
    users: {
      find: (id) => db.query.user.findFirst({ where: eq(s.user.id, id) }),
      list: () => db.select().from(s.user),
      async setAvatar(id, fileId) {
        const rows = await db
          .update(s.user)
          .set({ image: fileId ? `${AVATAR_PREFIX}${fileId}` : null, updatedAt: new Date() })
          .where(
            and(
              eq(s.user.id, id),
              isNull(s.user.deletionStartedAt),
              fileId === null
                ? undefined
                : sql`exists(select 1 from ${s.userFile} where ${s.userFile.id} = ${fileId} and ${s.userFile.userId} = ${id} and ${s.userFile.status} = 'ready')`,
            ),
          )
          .returning({ id: s.user.id });
        return rows.length === 1;
      },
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
      lots: listCreditLots,
      allocations: listCreditAllocations,
      expire: expireCredits,
      accounts: () => db.select().from(s.entitlement),
    },
    redemptions: redemptionStore(),
    keys: {
      async create(input) {
        return db.transaction(async (tx) => {
          await tx
            .select({ id: s.user.id })
            .from(s.user)
            .where(eq(s.user.id, input.userId))
            .for("no key update");
          const [account] = await tx
            .select()
            .from(s.entitlement)
            .where(eq(s.entitlement.userId, input.userId))
            .for("share");
          const [usage] = await tx
            .select({ count: sql<number>`count(*)` })
            .from(s.apiKey)
            .where(and(eq(s.apiKey.userId, input.userId), isNull(s.apiKey.revokedAt)));
          if (Number(usage.count) >= planLimits(account).apiKeys) return undefined;
          return (
            await tx
              .insert(s.apiKey)
              .values({ ...input, scopes: input.scopes ?? null })
              .returning()
          )[0];
        });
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
            scopes: s.apiKey.scopes,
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
    files: fileStore(),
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
    newsletter: newsletterStore(),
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
      list: (userId) =>
        db
          .select()
          .from(s.billingOrder)
          .where(eq(s.billingOrder.userId, userId))
          .orderBy(desc(s.billingOrder.createdAt))
          .limit(50),
      async create(input) {
        return db.transaction(async (tx) => {
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${`checkout:${input.userId}`},0))`,
          );
          if (input.mode === "subscription") {
            const active = await tx.query.billingSubscription.findFirst({
              where: and(
                eq(s.billingSubscription.userId, input.userId),
                sql`${s.billingSubscription.status} NOT IN ('canceled','incomplete_expired')`,
              ),
            });
            if (active) return undefined;
          }
          const alias = await tx.query.checkoutRequest.findFirst({
            where: and(
              eq(s.checkoutRequest.userId, input.userId),
              eq(s.checkoutRequest.requestKey, input.requestKey),
            ),
          });
          if (alias)
            return tx.query.billingOrder.findFirst({ where: eq(s.billingOrder.id, alias.orderId) });
          const remember = async (row: typeof s.billingOrder.$inferSelect) => {
            await tx.insert(s.checkoutRequest).values({
              id: crypto.randomUUID(),
              userId: input.userId,
              requestKey: input.requestKey,
              orderId: row.id,
            });
            return row;
          };
          if (input.mode === "subscription") {
            const pending = await tx.query.billingOrder.findFirst({
              where: and(
                eq(s.billingOrder.userId, input.userId),
                eq(s.billingOrder.mode, "subscription"),
                inArray(s.billingOrder.status, ["creating", "pending"]),
              ),
              orderBy: s.billingOrder.createdAt,
            });
            if (pending) return remember(pending);
          }
          const [row] = await tx.insert(s.billingOrder).values(input).returning();
          return remember(row);
        });
      },
      async expire(id, userId) {
        await db
          .update(s.billingOrder)
          .set({ status: "expired", updatedAt: Date.now() })
          .where(
            and(
              eq(s.billingOrder.id, id),
              eq(s.billingOrder.userId, userId),
              inArray(s.billingOrder.status, ["creating", "pending"]),
              isNull(s.billingOrder.initialSettlementKey),
              isNull(s.billingOrder.subscriptionId),
            ),
          );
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
