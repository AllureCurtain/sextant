import { capabilities } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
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
import { adminProfile } from "#/lib/admin-contract";
import { REDEMPTION_L2_MAX_CREDITS, REDEMPTION_L2_MAX_TOTAL_CREDITS } from "#/lib/admin-operations";
import { useAdminRedemptionCodes, useSessionQuery } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";
import { adminCreateRedemptionCodeSchema, type AdminRedemptionCode } from "#/server/api";

export const Route = createFileRoute("/admin/credits/redemptions")({
  component: AdminCreditRedemptionsRoute,
});

interface CreateCodeFormValues {
  name: string;
  credits: string;
  maxTotalClaims: string;
  maxPerUser: string;
  lotTtlDays: string;
  expiresInDays: string;
}

interface RevealedRedemptionCode {
  code: string;
  name: string;
  credits: number;
}

function resolveCodeStatus(code: AdminRedemptionCode): { label: string; variant: BadgeVariant } {
  if (code.revokedAt !== null) {
    return { label: "Revoked", variant: "down" };
  }
  if (code.expiresAt !== null && code.expiresAt <= Date.now()) {
    return { label: "Expired", variant: "warn" };
  }
  if (code.claimedCount >= code.maxTotalClaims) {
    return { label: "Exhausted", variant: "default" };
  }
  return { label: "Active", variant: "up" };
}

function formatDate(ms: number | null): string {
  if (ms === null) return "Never";
  return new Date(ms).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function buildCodeWellSnippets() {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const restBody = JSON.stringify(
    {
      name: "launch-bonus",
      credits: 100,
      maxTotalClaims: 50,
      maxPerUser: 1,
      lotTtlDays: 90,
      expiresInDays: 30,
    },
    null,
    2,
  );
  const rest = [
    `curl -sS -X POST "${origin}/api/admin/redemption-codes" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Idempotency-Key: $(uuidgen)" \\`,
    `  -d '${restBody}'`,
  ].join("\n");

  const cli = [
    `pnpm admin redemptions create \\`,
    `  --name "launch-bonus" \\`,
    `  --credits 100 \\`,
    `  --max-claims 50 \\`,
    `  --max-per-user 1 \\`,
    `  --lot-ttl-days 90 \\`,
    `  --expires-days 30`,
  ].join("\n");

  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_redemption_create",
        arguments: {
          name: "launch-bonus",
          credits: 100,
          maxTotalClaims: 50,
          maxPerUser: 1,
          lotTtlDays: 90,
          expiresInDays: 30,
          idempotencyKey: "redeem-launch-001",
        },
      },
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

function parseOptionalPositiveInt(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const num = Number(trimmed);
  if (!Number.isInteger(num)) return "invalid";
  return num;
}

function AdminCreditRedemptionsRoute() {
  const parentContext = useRouteContext({ from: "/admin" });
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSessionQuery();

  const role = session?.user.role ?? parentContext.role;
  const full = adminProfile(role) === "admin";

  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [revealedCode, setRevealedCode] = useState<RevealedRedemptionCode | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<AdminRedemptionCode | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);

  // Ensure ephemeral one-time secret is always cleared on unmount.
  useEffect(() => {
    return () => {
      setRevealedCode(null);
    };
  }, []);

  const activeCursor = cursorHistory.at(-1);
  const query = useAdminRedemptionCodes(activeCursor, full && capabilities.credits);
  const codes = useMemo(() => query.data?.codes ?? [], [query.data?.codes]);

  const activeCount = useMemo(
    () => codes.filter((item) => resolveCodeStatus(item).label === "Active").length,
    [codes],
  );

  const form = useForm<CreateCodeFormValues>({
    defaultValues: {
      name: "",
      credits: "100",
      maxTotalClaims: "10",
      maxPerUser: "1",
      lotTtlDays: "",
      expiresInDays: "",
    },
  });

  const watchedCredits = form.watch("credits");
  const watchedMaxClaims = form.watch("maxTotalClaims");
  const computedCredits = Number(watchedCredits);
  const computedMaxClaims = Number(watchedMaxClaims);
  const validExposureNumbers =
    Number.isInteger(computedCredits) &&
    computedCredits > 0 &&
    Number.isInteger(computedMaxClaims) &&
    computedMaxClaims > 0;
  const maxExposure = validExposureNumbers ? computedCredits * computedMaxClaims : null;
  const exceedsL2Threshold =
    validExposureNumbers &&
    (computedCredits > REDEMPTION_L2_MAX_CREDITS ||
      (maxExposure !== null && maxExposure > REDEMPTION_L2_MAX_TOTAL_CREDITS));

  const codeSnippets = useMemo(() => buildCodeWellSnippets(), []);

  const columns = useMemo<ColumnDef<AdminRedemptionCode>[]>(
    () => [
      {
        id: "name",
        header: "Campaign",
        accessorFn: (row) => row.name,
        cell: ({ row }) => (
          <div className="max-w-[220px] min-w-0">
            <p className="truncate font-medium text-ink-1">{row.original.name}</p>
            <p className="truncate font-mono text-[11px] text-ink-3 select-text">
              {row.original.id}
            </p>
          </div>
        ),
      },
      {
        id: "credits",
        header: "Credits",
        meta: { align: "right" },
        accessorFn: (row) => row.credits,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold whitespace-nowrap text-ink-1 tabular-nums">
            {row.original.credits.toLocaleString("en-US")} cr
          </span>
        ),
      },
      {
        id: "claims",
        header: "Claims",
        accessorFn: (row) => row.claimedCount,
        cell: ({ row }) => {
          const claimed = row.original.claimedCount;
          const total = row.original.maxTotalClaims;
          const pct = Math.min(100, Math.round((claimed / Math.max(total, 1)) * 100));
          return (
            <div className="min-w-[110px] space-y-1.5">
              <div className="flex items-center justify-between gap-2 font-mono text-xs tabular-nums">
                <span className="text-ink-1">
                  {claimed.toLocaleString("en-US")} / {total.toLocaleString("en-US")}
                </span>
                <span className="text-[11px] text-ink-3">{pct}%</span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-panel-2"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-coral-500 transition-[width] duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
        id: "maxPerUser",
        header: "Max/User",
        meta: { align: "right" },
        accessorFn: (row) => row.maxPerUser,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-2 tabular-nums">
            {row.original.maxPerUser.toLocaleString("en-US")}
          </span>
        ),
      },
      {
        id: "lotTtlDays",
        header: "Lot TTL",
        accessorFn: (row) => row.lotTtlDays,
        cell: ({ row }) => (
          <span className="font-mono text-xs whitespace-nowrap text-ink-2 tabular-nums">
            {row.original.lotTtlDays !== null ? `${row.original.lotTtlDays}d` : "Perpetual"}
          </span>
        ),
      },
      {
        id: "expiresAt",
        header: "Code Expires",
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
        accessorFn: (row) => resolveCodeStatus(row).label,
        cell: ({ row }) => {
          const status = resolveCodeStatus(row.original);
          return <Badge variant={status.variant}>{status.label}</Badge>;
        },
      },
      {
        id: "actions",
        header: "Actions",
        enableHiding: false,
        cell: ({ row }) =>
          row.original.revokedAt === null ? (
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
          ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: codes,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  function openCreateDialog() {
    setCreateError(null);
    form.reset({
      name: "",
      credits: "100",
      maxTotalClaims: "10",
      maxPerUser: "1",
      lotTtlDays: "",
      expiresInDays: "",
    });
    setCreateOpen(true);
  }

  async function handleCopyCode() {
    if (!revealedCode) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(revealedCode.code);
      }
      toast.success("Redemption code copied to clipboard.");
    } catch {
      toast.error("Could not copy automatically. Select and copy the code manually.");
    }
  }

  async function handleCreateSubmit(values: CreateCodeFormValues) {
    if (creating) return;
    setCreateError(null);

    const lotTtlDays = parseOptionalPositiveInt(values.lotTtlDays);
    const expiresInDays = parseOptionalPositiveInt(values.expiresInDays);
    if (lotTtlDays === "invalid") {
      setCreateError("Lot TTL must be a whole number of days.");
      return;
    }
    if (expiresInDays === "invalid") {
      setCreateError("Code expiration must be a whole number of days.");
      return;
    }

    const parsed = adminCreateRedemptionCodeSchema.safeParse({
      name: values.name,
      credits: Number(values.credits),
      maxTotalClaims: Number(values.maxTotalClaims),
      maxPerUser: Number(values.maxPerUser),
      lotTtlDays,
      expiresInDays,
    });

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Enter valid redemption parameters.";
      setCreateError(firstIssue);
      return;
    }

    setCreating(true);
    try {
      const response = await fetch("/api/admin/redemption-codes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify(parsed.data),
      });
      const body = (await response.json().catch(() => ({}))) as {
        code?: string;
        record?: AdminRedemptionCode;
        error?: string;
      };
      if (!response.ok || typeof body.code !== "string") {
        throw new Error(body.error ?? `Request failed (${response.status})`);
      }

      setRevealedCode({
        code: body.code,
        name: body.record?.name ?? parsed.data.name,
        credits: body.record?.credits ?? parsed.data.credits,
      });
      setCreateOpen(false);
      setCursorHistory([]);
      await refreshPrivateQuery(queryClient, "admin-redemption-codes", ownerId);
      toast.success(`Minted redemption code for "${parsed.data.name}".`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not mint redemption code.");
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmRevoke() {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      const response = await fetch("/api/admin/redemption-codes/revoke", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({ id: revokeTarget.id }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(body.error ?? `Request failed (${response.status})`);
      }
      const revokedName = revokeTarget.name;
      setRevokeTarget(null);
      await refreshPrivateQuery(queryClient, "admin-redemption-codes", ownerId);
      toast.success(`Revoked "${revokedName}".`);
    } catch (err) {
      setRevokeError(err instanceof Error ? err.message : "Could not revoke redemption code.");
    } finally {
      setRevoking(false);
    }
  }

  if (!capabilities.credits) {
    return (
      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-warn" aria-hidden="true" />
            Redemption codes unavailable
          </CardTitle>
          <CardDescription>
            Redemption codes require the{" "}
            <code className="font-mono text-xs text-ink-1">credits</code> capability, which is
            currently disabled in site configuration.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (sessionPending && !parentContext.role) {
    return (
      <div className="rounded-xl border border-border bg-panel p-6 text-sm text-ink-3">
        Loading redemption codes…
      </div>
    );
  }

  if (!full) {
    return (
      <Card className="rounded-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-down" aria-hidden="true" />
            Forbidden
          </CardTitle>
          <CardDescription>
            Minting and revoking bounded credit redemption codes requires a full administrator
            session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-2">
            Restricted operator profiles can inspect assigned reports but cannot manage redemption
            campaigns.
          </p>
        </CardContent>
      </Card>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [];
  if (query.data) {
    headerBadges.push({ label: `${activeCount} active`, tone: "up" });
    headerBadges.push({
      label: `${codes.length} ${codes.length === 1 ? "code" : "codes"}`,
      tone: "brass",
    });
  }

  return (
    <div className="min-w-0 space-y-5">
      <AdminPageHeader
        title="Redemption codes"
        description="Mint campaign redemption codes with strict claim caps, per-user limits, optional credit lot TTLs, and instant revocation."
        badges={headerBadges}
        codeWell={{
          title: "Redemption codes · create command",
          rest: codeSnippets.rest,
          cli: codeSnippets.cli,
          mcp: codeSnippets.mcp,
        }}
        actions={
          <Button type="button" size="sm" onClick={openCreateDialog}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create code</span>
          </Button>
        }
      />

      {revealedCode && (
        <section
          data-testid="redemption-code-reveal"
          aria-label="New redemption code"
          className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] p-4 text-zinc-100 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <KeyRound className="h-4 w-4 text-coral-500" aria-hidden="true" />
                <span className="text-sm font-semibold text-white">{revealedCode.name}</span>
                <span className="rounded-md border border-coral-500/30 bg-coral-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-coral-500 tabular-nums">
                  {revealedCode.credits.toLocaleString("en-US")} cr / claim
                </span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Copy this redemption code now. It is shown only once and is never stored in
                plaintext on the server.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-white/15 bg-white/[0.06] text-white hover:border-white/30 hover:bg-white/12 hover:text-white"
                onClick={() => void handleCopyCode()}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy code</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="text-zinc-300 hover:bg-white/10 hover:text-white"
                onClick={() => setRevealedCode(null)}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dismiss</span>
              </Button>
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-white/10 bg-black/50 px-3.5 py-2.5">
            <code className="block font-mono text-base font-semibold tracking-wider break-all text-coral-500 select-all">
              {revealedCode.code}
            </code>
          </div>
        </section>
      )}

      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ink-3">
            Hashed server-side with SHA-256. Redeemed credit lots are preserved if a campaign is
            later revoked.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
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

        <DataTable
          table={table}
          ariaLabel="Redemption codes"
          isLoading={query.isPending}
          isFetching={query.isFetching}
          error={query.isError ? "Could not load redemption codes. Refresh to try again." : null}
          onRetry={() => void query.refetch()}
          retryLabel="Retry"
          emptyMessage="No redemption codes minted yet."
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
              ? `Showing ${codes.length} ${codes.length === 1 ? "code" : "codes"} on this page`
              : undefined
          }
        />
      </section>

      <Dialog open={createOpen} onOpenChange={(open) => !creating && setCreateOpen(open)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create redemption code</DialogTitle>
            <DialogDescription>
              Generate a one-time revealed code backed by bounded claim and credit limits.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void form.handleSubmit(handleCreateSubmit)(event);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="redemption-name">Campaign name</Label>
              <Input
                id="redemption-name"
                maxLength={64}
                placeholder="e.g. Q2 Partner Launch"
                disabled={creating}
                {...form.register("name")}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="redemption-credits">Credits per claim</Label>
                <Input
                  id="redemption-credits"
                  type="number"
                  min={1}
                  max={1_000_000}
                  step={1}
                  className="font-mono tabular-nums"
                  disabled={creating}
                  {...form.register("credits")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="redemption-max-claims">Max total claims</Label>
                <Input
                  id="redemption-max-claims"
                  type="number"
                  min={1}
                  max={100_000}
                  step={1}
                  className="font-mono tabular-nums"
                  disabled={creating}
                  {...form.register("maxTotalClaims")}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="redemption-max-per-user">Max per user</Label>
                <Input
                  id="redemption-max-per-user"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  className="font-mono tabular-nums"
                  disabled={creating}
                  {...form.register("maxPerUser")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="redemption-lot-ttl">Lot TTL (days, optional)</Label>
                <Input
                  id="redemption-lot-ttl"
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  placeholder="Perpetual"
                  className="font-mono tabular-nums"
                  disabled={creating}
                  {...form.register("lotTtlDays")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="redemption-expires-days">Code expires in (days, optional)</Label>
                <Input
                  id="redemption-expires-days"
                  type="number"
                  min={1}
                  max={365}
                  step={1}
                  placeholder="Never"
                  className="font-mono tabular-nums"
                  disabled={creating}
                  {...form.register("expiresInDays")}
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-border bg-panel-2/40 p-3.5 text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-semibold text-ink-1">Total credit exposure</span>
                  {validExposureNumbers && (
                    <span className="ml-2 font-mono text-[11px] text-ink-3 tabular-nums">
                      ({computedCredits.toLocaleString("en-US")} ×{" "}
                      {computedMaxClaims.toLocaleString("en-US")})
                    </span>
                  )}
                </div>
                <span className="font-mono text-sm font-semibold text-ink-1 tabular-nums">
                  {maxExposure !== null ? `${maxExposure.toLocaleString("en-US")} cr` : "—"}
                </span>
              </div>

              {validExposureNumbers &&
                (exceedsL2Threshold ? (
                  <div className="flex items-start gap-2 rounded-lg border border-needs/30 bg-needs-soft p-2.5 text-needs">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      L3 approval threshold exceeded (&gt;{" "}
                      {REDEMPTION_L2_MAX_CREDITS.toLocaleString("en-US")} cr/claim or &gt;{" "}
                      {REDEMPTION_L2_MAX_TOTAL_CREDITS.toLocaleString("en-US")} cr total). Agent
                      keys queue for human approval; full admin sessions mint immediately.
                    </span>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-lg border border-auto/25 bg-auto-soft p-2.5 text-auto">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Within L2 auto-issue bounds (&le;{" "}
                      {REDEMPTION_L2_MAX_CREDITS.toLocaleString("en-US")} cr/claim and &le;{" "}
                      {REDEMPTION_L2_MAX_TOTAL_CREDITS.toLocaleString("en-US")} cr total). Scoped
                      agent keys and admin sessions mint immediately.
                    </span>
                  </div>
                ))}
            </div>

            {createError && (
              <p role="alert" className="text-sm text-down">
                {createError}
              </p>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Minting…" : "Mint code"}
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
            <AlertDialogTitle>Revoke redemption code</AlertDialogTitle>
            <AlertDialogDescription>
              Revoking <span className="font-semibold text-ink-1">{revokeTarget?.name}</span>{" "}
              immediately blocks all future claims. Credits already granted to users remain intact.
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
              {revoking ? "Revoking…" : "Revoke code"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
