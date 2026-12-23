import { capabilities } from "@sextant/site-config";
import { NewsletterSyncPanel } from "#/components/newsletter-sync-panel";
import { PaymentAlertPanel } from "#/components/payment-alert-panel";
import { StorageMaintenancePanel } from "#/components/storage-maintenance-panel";
import { AdminNavigation, AdminReport, AdminAccess } from "#/components/admin-reports";
import {
  adminProfile,
  operatorReports,
  reportName,
  visibleReports,
  type AdminRole,
  type Report,
} from "#/lib/admin-contract";
import { createFileRoute, redirect, useNavigate, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { authClient } from "#/lib/auth-client";
import { useAdminUser, useAdminUsers, useSessionQuery } from "#/lib/api";
import { getRequestUser, isAdminUser } from "#/lib/auth-server";
import { AppShell } from "#/components/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import type { AdminUserAction, AdminUsersQuery } from "#/server/api";

export const Route = createFileRoute("/admin")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { view?: Report | "access" | "accounts"; q?: string } => {
    const { view, q } = search;
    if (view === undefined || view === "accounts" || view === "access") return { view };
    const name = reportName.safeParse(view);
    if (!name.success || !visibleReports(capabilities).includes(name.data)) throw notFound();
    return { view: name.data, q: typeof q === "string" ? q.slice(0, 180) : undefined };
  },
  beforeLoad: async () => {
    const user = await getRequestUser();
    if (!user) throw redirect({ to: "/login" });
    return { isAdmin: isAdminUser(user) };
  },
  component: Admin,
});

function AccountDetail({ id, self, close }: { id: string; self: string; close: () => void }) {
  const client = useQueryClient();
  const { data, error, isLoading, refetch } = useAdminUser(id, true);
  const [action, setAction] = useState<AdminUserAction["action"]>("revoke-sessions");
  const [role, setRole] = useState<AdminRole>("user");
  const [reason, setReason] = useState("");
  const [days, setDays] = useState("7");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const user = data?.user;

  const changeAction = (value: typeof action) => {
    setAction(value);
    setConfirmed(false);
    setMessage("");
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!confirmed || busy) return;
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
      const response = await fetch(`/api/admin/users/${encodeURIComponent(id)}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Action failed. Refresh and try again.");
      await client.cancelQueries({
        predicate: (q) => ["admin-users", "admin-user"].includes(String(q.queryKey[0])),
      });
      await client.invalidateQueries({
        predicate: (q) => ["admin-users", "admin-user"].includes(String(q.queryKey[0])),
      });
      setConfirmed(false);
      setMessage("Account updated. Existing sessions were revoked.");
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="glass-surface mt-6" aria-label="Account details">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Account details</CardTitle>
          <Button variant="ghost" size="sm" onClick={close}>
            Close details
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-ink-3">Loading account…</p>}
        {error && (
          <div role="alert" className="text-sm text-down">
            {error.message}{" "}
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Retry details
            </Button>
          </div>
        )}
        {user && (
          <>
            <dl className="grid gap-4 rounded-2xl border border-border bg-panel-2/45 p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="label-caps text-ink-3">Email</dt>
                <dd className="mt-1 font-medium text-ink-1">{user.email}</dd>
              </div>
              <div>
                <dt className="label-caps text-ink-3">Account ID</dt>
                <dd className="mt-1 font-mono text-xs break-all text-ink-2">{user.id}</dd>
              </div>
              <div>
                <dt className="label-caps text-ink-3">Role / status</dt>
                <dd className="mt-1 font-medium text-ink-1">
                  {user.role ?? "user"} / {user.banned ? "Banned" : "Active"}
                  {user.deletionStartedAt ? " · Deletion pending" : ""}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-ink-3">Email verification</dt>
                <dd className="mt-1 text-ink-1">
                  {user.emailVerified ? "Verified" : "Unverified"}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-ink-3">Plan / credits</dt>
                <dd className="mt-1 text-ink-1 tabular-nums">
                  {user.plan ?? "free"} / {user.credits}
                </dd>
              </div>
              <div>
                <dt className="label-caps text-ink-3">Ban reason / expiry</dt>
                <dd className="mt-1 text-ink-2">
                  {user.banReason ?? "None"} /{" "}
                  {user.banExpires ? new Date(user.banExpires).toLocaleString() : "No expiry"}
                </dd>
              </div>
            </dl>
            {id === self ? (
              <p className="mt-6 text-sm text-ink-3">
                Your own administrator account is protected from these changes.
              </p>
            ) : (
              <form className="mt-6 space-y-4 border-t border-border pt-5" onSubmit={submit}>
                <p className="text-sm text-ink-3">
                  Every action signs this account out of existing sessions. Review the selected
                  account before confirming.
                </p>
                <label className="block text-sm font-medium text-ink-2">
                  Account action
                  <select
                    className="select-control mt-1.5 block w-full"
                    aria-label="Account action"
                    value={action}
                    onChange={(e) => changeAction(e.target.value as typeof action)}
                    disabled={busy}
                  >
                    <option value="revoke-sessions">Revoke all sessions</option>
                    <option value="set-role">Change role</option>
                    <option value="ban">Ban account</option>
                    <option value="unban">Unban account</option>
                  </select>
                </label>
                {action === "set-role" && (
                  <label className="block text-sm font-medium text-ink-2">
                    New role
                    <select
                      className="select-control mt-1.5 block w-full"
                      aria-label="New role"
                      value={role}
                      onChange={(e) => {
                        setRole(e.target.value as typeof role);
                        setConfirmed(false);
                      }}
                      disabled={busy}
                    >
                      <option value="user">User</option>
                      <option value="admin">Administrator</option>
                      <option value="admin,support">Support reader</option>
                      <option value="admin,billing_ops">Billing reader</option>
                      <option value="admin,readonly_admin">All reports reader</option>
                    </select>
                  </label>
                )}
                {action === "ban" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-medium text-ink-2">
                      Ban reason
                      <Input
                        className="mt-1.5"
                        value={reason}
                        onChange={(e) => {
                          setReason(e.target.value);
                          setConfirmed(false);
                        }}
                        maxLength={240}
                        required
                        disabled={busy}
                      />
                    </label>
                    <label className="text-sm font-medium text-ink-2">
                      Ban duration in days (blank for no expiry)
                      <Input
                        className="mt-1.5"
                        type="number"
                        min={1}
                        max={365}
                        value={days}
                        onChange={(e) => {
                          setDays(e.target.value);
                          setConfirmed(false);
                        }}
                        disabled={busy}
                      />
                    </label>
                  </div>
                )}
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-1">
                  <input
                    type="checkbox"
                    className="mt-1 accent-coral-500"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    required
                    disabled={busy}
                  />
                  I confirm this action for {user.email}.
                </label>
                <Button
                  disabled={!confirmed || busy || Boolean(user.deletionStartedAt)}
                  type="submit"
                >
                  {busy ? "Applying…" : "Apply action"}
                </Button>
              </form>
            )}
            {message && (
              <p
                className={`mt-4 text-sm ${failed ? "text-down" : "text-up"}`}
                role={failed ? "alert" : "status"}
              >
                {message}
              </p>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Admin() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const { data: sessionInfo, isPending: sessionPending } = useSessionQuery();
  const { isAdmin: serverIsAdmin } = Route.useRouteContext();
  const isAdmin = sessionInfo?.isAdmin ?? serverIsAdmin ?? false;
  const role = sessionInfo?.user.role;
  const full = adminProfile(role) === "admin";
  const allowed = operatorReports(role, capabilities);
  const { view = full ? "accounts" : allowed[0], q } = Route.useSearch();
  const [query, setQuery] = useState<AdminUsersQuery>({
    q: "",
    role: "all",
    status: "all",
    limit: 10,
    offset: 0,
  });
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useAdminUsers(
    isAdmin && full && view === "accounts",
    query,
  );

  const filter = (patch: Partial<AdminUsersQuery>) => {
    setQuery((current) => ({ ...current, ...patch, offset: 0 }));
    setSelected(null);
  };

  useEffect(() => {
    if (!isPending && !session) void navigate({ to: "/login" });
  }, [isPending, session, navigate]);

  if (isPending || !session || sessionPending)
    return <main className="mx-auto max-w-4xl px-4 py-24 text-center text-ink-3">Loading…</main>;
  if (
    !sessionInfo ||
    !isAdmin ||
    !view ||
    (!full && (view === "access" || view === "accounts" || !allowed.includes(view)))
  )
    return (
      <main className="mx-auto max-w-4xl px-4 py-24 text-center">
        <h1 className="display-type text-2xl font-bold text-ink-1">Forbidden</h1>
        <p className="mt-2 text-ink-2">This section requires administrator access.</p>
      </main>
    );

  return (
    <AppShell active="admin" title="Admin" email={session.user.email} isAdmin={isAdmin}>
      <AdminNavigation section={view} full={full} allowed={allowed} />
      {view === "access" ? (
        <AdminAccess />
      ) : view !== "accounts" ? (
        <AdminReport full={full} key={JSON.stringify([role, view, q])} name={view} initial={q} />
      ) : (
        <>
          <h1 className="display-type text-2xl font-bold text-ink-1">Users</h1>
          <p className="mt-1 text-sm text-ink-3">
            Search accounts, manage access, and recover background outbox or storage operations.
          </p>
          <Card className="glass-surface mt-6">
            <CardHeader>
              <CardTitle>Accounts</CardTitle>
              <CardDescription>
                Search by name or email. Each page contains at most ten accounts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="mb-5 flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  filter({ q: search });
                }}
              >
                <label className="min-w-52 flex-1 text-sm font-medium text-ink-2">
                  Search accounts
                  <Input
                    className="mt-1.5"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    maxLength={100}
                    placeholder="Name or email"
                  />
                </label>
                <label className="text-sm font-medium text-ink-2">
                  Role
                  <select
                    className="select-control mt-1.5 block"
                    aria-label="Role"
                    value={query.role}
                    onChange={(e) => filter({ role: e.target.value as AdminUsersQuery["role"] })}
                  >
                    <option value="all">All roles</option>
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <label className="text-sm font-medium text-ink-2">
                  Status
                  <select
                    className="select-control mt-1.5 block"
                    aria-label="Status"
                    value={query.status}
                    onChange={(e) =>
                      filter({ status: e.target.value as AdminUsersQuery["status"] })
                    }
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="banned">Banned</option>
                  </select>
                </label>
                <Button type="submit">Search</Button>
              </form>
              {isLoading && (
                <p role="status" className="text-sm text-ink-3">
                  Loading users…
                </p>
              )}
              {error && (
                <div role="alert" className="text-sm text-down">
                  {error.message}{" "}
                  <Button variant="outline" size="sm" onClick={() => void refetch()}>
                    Retry search
                  </Button>
                </div>
              )}
              {data && (
                <>
                  <div className="-mx-6 overflow-x-auto">
                    <table aria-label="Accounts" className="w-full min-w-[720px] text-sm">
                      <thead>
                        <tr className="border-y border-border bg-panel-2/65 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase">
                          {[
                            "Name",
                            "Email",
                            "Role",
                            "Status",
                            "Plan",
                            "Credits",
                            "Joined",
                            "Details",
                          ].map((label) => (
                            <th key={label} className="px-4 py-3">
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {data.users.map((user) => (
                          <tr key={user.id} className="transition-colors hover:bg-panel-2/50">
                            <td className="px-4 py-3 font-medium text-ink-1">{user.name}</td>
                            <td className="px-4 py-3 text-ink-2">{user.email}</td>
                            <td className="px-4 py-3 text-ink-1">{user.role ?? "user"}</td>
                            <td
                              className={`px-4 py-3 font-medium ${
                                user.banned ? "text-down" : "text-up"
                              }`}
                            >
                              {user.banned ? "Banned" : "Active"}
                            </td>
                            <td className="px-4 py-3 text-ink-2">{user.plan ?? "free"}</td>
                            <td className="px-4 py-3 font-mono text-ink-1 tabular-nums">
                              {user.credits}
                            </td>
                            <td className="px-4 py-3 text-ink-3">
                              {new Date(user.createdAt).toLocaleDateString()}
                            </td>
                            <td className="px-4 py-3">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelected(user.id)}
                              >
                                View
                              </Button>
                              {capabilities.billing && (
                                <Link
                                  to="/admin"
                                  search={{ view: "orders", q: user.id }}
                                  className="ml-2 inline-block text-xs text-ink-2 underline underline-offset-4"
                                >
                                  Orders
                                </Link>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!data.users.length && (
                    <p className="py-6 text-center text-sm text-ink-3">
                      No accounts match these filters.
                    </p>
                  )}
                  <div className="mt-5 flex items-center justify-between gap-3">
                    <Button
                      variant="outline"
                      disabled={query.offset === 0}
                      onClick={() => {
                        setQuery((q) => ({ ...q, offset: Math.max(0, q.offset - q.limit) }));
                        setSelected(null);
                      }}
                    >
                      Previous
                    </Button>
                    <span className="text-sm text-ink-3 tabular-nums">
                      Page {Math.floor(query.offset / query.limit) + 1}
                    </span>
                    <Button
                      variant="outline"
                      disabled={!data.hasMore}
                      onClick={() => {
                        setQuery((q) => ({ ...q, offset: q.offset + q.limit }));
                        setSelected(null);
                      }}
                    >
                      Next
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
          {selected && (
            <AccountDetail
              key={selected}
              id={selected}
              self={session.user.id}
              close={() => setSelected(null)}
            />
          )}
          {capabilities.billing && <PaymentAlertPanel />}
          {capabilities.newsletter && <NewsletterSyncPanel />}
          {capabilities.files && <StorageMaintenancePanel />}
        </>
      )}
    </AppShell>
  );
}
