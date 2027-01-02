import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { Check, Copy, KeyRound, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AdminPageHeader, type AdminHeaderBadge } from "#/components/admin/admin-header";
import { Badge, type BadgeVariant } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { TriModeCodeWell } from "#/components/ui/code-well";
import { DataTable } from "#/components/ui/data-table/data-table";
import { DataTablePagination } from "#/components/ui/data-table/data-table-pagination";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import {
  adminProfile,
  type AdminApprovalRecord,
  type AdminApprovalStatus,
} from "#/lib/admin-contract";
import { useAdminApprovals, useSessionQuery } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/admin/security/approvals")({
  component: AdminSecurityApprovalsRoute,
});

type ApprovalFilter = "all" | AdminApprovalStatus;

const STATUS_FILTERS: Array<{ value: ApprovalFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "executed", label: "Executed" },
  { value: "rejected", label: "Rejected" },
  { value: "failed", label: "Failed" },
  { value: "expired", label: "Expired" },
];

interface RevealedApprovalCode {
  code: string;
  approvalId: string;
  name?: string;
  credits?: number;
}

function approvalStatusBadge(status: AdminApprovalStatus): {
  label: string;
  variant: BadgeVariant;
} {
  switch (status) {
    case "pending":
      return { label: "Pending", variant: "needs" };
    case "approved":
      return { label: "Approved", variant: "auto" };
    case "executing":
      return { label: "Executing", variant: "warn" };
    case "executed":
      return { label: "Executed", variant: "auto" };
    case "rejected":
      return { label: "Rejected", variant: "down" };
    case "failed":
      return { label: "Failed", variant: "down" };
    case "expired":
      return { label: "Expired", variant: "default" };
  }
}

function formatTimestamp(ms: number | null): string {
  if (ms === null) return "—";
  return new Date(ms).toLocaleString("en-US");
}

function formatCompactTimestamp(ms: number | null): string {
  if (ms === null) return "—";
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function describeProposedAction(record: AdminApprovalRecord): string {
  let payload: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(record.payloadJson);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = null;
  }

  if (record.operation === "credits.adjust" && payload && typeof payload.delta === "number") {
    const delta = payload.delta;
    const sign = delta > 0 ? "+" : "";
    const targetUser =
      typeof payload.userId === "string" && payload.userId ? payload.userId : record.targetId;
    return `Adjust balance by ${sign}${delta.toLocaleString("en-US")} cr for user ${targetUser}`;
  }

  if (record.operation === "redemptions.create" && payload) {
    const name = typeof payload.name === "string" && payload.name ? payload.name : record.targetId;
    const credits = typeof payload.credits === "number" ? payload.credits : null;
    const maxTotalClaims =
      typeof payload.maxTotalClaims === "number" ? payload.maxTotalClaims : null;
    if (credits !== null && maxTotalClaims !== null) {
      return `Mint redemption code "${name}" (${credits.toLocaleString("en-US")} cr × ${maxTotalClaims.toLocaleString("en-US")} max claims)`;
    }
  }

  if (record.operation === "settings.update") {
    return `Update setting "${record.targetId}"`;
  }

  return `${record.operation} on ${record.targetType} ${record.targetId}`;
}

function buildApprovalSnippets(id: string) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const rest = [
    `curl -sS "${origin}/api/admin/approvals/${encodeURIComponent(id)}" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Accept: application/json"`,
  ].join("\n");

  const cli = `pnpm admin approvals get ${id}`;

  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_approval_get",
        arguments: { id },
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

function AdminSecurityApprovalsRoute() {
  const parentContext = useRouteContext({ from: "/admin" });
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSessionQuery();

  const role = session?.user.role ?? parentContext.role;
  const full = adminProfile(role) === "admin";

  const [statusFilter, setStatusFilter] = useState<ApprovalFilter>("all");
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const [selected, setSelected] = useState<AdminApprovalRecord | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [actionBusy, setActionBusy] = useState<"approve" | "reject" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [revealedCode, setRevealedCode] = useState<RevealedApprovalCode | null>(null);

  useEffect(() => {
    return () => {
      setRevealedCode(null);
    };
  }, []);

  const activeCursor = cursorHistory.at(-1);
  const query = useAdminApprovals(statusFilter, activeCursor, full);
  const approvals = useMemo(() => query.data?.approvals ?? [], [query.data?.approvals]);

  const pendingOnPage = useMemo(
    () => approvals.filter((item) => item.status === "pending").length,
    [approvals],
  );

  function openInspect(record: AdminApprovalRecord) {
    setSelected(record);
    setReviewNote("");
    setActionError(null);
    setActionBusy(null);
  }

  const columns = useMemo<ColumnDef<AdminApprovalRecord>[]>(
    () => [
      {
        id: "operation",
        header: "Operation",
        accessorFn: (row) => row.operation,
        cell: ({ row }) => (
          <span className="font-mono text-xs font-medium whitespace-nowrap text-ink-1">
            {row.original.operation}
          </span>
        ),
      },
      {
        id: "riskTier",
        header: "Risk",
        accessorFn: (row) => row.riskTier,
        cell: ({ row }) => (
          <Badge variant={row.original.riskTier === "L3" ? "needs" : "brass"}>
            {row.original.riskTier}
          </Badge>
        ),
      },
      {
        id: "target",
        header: "Target",
        accessorFn: (row) => `${row.targetType}: ${row.targetId}`,
        cell: ({ row }) => (
          <span
            title={`${row.original.targetType}: ${row.original.targetId}`}
            className="block max-w-[150px] truncate font-mono text-xs text-ink-2 select-text"
          >
            {row.original.targetType}: {row.original.targetId}
          </span>
        ),
      },
      {
        id: "channel",
        header: "Channel",
        accessorFn: (row) => row.requesterChannel,
        cell: ({ row }) => (
          <Badge variant="default" className="font-mono text-[11px]">
            {row.original.requesterChannel}
          </Badge>
        ),
      },
      {
        id: "reason",
        header: "Reason",
        accessorFn: (row) => row.reason,
        cell: ({ row }) => (
          <span
            title={row.original.reason}
            className="block max-w-[175px] truncate text-sm text-ink-1"
          >
            {row.original.reason}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (row) => row.status,
        cell: ({ row }) => {
          const badge = approvalStatusBadge(row.original.status);
          return <Badge variant={badge.variant}>{badge.label}</Badge>;
        },
      },
      {
        id: "timestamps",
        header: "Expires / Created",
        accessorFn: (row) => row.createdAt,
        cell: ({ row }) => (
          <div className="space-y-0.5 font-mono text-[11px] whitespace-nowrap tabular-nums">
            <p className="text-ink-1" title={formatTimestamp(row.original.expiresAt)}>
              Exp: {formatCompactTimestamp(row.original.expiresAt)}
            </p>
            <p className="text-ink-3" title={formatTimestamp(row.original.createdAt)}>
              New: {formatCompactTimestamp(row.original.createdAt)}
            </p>
          </div>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableHiding: false,
        cell: ({ row }) => (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => openInspect(row.original)}
          >
            Inspect
          </Button>
        ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: approvals,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  });

  async function invalidateAfterReview(operation: string) {
    const tasks: Promise<unknown>[] = [
      refreshPrivateQuery(queryClient, "admin-approvals", ownerId),
      refreshPrivateQuery(queryClient, "admin-overview", ownerId),
    ];
    if (operation === "redemptions.create") {
      tasks.push(refreshPrivateQuery(queryClient, "admin-redemption-codes", ownerId));
    } else if (operation === "settings.update") {
      tasks.push(refreshPrivateQuery(queryClient, "admin-settings", ownerId));
    } else if (operation.startsWith("users.") || operation === "credits.adjust") {
      tasks.push(refreshPrivateQuery(queryClient, "admin-users", ownerId));
    }
    await Promise.all(tasks);
  }

  async function handleApprove() {
    if (!selected || actionBusy) return;
    setActionBusy("approve");
    setActionError(null);
    try {
      const trimmedNote = reviewNote.trim();
      const response = await fetch(
        `/api/admin/approvals/${encodeURIComponent(selected.id)}/approve`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(trimmedNote ? { note: trimmedNote } : {}),
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        approval?: AdminApprovalRecord;
        code?: string;
        result?: { code?: string; record?: { name?: string; credits?: number } };
        error?: string;
      };
      if (!response.ok) {
        if (body.approval) {
          setSelected(body.approval);
          await invalidateAfterReview(selected.operation);
        }
        throw new Error(body.error ?? `Approval failed (${response.status})`);
      }

      const rawCode =
        typeof body.result?.code === "string"
          ? body.result.code
          : typeof body.code === "string"
            ? body.code
            : null;
      if (rawCode) {
        setRevealedCode({
          code: rawCode,
          approvalId: selected.id,
          name: body.result?.record?.name,
          credits: body.result?.record?.credits,
        });
      }

      const op = selected.operation;
      setSelected(null);
      setReviewNote("");
      await invalidateAfterReview(op);
      toast.success(`Approved and executed ${op}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not approve request.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleReject() {
    if (!selected || actionBusy) return;
    const trimmedNote = reviewNote.trim();
    if (!trimmedNote) {
      setActionError("Provide a review note before rejecting this request.");
      return;
    }

    setActionBusy("reject");
    setActionError(null);
    try {
      const response = await fetch(
        `/api/admin/approvals/${encodeURIComponent(selected.id)}/reject`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ note: trimmedNote }),
        },
      );
      const body = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        approval?: AdminApprovalRecord;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(body.error ?? `Rejection failed (${response.status})`);
      }

      const op = selected.operation;
      setSelected(null);
      setReviewNote("");
      await invalidateAfterReview(op);
      toast.success(`Rejected ${op}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not reject request.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleCopyRevealedCode() {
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

  const selectedSnippets = useMemo(
    () => (selected ? buildApprovalSnippets(selected.id) : null),
    [selected],
  );

  if (sessionPending && !parentContext.role) {
    return (
      <div className="rounded-xl border border-border bg-panel p-6 text-sm text-ink-3">
        Loading approvals queue…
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
            Reviewing and executing L3 approval requests requires a full administrator session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-2">
            Restricted operator profiles cannot approve or reject queued mutations.
          </p>
        </CardContent>
      </Card>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [];
  if (query.data) {
    headerBadges.push({
      label: `${approvals.length} ${approvals.length === 1 ? "request" : "requests"}`,
      tone: "default",
    });
    if (pendingOnPage > 0) {
      headerBadges.push({ label: `${pendingOnPage} pending`, tone: "brass" });
    }
  }

  const isPendingSelection = selected?.status === "pending";

  return (
    <div className="min-w-0 space-y-5">
      <AdminPageHeader
        title="Approvals"
        description="Inspect queued high-risk L3 requests from scoped agent keys, verify exact payloads, and atomically approve or reject execution."
        badges={headerBadges}
      />

      {revealedCode && (
        <section
          data-testid="approval-code-reveal"
          aria-label="Minted redemption code"
          className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] p-4 text-zinc-100 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <KeyRound className="h-4 w-4 text-coral-500" aria-hidden="true" />
                <span className="text-sm font-semibold text-white">
                  {revealedCode.name ? `${revealedCode.name} · approved` : "Minted redemption code"}
                </span>
                {typeof revealedCode.credits === "number" && (
                  <span className="rounded-md border border-coral-500/30 bg-coral-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-coral-500 tabular-nums">
                    {revealedCode.credits.toLocaleString("en-US")} cr / claim
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Copy this redemption code now. Approval execution reveals it once and redacts it
                from stored execution logs.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-white/15 bg-white/[0.06] text-white hover:border-white/30 hover:bg-white/12 hover:text-white"
                onClick={() => void handleCopyRevealedCode()}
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
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Filter by status"
            className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-panel-2 p-0.5"
          >
            {STATUS_FILTERS.map((option) => {
              const active = statusFilter === option.value;
              const showPendingDot = option.value === "pending" && pendingOnPage > 0;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatusFilter(option.value);
                    setCursorHistory([]);
                  }}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:outline-none",
                    active ? "bg-ink-1 text-page shadow-xs" : "text-ink-2 hover:text-ink-1",
                  )}
                >
                  {showPendingDot && (
                    <span className="h-1.5 w-1.5 rounded-full bg-needs" aria-hidden="true" />
                  )}
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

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
          ariaLabel="Approval requests"
          isLoading={query.isPending}
          isFetching={query.isFetching}
          error={query.isError ? "Could not load approval requests. Refresh to try again." : null}
          onRetry={() => void query.refetch()}
          retryLabel="Retry"
          emptyMessage="No approval requests match this status filter."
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
              ? `Showing ${approvals.length} ${approvals.length === 1 ? "request" : "requests"}`
              : undefined
          }
        />
      </section>

      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open && !actionBusy) {
            setSelected(null);
            setActionError(null);
          }
        }}
      >
        <SheetContent
          side="right"
          aria-label="Approval details"
          className={cn(isPendingSelection && "pb-0")}
        >
          <SheetHeader>
            <SheetTitle>Approval details</SheetTitle>
            <SheetDescription>
              Verify proposed mutation, guardrails, and canonical payload before deciding.
            </SheetDescription>
          </SheetHeader>

          {selected && (
            <div className="flex flex-1 flex-col gap-4">
              {/* 1. Proposed action */}
              <section className="rounded-xl border border-border bg-panel-2/35 p-3.5">
                <p className="text-[11px] font-semibold text-ink-3">Proposed action</p>
                <p className="mt-1 text-sm font-semibold text-ink-1">
                  {describeProposedAction(selected)}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">{selected.reason}</p>
              </section>

              {/* 2. Impact & guardrails */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-ink-2">Impact &amp; guardrails</h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-border bg-panel-2/35 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-ink-3">Risk tier</p>
                    <div className="mt-1">
                      <Badge variant={selected.riskTier === "L3" ? "needs" : "brass"}>
                        {selected.riskTier}
                      </Badge>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-panel-2/35 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-ink-3">Status</p>
                    <div className="mt-1">
                      <Badge variant={approvalStatusBadge(selected.status).variant}>
                        {approvalStatusBadge(selected.status).label}
                      </Badge>
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-panel-2/35 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-ink-3">Target</p>
                    <p className="mt-1 font-mono text-xs break-all text-ink-1 select-text">
                      {selected.targetType}: {selected.targetId}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-panel-2/35 px-3 py-2.5">
                    <p className="text-[11px] font-medium text-ink-3">Expiration</p>
                    <p className="mt-1 font-mono text-xs text-ink-1 tabular-nums">
                      {formatTimestamp(selected.expiresAt)}
                    </p>
                    {selected.status === "pending" && (
                      <p className="mt-0.5 text-[11px] text-ink-3">
                        Expires automatically if unreviewed
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* 3. Evidence & canonical payload */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold text-ink-2">
                  Evidence &amp; canonical payload
                </h3>
                <dl className="divide-y divide-border rounded-xl border border-border bg-panel-2/35 px-3.5 text-xs">
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Approval ID</dt>
                    <dd className="font-mono break-all text-ink-1 select-text">{selected.id}</dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Requester ID</dt>
                    <dd className="font-mono break-all text-ink-1 select-text">
                      {selected.requesterId}
                    </dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Agent key ID</dt>
                    <dd className="font-mono break-all text-ink-1 select-text">
                      {selected.requesterKeyId ?? "—"}
                    </dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Channel</dt>
                    <dd>
                      <Badge variant="default" className="font-mono text-[11px]">
                        {selected.requesterChannel}
                      </Badge>
                    </dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Reason</dt>
                    <dd className="break-words text-ink-1">{selected.reason}</dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Idempotency key</dt>
                    <dd className="font-mono break-all text-ink-1 select-text">
                      {selected.idempotencyKey ?? "—"}
                    </dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Reviewer</dt>
                    <dd className="font-mono break-all text-ink-1 select-text">
                      {selected.reviewerId ?? "—"}
                    </dd>
                  </div>
                  {selected.reviewNote && (
                    <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                      <dt className="font-medium text-ink-3">Review note</dt>
                      <dd className="break-words text-ink-1">{selected.reviewNote}</dd>
                    </div>
                  )}
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Created</dt>
                    <dd className="font-mono text-ink-1 tabular-nums">
                      {formatTimestamp(selected.createdAt)}
                    </dd>
                  </div>
                  <div className="grid gap-1 py-2 sm:grid-cols-[8.5rem_1fr] sm:gap-3">
                    <dt className="font-medium text-ink-3">Reviewed / Executed</dt>
                    <dd className="font-mono text-ink-1 tabular-nums">
                      {formatTimestamp(selected.reviewedAt)} /{" "}
                      {formatTimestamp(selected.executedAt)}
                    </dd>
                  </div>
                </dl>

                <div
                  data-testid="approval-payload"
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] text-zinc-100"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-coral-500" aria-hidden="true" />
                    <span>Signed payload</span>
                  </div>
                  <pre className="max-h-60 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-200 tabular-nums">
                    <code>{prettyJson(selected.payloadJson)}</code>
                  </pre>
                </div>

                {selected.resultJson && (
                  <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] text-zinc-100">
                    <div className="flex items-center gap-2 border-b border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-emerald-400">
                      <span>Execution result</span>
                    </div>
                    <pre className="max-h-48 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-200 tabular-nums">
                      <code>{prettyJson(selected.resultJson)}</code>
                    </pre>
                  </div>
                )}

                {selected.errorText && (
                  <div className="overflow-hidden rounded-xl border border-down/30 bg-[#0c0c0e] text-zinc-100">
                    <div className="flex items-center gap-2 border-b border-white/10 bg-down/10 px-3.5 py-2 text-xs font-semibold text-down">
                      <span>Execution error</span>
                    </div>
                    <pre className="max-h-40 overflow-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                      <code>{selected.errorText}</code>
                    </pre>
                  </div>
                )}

                {selectedSnippets && (
                  <TriModeCodeWell
                    title="Approval · inspect command"
                    rest={selectedSnippets.rest}
                    cli={selectedSnippets.cli}
                    mcp={selectedSnippets.mcp}
                  />
                )}
              </section>

              {/* 4. Decision footer */}
              {selected.status === "pending" && (
                <div className="sticky bottom-0 -mx-6 mt-auto space-y-3 border-t border-border bg-panel px-6 py-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="approval-review-note">Review note</Label>
                    <Input
                      id="approval-review-note"
                      value={reviewNote}
                      onChange={(event) => {
                        setReviewNote(event.target.value);
                        if (actionError) setActionError(null);
                      }}
                      placeholder="Optional for approval; required for rejection"
                      maxLength={240}
                      disabled={actionBusy !== null}
                    />
                  </div>

                  {actionError && (
                    <p role="alert" className="text-xs font-medium text-down">
                      {actionError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={actionBusy !== null}
                      onClick={() => void handleApprove()}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{actionBusy === "approve" ? "Executing…" : "Approve & execute"}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={actionBusy !== null}
                      onClick={() => void handleReject()}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{actionBusy === "reject" ? "Rejecting…" : "Reject"}</span>
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
