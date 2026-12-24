import { capabilities } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { Copy, KeyRound, Plus, RefreshCw, ShieldAlert, Terminal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AdminPageHeader, type AdminHeaderBadge } from "#/components/admin/admin-header";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Badge, type BadgeVariant } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Checkbox } from "#/components/ui/checkbox";
import { TriModeCodeWell } from "#/components/ui/code-well";
import { DataTable } from "#/components/ui/data-table/data-table";
import { DataTablePagination } from "#/components/ui/data-table/data-table-pagination";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
  adminProfile,
  adminScopeLabel,
  adminScopeMeta,
  visibleAdminKeyScopes,
  type AdminKeyScope,
  type KeyDetails,
} from "#/lib/admin-contract";
import { useAdminKeys, useSessionQuery } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/admin/security/keys")({
  component: AdminSecurityKeysRoute,
});

interface RevealedAdminKey {
  id: string;
  name: string;
  secret: string;
}

const SCOPE_GROUPS: Array<{
  id: "reports" | "read" | "write" | "sensitive";
  title: string;
  description: string;
  badge?: { label: string; variant: BadgeVariant };
}> = [
  {
    id: "reports",
    title: "Read reports",
    description: "Operational tables scoped by deployment capabilities.",
  },
  {
    id: "read",
    title: "Read operations",
    description: "Overview KPIs, user lookups, settings, approvals, and exports.",
  },
  {
    id: "write",
    title: "Write operations (L1/L2/L3)",
    description: "Safe retries and controlled mutations.",
    badge: { label: "L3 writes queue for human approval", variant: "brass" },
  },
  {
    id: "sensitive",
    title: "Sensitive PII & audit",
    description: "Grants unredacted user fields or audit trail access.",
    badge: { label: "Elevated sensitivity", variant: "warn" },
  },
];

function scopeBadgeVariant(scope: AdminKeyScope): BadgeVariant {
  const group = adminScopeMeta[scope]?.group;
  if (group === "sensitive") return "warn";
  if (group === "write") return "brass";
  return "default";
}

function keyStatus(key: KeyDetails): { label: string; variant: BadgeVariant; active: boolean } {
  if (key.revokedAt !== null) {
    return { label: "Revoked", variant: "down", active: false };
  }
  if (key.expiresAt <= Date.now()) {
    return { label: "Expired", variant: "warn", active: false };
  }
  return { label: "Active", variant: "up", active: true };
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatTimestamp(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "Never";
  return new Date(ms).toLocaleString("en-US");
}

function buildKeyUsageSnippets() {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const rest = [
    `export SEXTANT_ADMIN_URL="${origin}"`,
    `export SEXTANT_ADMIN_KEY="sk_admin_..."`,
    `curl -sS "$SEXTANT_ADMIN_URL/api/admin/schema" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY"`,
  ].join("\n");

  const cli = [
    `export SEXTANT_ADMIN_URL="${origin}"`,
    `export SEXTANT_ADMIN_KEY="sk_admin_..."`,
    `pnpm admin auth status`,
  ].join("\n");

  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
      params: {},
    },
    null,
    2,
  );
  const mcp = [
    `curl -sS -X POST "${origin}/api/admin/mcp" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${mcpBody}'`,
  ].join("\n");

  return { rest, cli, mcp };
}

function AdminSecurityKeysRoute() {
  const parentContext = useRouteContext({ from: "/admin" });
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSessionQuery();

  const role = session?.user.role ?? parentContext.role;
  const full = adminProfile(role) === "admin";

  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keyDays, setKeyDays] = useState("30");
  const [selectedScopes, setSelectedScopes] = useState<AdminKeyScope[]>([]);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState<RevealedAdminKey | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<KeyDetails | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [showCodeWell, setShowCodeWell] = useState(false);

  // Ephemeral one-time key secret is strictly cleared on unmount.
  useEffect(() => {
    return () => {
      setRevealedKey(null);
    };
  }, []);

  const activeCursor = cursorHistory.at(-1);
  const query = useAdminKeys(activeCursor, full);
  const keys = useMemo(() => query.data?.keys ?? [], [query.data?.keys]);

  const activeCount = useMemo(() => keys.filter((item) => keyStatus(item).active).length, [keys]);

  const availableScopes = useMemo(() => visibleAdminKeyScopes(capabilities), []);
  const scopesByGroup = useMemo(() => {
    const grouped: Record<"reports" | "read" | "write" | "sensitive", AdminKeyScope[]> = {
      reports: [],
      read: [],
      write: [],
      sensitive: [],
    };
    for (const scope of availableScopes) {
      const meta = adminScopeMeta[scope];
      if (meta) grouped[meta.group].push(scope);
    }
    return grouped;
  }, [availableScopes]);

  const codeSnippets = useMemo(() => buildKeyUsageSnippets(), []);

  const columns = useMemo<ColumnDef<KeyDetails>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        accessorFn: (row) => row.name,
        cell: ({ row }) => (
          <div className="max-w-[200px] min-w-0">
            <p className="truncate font-medium text-ink-1">{row.original.name}</p>
            <p className="truncate font-mono text-[11px] text-ink-3">{row.original.id}</p>
          </div>
        ),
      },
      {
        id: "scopes",
        header: "Scopes",
        accessorFn: (row) => row.scopes.join(","),
        cell: ({ row }) => {
          const visible = row.original.scopes.slice(0, 4);
          const overflow = row.original.scopes.slice(4);
          return (
            <div className="flex max-w-[340px] flex-wrap items-center gap-1">
              {visible.map((scope) => (
                <Badge key={scope} variant={scopeBadgeVariant(scope)} title={scope}>
                  {adminScopeLabel(scope)}
                </Badge>
              ))}
              {overflow.length > 0 && (
                <Badge
                  variant="outline"
                  title={overflow.map(adminScopeLabel).join(", ")}
                  className="font-mono tabular-nums"
                >
                  +{overflow.length}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: "createdAt",
        header: "Created",
        accessorFn: (row) => row.createdAt,
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap text-ink-2 tabular-nums">
            {formatDate(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: "lastUsedAt",
        header: "Last used",
        accessorFn: (row) => row.lastUsedAt ?? null,
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap text-ink-2 tabular-nums">
            {formatTimestamp(row.original.lastUsedAt)}
          </span>
        ),
      },
      {
        id: "expiresAt",
        header: "Expires",
        accessorFn: (row) => row.expiresAt,
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap text-ink-2 tabular-nums">
            {formatDate(row.original.expiresAt)}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (row) => keyStatus(row).label,
        cell: ({ row }) => {
          const status = keyStatus(row.original);
          return <Badge variant={status.variant}>{status.label}</Badge>;
        },
      },
      {
        id: "actions",
        header: "Actions",
        enableHiding: false,
        cell: ({ row }) => {
          const status = keyStatus(row.original);
          return status.active ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setRevokeError(null);
                setRevokeTarget(row.original);
              }}
            >
              Revoke
            </Button>
          ) : (
            <span className="text-xs text-ink-3">—</span>
          );
        },
      },
    ],
    [],
  );

  const table = useReactTable({
    data: keys,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  function openCreateDialog() {
    setKeyName("");
    setKeyDays("30");
    setSelectedScopes([]);
    setCreateError(null);
    setCreateOpen(true);
  }

  function toggleScope(scope: AdminKeyScope, checked: boolean) {
    setSelectedScopes((prev) => {
      if (checked) {
        return prev.includes(scope) ? prev : [...prev, scope];
      }
      return prev.filter((item) => item !== scope);
    });
  }

  async function handleCopyKey() {
    if (!revealedKey) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(revealedKey.secret);
      }
      toast.success("Admin key copied to clipboard.");
    } catch {
      toast.error("Could not copy automatically. Select and copy the key manually.");
    }
  }

  async function handleIssueKey(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    setCreateError(null);

    const trimmedName = keyName.trim();
    const parsedDays = Number(keyDays);
    if (!trimmedName || trimmedName.length > 64) {
      setCreateError("Enter a key name between 1 and 64 characters.");
      return;
    }
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 90) {
      setCreateError("Expiration must be a whole number between 1 and 90 days.");
      return;
    }
    if (selectedScopes.length === 0) {
      setCreateError("Select at least one scope for this key.");
      return;
    }

    setCreating(true);
    try {
      const response = await fetch("/api/admin/keys", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name: trimmedName,
          days: parsedDays,
          scopes: selectedScopes,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        id?: string;
        secret?: string;
        error?: string;
      };
      if (!response.ok || typeof body.secret !== "string" || typeof body.id !== "string") {
        throw new Error(body.error ?? `Request failed (${response.status})`);
      }

      setRevealedKey({ id: body.id, name: trimmedName, secret: body.secret });
      setCreateOpen(false);
      setCursorHistory([]);
      await refreshPrivateQuery(queryClient, "admin-keys", ownerId);
      toast.success(`Issued agent key "${trimmedName}".`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not issue agent key.");
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      const response = await fetch("/api/admin/keys/revoke", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ id: revokeTarget.id }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? `Request failed (${response.status})`);
      }

      const revokedName = revokeTarget.name;
      setRevokeTarget(null);
      await refreshPrivateQuery(queryClient, "admin-keys", ownerId);
      toast.success(`Revoked agent key "${revokedName}".`);
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : "Could not revoke agent key.");
    } finally {
      setRevoking(false);
    }
  }

  if (sessionPending && !parentContext.role) {
    return (
      <div className="glass-surface rounded-[22px] p-8 text-sm text-ink-3">Loading agent keys…</div>
    );
  }

  if (!full) {
    return (
      <Card className="glass-surface rounded-[22px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-down" aria-hidden="true" />
            Administrator access required
          </CardTitle>
          <CardDescription>
            Creating or revoking scoped machine keys requires a full administrator session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-2">
            Restricted operator profiles can inspect assigned reports but cannot manage admin keys.
          </p>
        </CardContent>
      </Card>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [];
  if (query.data) {
    headerBadges.push({ label: `${activeCount} active`, tone: "up" });
    headerBadges.push({
      label: `${keys.length} ${keys.length === 1 ? "key" : "keys"}`,
      tone: "brass",
    });
  }

  return (
    <div className="min-w-0 space-y-6">
      <AdminPageHeader
        kicker="Governance"
        title="Agent keys"
        accent="scoped credentials"
        description="Issue least-privilege bearer tokens for REST scripts, sextant-admin CLI profiles, and MCP agents. High-risk L3 writes automatically route through the approval queue."
        badges={headerBadges}
        actions={
          <Button type="button" size="sm" onClick={openCreateDialog}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create key</span>
          </Button>
        }
      />

      {revealedKey && (
        <section
          data-testid="admin-key-reveal"
          aria-label="New agent key secret"
          className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e] p-5 text-zinc-100 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <KeyRound className="h-4 w-4 text-coral-500" aria-hidden="true" />
                <span className="text-sm font-semibold text-white">{revealedKey.name}</span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Copy this secret now. It is shown only once and is stored exclusively as a SHA-256
                hash.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-white/15 bg-white/[0.06] text-white hover:border-white/30 hover:bg-white/12 hover:text-white"
                onClick={() => void handleCopyKey()}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy key</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:bg-white/10 hover:text-white"
                onClick={() => setRevealedKey(null)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dismiss</span>
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div className="rounded-xl border border-white/10 bg-black/50 px-4 py-3">
              <code className="block font-mono text-sm font-semibold break-all text-coral-500 select-all">
                {revealedKey.secret}
              </code>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
              <p className="mb-1.5 font-sans text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
                Quick CLI / MCP header
              </p>
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-zinc-200">
                <code>{`Authorization: Bearer ${revealedKey.secret}`}</code>
              </pre>
            </div>
          </div>
        </section>
      )}

      <section className="glass-surface min-w-0 space-y-4 rounded-[22px] p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-3">
            Keys are bound to your administrator account and expire automatically after up to 90
            days.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={showCodeWell ? "primary" : "outline"}
              size="sm"
              className="h-9"
              aria-expanded={showCodeWell}
              onClick={() => setShowCodeWell((prev) => !prev)}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API / CLI / MCP</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              aria-label="Refresh"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", query.isFetching && "motion-safe:animate-spin")}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        </div>

        {showCodeWell && (
          <TriModeCodeWell
            title="Agent keys · environment setup"
            rest={codeSnippets.rest}
            cli={codeSnippets.cli}
            mcp={codeSnippets.mcp}
          />
        )}

        <DataTable
          table={table}
          ariaLabel="Admin keys"
          isLoading={query.isPending}
          error={query.isError ? "Could not load agent keys. Refresh to try again." : null}
          onRetry={() => void query.refetch()}
          retryLabel="Retry"
          emptyMessage="No agent keys issued yet."
        />

        <DataTablePagination
          page={cursorHistory.length + 1}
          hasPrevious={cursorHistory.length > 0}
          hasNext={Boolean(query.data?.next)}
          onPrevious={() => setCursorHistory((prev) => prev.slice(0, -1))}
          onNext={() => {
            const nextCursor = query.data?.next;
            if (nextCursor) setCursorHistory((prev) => [...prev, nextCursor]);
          }}
          summary={
            query.data
              ? `Showing ${keys.length} ${keys.length === 1 ? "key" : "keys"} on this page`
              : undefined
          }
        />
      </section>

      <Dialog open={createOpen} onOpenChange={(open) => !creating && setCreateOpen(open)}>
        <DialogContent
          aria-label="Create agent key"
          className="max-h-[88vh] max-w-2xl overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>Create agent key</DialogTitle>
            <DialogDescription>
              Grant the minimum set of read, operational, or write scopes required by your client.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-5" onSubmit={(event) => void handleIssueKey(event)}>
            <div className="grid gap-4 sm:grid-cols-[1fr_11rem]">
              <div className="space-y-1.5">
                <Label htmlFor="admin-key-name">Key name</Label>
                <Input
                  id="admin-key-name"
                  value={keyName}
                  onChange={(event) => setKeyName(event.target.value)}
                  placeholder="e.g. Ops triage MCP"
                  maxLength={64}
                  required
                  disabled={creating}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-key-days">Expires in (days)</Label>
                <Input
                  id="admin-key-days"
                  type="number"
                  min={1}
                  max={90}
                  step={1}
                  value={keyDays}
                  onChange={(event) => setKeyDays(event.target.value)}
                  className="font-mono tabular-nums"
                  required
                  disabled={creating}
                />
              </div>
            </div>

            <div className="space-y-4">
              {SCOPE_GROUPS.map((group) => {
                const groupScopes = scopesByGroup[group.id];
                if (groupScopes.length === 0) return null;
                return (
                  <fieldset
                    key={group.id}
                    className="space-y-3 rounded-2xl border border-border bg-panel-2/40 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <legend className="text-sm font-semibold text-ink-1">{group.title}</legend>
                        <p className="text-xs text-ink-3">{group.description}</p>
                      </div>
                      {group.badge && (
                        <Badge variant={group.badge.variant}>{group.badge.label}</Badge>
                      )}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {groupScopes.map((scope) => {
                        const checkboxId = `admin-scope-${scope.replaceAll(":", "-")}`;
                        const checked = selectedScopes.includes(scope);
                        const isSensitive = group.id === "sensitive";
                        return (
                          <div
                            key={scope}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-[background-color,border-color] duration-150",
                              checked
                                ? "border-coral-500/40 bg-coral-100/40 dark:bg-coral-500/10"
                                : "border-border bg-panel/70",
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Checkbox
                                id={checkboxId}
                                checked={checked}
                                disabled={creating}
                                onCheckedChange={(next) => toggleScope(scope, next === true)}
                              />
                              <label
                                htmlFor={checkboxId}
                                className="cursor-pointer truncate text-xs font-medium text-ink-1"
                              >
                                {adminScopeLabel(scope)}
                              </label>
                            </div>
                            {isSensitive && (
                              <Badge variant="warn" className="shrink-0 font-mono text-[10px]">
                                {scope}
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </div>

            {createError && (
              <p role="alert" className="text-sm text-down">
                {createError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <span className="mr-auto self-center font-mono text-xs text-ink-3 tabular-nums">
                {selectedScopes.length} {selectedScopes.length === 1 ? "scope" : "scopes"} selected
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Issuing…" : "Issue key"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open && !revoking) {
            setRevokeTarget(null);
            setRevokeError(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke agent key</AlertDialogTitle>
            <AlertDialogDescription>
              Revoking <span className="font-semibold text-ink-1">{revokeTarget?.name}</span>{" "}
              immediately invalidates all REST, CLI, and MCP requests using this bearer token. Last
              used:{" "}
              <span className="font-mono text-xs text-ink-1 tabular-nums">
                {revokeTarget?.lastUsedAt ? formatTimestamp(revokeTarget.lastUsedAt) : "Never"}
              </span>
              .
            </AlertDialogDescription>
          </AlertDialogHeader>

          {revokeError && (
            <p role="alert" className="text-sm text-down">
              {revokeError}
            </p>
          )}

          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>Cancel</AlertDialogCancel>
            <Button
              type="button"
              variant="destructive"
              disabled={revoking}
              onClick={() => void handleConfirmRevoke()}
            >
              {revoking ? "Revoking…" : "Revoke key"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
