import { z } from "zod";
import type { Capabilities, Capability } from "@sextant/site-config";

const id = z.string();
const number = z.coerce.number().int();
const account = { id, userId: id.nullable(), createdAt: number };
const scope = (title: string, capability: Capability | null, row: z.ZodObject) => ({
  title,
  capability,
  row,
});

// A scope grants one metadata projection. Keys cannot reach account actions or key management.
export const reports = {
  orders: scope(
    "Orders",
    "billing",
    z.object({
      orderId: id,
      userId: id.nullable(),
      product: id,
      status: id,
      currency: id,
      listCents: number,
      settlementId: id.nullable(),
      paidCents: number.nullable(),
      refundedCents: number.nullable(),
      settledAt: number.nullable(),
      createdAt: number,
      creditStatus: id.optional(),
      expectedCredits: number.optional(),
      grantId: id.nullable().optional(),
      granted: number.nullable().optional(),
      reversed: number.optional(),
      reversalId: id.nullable().optional(),
    }),
  ),
  revenue: scope(
    "Receipts by currency",
    "billing",
    z.object({
      currency: id,
      payments: number,
      paidCents: number,
      refundedCents: number,
      netCents: number,
    }),
  ),
  subscriptions: scope(
    "Subscriptions",
    "billing",
    z.object({
      id,
      orderId: id,
      userId: id.nullable(),
      plan: id.nullable(),
      interval: id.nullable(),
      status: id,
      cancellation: id,
      updatedAt: number,
    }),
  ),
  ledger: scope(
    "Credit ledger",
    "credits",
    z.object({
      ...account,
      kind: id,
      amount: number,
      balance: number,
      debt: number,
      orderId: id.nullable(),
    }),
  ),
  usage: scope("Usage", "credits", z.object({ ...account, credits: number })),
  tasks: scope(
    "AI tasks",
    "ai",
    z.object({ ...account, kind: id, status: id, cost: number, attempts: number }),
  ),
  files: scope("Storage", "files", z.object({ ...account, status: id, bytes: number })),
  keys: scope("User API keys", "apiKeys", z.object({ ...account, status: id })),
  newsletter: scope(
    "Newsletter",
    "newsletter",
    z.object({ id, status: id, attempts: number, subscription: id, createdAt: number }),
  ),
  waitlist: scope("Waitlist", null, z.object({ id, createdAt: number })),
  alerts: scope(
    "Payment alerts",
    "billing",
    z.object({ id, status: id, attempts: number, createdAt: number }),
  ),
  jobs: scope(
    "Mail jobs",
    null,
    z.object({
      id,
      provider: id,
      status: id,
      attempts: number,
      createdAt: number,
      expiresAt: number,
    }),
  ),
  audit: scope(
    "Audit log",
    null,
    z.object({
      actorId: id,
      keyId: id.nullable(),
      operation: id,
      channel: id,
      outcome: id,
      requestId: id,
      createdAt: number,
    }),
  ),
};
export type Report = keyof typeof reports;
export const reportNames = Object.keys(reports) as Report[];
export const reportName = z.enum(reportNames);
export const reportQuery = z.strictObject({
  q: z.string().trim().min(1).max(180).optional().describe("Exact account or record ID"),
  cursor: z.string().min(1).max(2048).optional().describe("Next cursor from a previous result"),
});
export type ReportQuery = z.infer<typeof reportQuery>;
export const reportPage = z.strictObject({
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number().int(), z.null()]))).max(20),
  next: z.string().nullable(),
});
export type ReportPage = z.infer<typeof reportPage>;
export const keyRequest = z.strictObject({
  name: z.string().trim().min(1).max(64),
  scopes: z.array(reportName).min(1).max(reportNames.length),
  days: z.number().int().min(1).max(90),
});
export const keyDetails = z.object({
  id: z.uuid(),
  name: id,
  scopes: z.array(reportName),
  createdAt: number,
  expiresAt: number,
  revokedAt: number.nullable(),
});
export type KeyDetails = z.infer<typeof keyDetails>;
export const keyList = z.object({ keys: z.array(keyDetails), next: z.string().nullable() });
export const keyCreated = z.object({ id: z.uuid(), secret: z.string() });
export const reportList = z.object({ reports: z.array(reportName) });
export const revokeKey = z.strictObject({ id: z.uuid() });
export function visibleReports(capabilities: Capabilities, scopes?: readonly Report[]) {
  return reportNames.filter((name) => {
    const capability = reports[name].capability;
    if (capability && !capabilities[capability]) return false;
    return scopes === undefined || (name !== "audit" && scopes.includes(name));
  });
}

// Better Auth stores comma-separated role tokens. Restricted operators carry
// the admin token for console access plus a read-only profile.
export const adminRoles = [
  "user",
  "admin",
  "admin,support",
  "admin,billing_ops",
  "admin,readonly_admin",
] as const;
export type AdminRole = (typeof adminRoles)[number];
export function adminProfile(role: string | null | undefined) {
  const roles = role?.split(",") ?? [];
  if (!roles.includes("admin")) return null;
  if (roles.includes("support")) return "support";
  if (roles.includes("billing_ops")) return "billing_ops";
  if (roles.includes("readonly_admin")) return "readonly_admin";
  return "admin";
}
export function operatorReports(role: string | null | undefined, capabilities: Capabilities) {
  switch (adminProfile(role)) {
    case "admin":
      return visibleReports(capabilities);
    case "support":
      return visibleReports(capabilities, [
        "orders",
        "subscriptions",
        "ledger",
        "usage",
        "tasks",
        "files",
        "jobs",
      ]);
    case "billing_ops":
      return visibleReports(capabilities, [
        "orders",
        "subscriptions",
        "revenue",
        "ledger",
        "alerts",
      ]);
    case "readonly_admin":
      return visibleReports(capabilities, reportNames);
    default:
      return [];
  }
}
