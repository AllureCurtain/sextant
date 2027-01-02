import { capabilities } from "@sextant/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, BookOpen, Coins, KeyRound, Receipt } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge, type BadgeVariant } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "#/components/ui/tabs";
import { adminRoles, reportPage, type AdminRole } from "#/lib/admin-contract";
import { useAdminUser } from "#/lib/api";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import type { AdminUserAction } from "#/server/api";

const ROLE_LABELS: Record<AdminRole, string> = {
  user: "User",
  admin: "Administrator",
  "admin,support": "Support reader",
  "admin,billing_ops": "Billing reader",
  "admin,readonly_admin": "All reports reader",
};

const UP_STATUSES = new Set(["paid", "active", "succeeded", "granted"]);
const WARN_STATUSES = new Set(["pending", "partially_refunded", "open", "creating", "unsettled"]);
const DOWN_STATUSES = new Set(["failed", "revoked", "expired", "refunded", "canceled"]);

function statusBadgeVariant(raw: string): BadgeVariant {
  const normalized = raw.toLowerCase();
  if (UP_STATUSES.has(normalized)) return "up";
  if (WARN_STATUSES.has(normalized)) return "warn";
  if (DOWN_STATUSES.has(normalized)) return "down";
  return "outline";
}

function formatStatusLabel(raw: string): string {
  const cleaned = raw.replaceAll("_", " ").trim();
  if (!cleaned) return "Unknown";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function formatCurrency(cents: number, currency: unknown): string {
  const code =
    typeof currency === "string" && /^[a-zA-Z]{3}$/.test(currency) ? currency.toUpperCase() : "USD";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${code}`;
  }
}

function formatShortDate(ms: unknown): string {
  if (typeof ms !== "number" || !Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export interface UserDetailSheetProps {
  userId: string | null;
  selfId: string;
  onClose: () => void;
  onOpenCreditAdjust?: (userId: string, email: string) => void;
}

/**
 * Right-anchored account inspector sheet with grouped key-value metadata,
 * role/ban/session actions, inline orders and API keys tabs, and credit drill-downs.
 */
export function UserDetailSheet({
  userId,
  selfId,
  onClose,
  onOpenCreditAdjust,
}: UserDetailSheetProps) {
  const client = useQueryClient();
  const ownerId = useAccountId();
  const { data, error, isLoading, refetch } = useAdminUser(userId, Boolean(userId));
  const [activeTab, setActiveTab] = useState("actions");
  const [action, setAction] = useState<AdminUserAction["action"]>("revoke-sessions");
  const [role, setRole] = useState<AdminRole>("user");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("7");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const user = data?.user;

  useEffect(() => {
    setActiveTab("actions");
    setAction("revoke-sessions");
    setRole("user");
    setReason("");
    setDays("7");
    setConfirmed(false);
    setBusy(false);
    setMessage("");
    setFailed(false);
  }, [userId]);

  const ordersQuery = useQuery({
    queryKey: privateQueryKey("admin-user-orders", ownerId, user?.id ?? ""),
    enabled: Boolean(capabilities.billing && ownerId && user?.id && activeTab === "orders"),
    meta: { private: true, ownerId },
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/api/admin/reports/orders?q=${encodeURIComponent(user!.id)}&limit=10`,
        {
          signal,
          headers: { Accept: "application/json" },
        },
      );
      if (!response.ok) {
        throw new Error(`Could not load orders (${response.status}).`);
      }
      return reportPage.parse(await response.json());
    },
  });

  const keysQuery = useQuery({
    queryKey: privateQueryKey("admin-user-keys", ownerId, user?.id ?? ""),
    enabled: Boolean(capabilities.apiKeys && ownerId && user?.id && activeTab === "keys"),
    meta: { private: true, ownerId },
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(
        `/api/admin/reports/keys?q=${encodeURIComponent(user!.id)}&limit=10`,
        {
          signal,
          headers: { Accept: "application/json" },
        },
      );
      if (!response.ok) {
        throw new Error(`Could not load API keys (${response.status}).`);
      }
      return reportPage.parse(await response.json());
    },
  });

  const changeAction = (value: AdminUserAction["action"]) => {
    setAction(value);
    setConfirmed(false);
    setMessage("");
    setFailed(false);
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!userId || !confirmed || busy) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const body: AdminUserAction =
        action === "ban"
          ? {
              action,
              confirmation: "CONFIRM",
              reason,
              expiresInDays: days === "" ? null : Number(days),
            }
          : action === "set-role"
            ? { action, confirmation: "CONFIRM", role }
            : { action, confirmation: "CONFIRM" };
      const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Action failed. Refresh and try again.");
      const predicate = (q: { queryKey: readonly unknown[] }) =>
        typeof q.queryKey[0] === "string" &&
        ["admin-users", "admin-user", "admin-overview"].includes(q.queryKey[0]);
      await client.cancelQueries({ predicate });
      await client.invalidateQueries({ predicate });
      setConfirmed(false);
      setMessage("Account updated. Existing sessions were revoked.");
    } catch (err) {
      setFailed(true);
      setMessage(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={Boolean(userId)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        hideClose
        aria-label="Account details"
        className="w-full max-w-xl overflow-y-auto"
      >
        <SheetHeader className="border-b border-border pr-0 pb-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SheetTitle>Account details</SheetTitle>
              {user && (
                <Badge variant={user.banned ? "down" : "up"}>
                  {user.banned ? "Banned" : "Active"}
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close details
            </Button>
          </div>
          <SheetDescription className="truncate font-mono text-xs text-ink-2 select-text">
            {user ? `${user.email} · ${user.id}` : (userId ?? "Loading account…")}
          </SheetDescription>
        </SheetHeader>

        {isLoading && <p className="py-4 text-sm text-ink-3">Loading account…</p>}

        {error && (
          <div
            role="alert"
            className="space-y-3 rounded-xl border border-down/30 bg-down/5 p-3.5 text-sm text-down"
          >
            <p>{error.message}</p>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry details
            </Button>
          </div>
        )}

        {user && (
          <div className="space-y-4">
            <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/35 px-3.5 text-xs">
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Email</dt>
                <dd className="font-medium break-all text-ink-1 select-text">{user.email}</dd>
              </div>
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Account ID</dt>
                <dd className="font-mono break-all text-ink-2 select-text">{user.id}</dd>
              </div>
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Role / status</dt>
                <dd className="font-medium text-ink-1">
                  {user.role ?? "user"} / {user.banned ? "Banned" : "Active"}
                  {user.deletionStartedAt ? " · Deletion pending" : ""}
                </dd>
              </div>
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Email verification</dt>
                <dd className="text-ink-1">{user.emailVerified ? "Verified" : "Unverified"}</dd>
              </div>
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Plan / credits</dt>
                <dd className="font-mono text-ink-1 tabular-nums">
                  {user.plan ?? "free"} / {user.credits}
                </dd>
              </div>
              <div className="grid gap-1 py-2.5 sm:grid-cols-[8.75rem_1fr] sm:gap-3">
                <dt className="font-medium text-ink-3">Ban reason / expiry</dt>
                <dd className="text-ink-2">
                  {user.banReason ?? "None"} /{" "}
                  {user.banExpires ? new Date(user.banExpires).toLocaleString() : "No expiry"}
                </dd>
              </div>
            </dl>

            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="max-w-full flex-wrap justify-start rounded-lg p-0.5">
                <TabsTrigger value="actions" className="rounded-md px-3 py-1">
                  Actions
                </TabsTrigger>
                <TabsTrigger value="credits" className="rounded-md px-3 py-1">
                  Credits
                </TabsTrigger>
                {capabilities.billing && (
                  <TabsTrigger value="orders" className="rounded-md px-3 py-1">
                    Orders
                  </TabsTrigger>
                )}
                {capabilities.apiKeys && (
                  <TabsTrigger value="keys" className="rounded-md px-3 py-1">
                    API Keys
                  </TabsTrigger>
                )}
              </TabsList>

              <TabsContent value="actions">
                {user.id === selfId ? (
                  <p className="rounded-xl border border-border bg-panel-2/35 px-3.5 py-3 text-xs text-ink-2">
                    Your own administrator account is protected from these changes.
                  </p>
                ) : (
                  <form
                    className="space-y-3.5 pt-1"
                    onSubmit={(event) => {
                      void submit(event);
                    }}
                  >
                    <p className="text-xs leading-relaxed text-ink-3">
                      Every action signs this account out of existing sessions. Review the selected
                      account before confirming.
                    </p>
                    <label className="block text-xs font-medium text-ink-2">
                      Account action
                      <select
                        className="select-control mt-1.5 block w-full"
                        aria-label="Account action"
                        value={action}
                        onChange={(event) =>
                          changeAction(event.target.value as AdminUserAction["action"])
                        }
                        disabled={busy}
                      >
                        <option value="revoke-sessions">Revoke all sessions</option>
                        <option value="set-role">Change role</option>
                        <option value="ban">Ban account</option>
                        <option value="unban">Unban account</option>
                      </select>
                    </label>

                    {action === "set-role" && (
                      <label className="block text-xs font-medium text-ink-2">
                        New role
                        <select
                          className="select-control mt-1.5 block w-full"
                          aria-label="New role"
                          value={role}
                          onChange={(event) => {
                            setRole(event.target.value as AdminRole);
                            setConfirmed(false);
                          }}
                          disabled={busy}
                        >
                          {adminRoles.map((candidate) => (
                            <option key={candidate} value={candidate}>
                              {ROLE_LABELS[candidate]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {action === "ban" && (
                      <div className="grid gap-3.5 sm:grid-cols-2">
                        <label className="text-xs font-medium text-ink-2">
                          Ban reason
                          <Input
                            className="mt-1.5"
                            value={reason}
                            onChange={(event) => {
                              setReason(event.target.value);
                              setConfirmed(false);
                            }}
                            maxLength={240}
                            required
                            disabled={busy}
                          />
                        </label>
                        <label className="text-xs font-medium text-ink-2">
                          Ban duration in days (blank for no expiry)
                          <Input
                            className="mt-1.5 font-mono tabular-nums"
                            type="number"
                            min={1}
                            max={365}
                            value={days}
                            onChange={(event) => {
                              setDays(event.target.value);
                              setConfirmed(false);
                            }}
                            disabled={busy}
                          />
                        </label>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-ink-1">
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-coral-500"
                        checked={confirmed}
                        onChange={(event) => setConfirmed(event.target.checked)}
                        required
                        disabled={busy}
                      />
                      <span>I confirm this action for {user.email}.</span>
                    </label>

                    <Button
                      size="sm"
                      disabled={!confirmed || busy || Boolean(user.deletionStartedAt)}
                      type="submit"
                    >
                      {busy ? "Applying…" : "Apply action"}
                    </Button>
                  </form>
                )}

                {message && (
                  <p
                    className={`mt-3 text-xs font-medium ${failed ? "text-down" : "text-up"}`}
                    role={failed ? "alert" : "status"}
                  >
                    {message}
                  </p>
                )}
              </TabsContent>

              <TabsContent value="credits">
                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/35 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                    <div>
                      <p className="font-medium text-ink-3">Current credit balance</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="font-mono text-lg font-semibold text-ink-1 tabular-nums">
                          {user.credits.toLocaleString()} cr
                        </span>
                        <Badge variant="outline" className="font-mono">
                          {user.plan ?? "free"}
                        </Badge>
                      </div>
                    </div>
                    {capabilities.credits && onOpenCreditAdjust && (
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={() => onOpenCreditAdjust(user.id, user.email)}
                      >
                        <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                        Adjust credits
                      </Button>
                    )}
                  </div>

                  {(capabilities.billing || capabilities.credits) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3">
                      <span className="font-medium text-ink-3">Investigations</span>
                      <div className="flex flex-wrap gap-2">
                        {capabilities.billing && (
                          <Button variant="outline" size="sm" asChild>
                            <Link
                              to={"/admin/billing/orders"}
                              search={{ q: user.id } as never}
                              onClick={onClose}
                            >
                              <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                              Orders
                            </Link>
                          </Button>
                        )}
                        {capabilities.credits && (
                          <Button variant="outline" size="sm" asChild>
                            <Link
                              to={"/admin/credits/ledger"}
                              search={{ q: user.id } as never}
                              onClick={onClose}
                            >
                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                              Credit ledger
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </TabsContent>

              {capabilities.billing && (
                <TabsContent value="orders">
                  <div className="space-y-3 pt-1">
                    {ordersQuery.isPending && (
                      <p className="py-3 text-xs text-ink-3">Loading orders…</p>
                    )}

                    {ordersQuery.isError && (
                      <div
                        role="alert"
                        className="space-y-2.5 rounded-xl border border-down/30 bg-down/5 p-3.5 text-xs text-down"
                      >
                        <p>
                          {ordersQuery.error instanceof Error
                            ? ordersQuery.error.message
                            : "Could not load orders."}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void ordersQuery.refetch()}
                        >
                          Retry
                        </Button>
                      </div>
                    )}

                    {ordersQuery.data && ordersQuery.data.rows.length === 0 && (
                      <p className="rounded-xl border border-border bg-panel-2/35 px-3.5 py-3 text-xs text-ink-3">
                        No orders found for this account.
                      </p>
                    )}

                    {ordersQuery.data && ordersQuery.data.rows.length > 0 && (
                      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/35">
                        {ordersQuery.data.rows.map((row, index) => {
                          const orderId = String(row.orderId ?? row.id ?? index);
                          const status = String(row.status ?? "unknown");
                          const product = String(row.productCode ?? row.product ?? "Order");
                          const amountCents =
                            typeof row.paidCents === "number"
                              ? row.paidCents
                              : typeof row.listCents === "number"
                                ? row.listCents
                                : 0;
                          return (
                            <li
                              key={`${orderId}:${index}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate font-medium text-ink-1">{product}</span>
                                  <Badge variant={statusBadgeVariant(status)}>
                                    {formatStatusLabel(status)}
                                  </Badge>
                                </div>
                                <p className="truncate font-mono text-[11px] text-ink-3 select-text">
                                  {orderId}
                                </p>
                              </div>
                              <div className="text-right font-mono text-xs tabular-nums">
                                <p className="font-semibold text-ink-1">
                                  {formatCurrency(amountCents, row.currency)}
                                </p>
                                <p className="text-[11px] text-ink-3">
                                  {formatShortDate(row.createdAt)}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div>
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          to={"/admin/billing/orders"}
                          search={{ q: user.id } as never}
                          onClick={onClose}
                        >
                          <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open full orders view</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </TabsContent>
              )}

              {capabilities.apiKeys && (
                <TabsContent value="keys">
                  <div className="space-y-3 pt-1">
                    {keysQuery.isPending && (
                      <p className="py-3 text-xs text-ink-3">Loading API keys…</p>
                    )}

                    {keysQuery.isError && (
                      <div
                        role="alert"
                        className="space-y-2.5 rounded-xl border border-down/30 bg-down/5 p-3.5 text-xs text-down"
                      >
                        <p>
                          {keysQuery.error instanceof Error
                            ? keysQuery.error.message
                            : "Could not load API keys."}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void keysQuery.refetch()}
                        >
                          Retry
                        </Button>
                      </div>
                    )}

                    {keysQuery.data && keysQuery.data.rows.length === 0 && (
                      <p className="rounded-xl border border-border bg-panel-2/35 px-3.5 py-3 text-xs text-ink-3">
                        No API keys found for this account.
                      </p>
                    )}

                    {keysQuery.data && keysQuery.data.rows.length > 0 && (
                      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/35">
                        {keysQuery.data.rows.map((row, index) => {
                          const keyId = String(row.id ?? index);
                          const status = String(row.status ?? "unknown");
                          const label =
                            typeof row.name === "string" && row.name.trim()
                              ? row.name
                              : typeof row.prefix === "string" && row.prefix.trim()
                                ? row.prefix
                                : keyId;
                          const secondary =
                            typeof row.name === "string" &&
                            row.name.trim() &&
                            typeof row.prefix === "string" &&
                            row.prefix.trim()
                              ? row.prefix
                              : keyId;
                          const hasLastUsed = typeof row.lastUsedAt === "number";
                          return (
                            <li
                              key={`${keyId}:${index}`}
                              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate font-medium text-ink-1">{label}</span>
                                  <Badge variant={statusBadgeVariant(status)}>
                                    {formatStatusLabel(status)}
                                  </Badge>
                                </div>
                                {secondary !== label && (
                                  <p className="truncate font-mono text-[11px] text-ink-3 select-text">
                                    {secondary}
                                  </p>
                                )}
                              </div>
                              <div className="text-right font-mono text-[11px] text-ink-3 tabular-nums">
                                {hasLastUsed
                                  ? `Last used ${formatShortDate(row.lastUsedAt)}`
                                  : `Created ${formatShortDate(row.createdAt)}`}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div>
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          to={"/admin/operations/user-keys"}
                          search={{ q: user.id } as never}
                          onClick={onClose}
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open full API keys view</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                </TabsContent>
              )}
            </Tabs>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
