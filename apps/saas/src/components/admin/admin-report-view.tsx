import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type VisibilityState,
} from "@tanstack/react-table";
import { capabilities } from "@sextant/site-config";
import { ArrowUpRight, Eye, EyeOff, RotateCw, ShieldAlert, Terminal } from "lucide-react";
import { AdminPageHeader, type AdminHeaderBadge } from "#/components/admin/admin-header";
import { Badge, type BadgeVariant } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { TriModeCodeWell } from "#/components/ui/code-well";
import { DataTable } from "#/components/ui/data-table/data-table";
import { exportRowsToCsv, exportRowsToJson } from "#/components/ui/data-table/data-table-export";
import {
  DataTableFacetedFilter,
  type DataTableFacetedFilterOption,
} from "#/components/ui/data-table/data-table-faceted-filter";
import { DataTablePagination } from "#/components/ui/data-table/data-table-pagination";
import { DataTableToolbar } from "#/components/ui/data-table/data-table-toolbar";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import {
  adminProfile,
  operatorReports,
  reportPage,
  reports,
  type Report,
  type ReportPage,
  type ReportProjection,
} from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";

export type ReportRow = ReportPage["rows"][number];

export interface AdminReportViewProps {
  name: Report;
  initialQuery?: string;
  kicker?: string;
  accent?: string;
  description?: string;
  headerActions?: ReactNode;
  topSlot?: ReactNode;
  renderDetailExtras?: (row: ReportRow, close: () => void) => ReactNode;
  hiddenDetailFields?: readonly string[];
}

interface ReportFacetConfig {
  status?: { title: string; options: DataTableFacetedFilterOption[] };
  kind?: { title: string; options: DataTableFacetedFilterOption[] };
  currency?: { title: string; options: DataTableFacetedFilterOption[] };
}

const CURRENCY_OPTIONS: DataTableFacetedFilterOption[] = [
  { value: "usd", label: "USD" },
  { value: "eur", label: "EUR" },
  { value: "gbp", label: "GBP" },
  { value: "cny", label: "CNY" },
  { value: "jpy", label: "JPY" },
  { value: "cad", label: "CAD" },
  { value: "aud", label: "AUD" },
];

const REPORT_FACETS: Partial<Record<Report, ReportFacetConfig>> = {
  orders: {
    status: {
      title: "Status",
      options: [
        { value: "paid", label: "Paid" },
        { value: "partially_refunded", label: "Partially refunded" },
        { value: "refunded", label: "Refunded" },
        { value: "open", label: "Open" },
        { value: "creating", label: "Creating" },
        { value: "failed", label: "Failed" },
        { value: "expired", label: "Expired" },
      ],
    },
    currency: {
      title: "Currency",
      options: CURRENCY_OPTIONS,
    },
  },
  subscriptions: {
    status: {
      title: "Status",
      options: [
        { value: "active", label: "Active" },
        { value: "trialing", label: "Trialing" },
        { value: "past_due", label: "Past due" },
        { value: "unpaid", label: "Unpaid" },
        { value: "paused", label: "Paused" },
        { value: "canceled", label: "Canceled" },
        { value: "incomplete", label: "Incomplete" },
      ],
    },
  },
  revenue: {
    currency: {
      title: "Currency",
      options: CURRENCY_OPTIONS,
    },
  },
  ledger: {
    kind: {
      title: "Kind",
      options: [
        { value: "signup", label: "Signup" },
        { value: "purchase", label: "Purchase" },
        { value: "subscription", label: "Subscription" },
        { value: "redemption", label: "Redemption" },
        { value: "consume", label: "Consume" },
        { value: "reserve", label: "Reserve" },
        { value: "release", label: "Release" },
        { value: "expire", label: "Expire" },
        { value: "refund", label: "Refund" },
        { value: "admin_grant", label: "Admin grant" },
        { value: "admin_debit", label: "Admin debit" },
        { value: "compensation", label: "Compensation" },
      ],
    },
  },
  tasks: {
    status: {
      title: "Status",
      options: [
        { value: "queued", label: "Queued" },
        { value: "running", label: "Running" },
        { value: "succeeded", label: "Succeeded" },
        { value: "failed", label: "Failed" },
      ],
    },
    kind: {
      title: "Kind",
      options: [
        { value: "chat", label: "Chat" },
        { value: "summarize", label: "Summarize" },
        { value: "translate", label: "Translate" },
        { value: "image", label: "Image" },
        { value: "edit-image", label: "Edit image" },
        { value: "caption", label: "Caption" },
        { value: "speech", label: "Speech" },
        { value: "taglines", label: "Taglines" },
        { value: "decision", label: "Decision" },
        { value: "search", label: "Search" },
      ],
    },
  },
  files: {
    status: {
      title: "Status",
      options: [
        { value: "ready", label: "Ready" },
        { value: "uploading", label: "Uploading" },
        { value: "deleting", label: "Deleting" },
      ],
    },
  },
  keys: {
    status: {
      title: "Status",
      options: [
        { value: "active", label: "Active" },
        { value: "revoked", label: "Revoked" },
      ],
    },
  },
  alerts: {
    status: {
      title: "Status",
      options: [
        { value: "pending", label: "Pending" },
        { value: "processing", label: "Processing" },
        { value: "sent", label: "Sent" },
        { value: "failed", label: "Failed" },
      ],
    },
  },
  newsletter: {
    status: {
      title: "Status",
      options: [
        { value: "synced", label: "Synced" },
        { value: "pending", label: "Pending" },
        { value: "processing", label: "Processing" },
        { value: "failed", label: "Failed" },
      ],
    },
  },
  audit: {
    status: {
      title: "Outcome",
      options: [
        { value: "ok", label: "OK" },
        { value: "denied", label: "Denied" },
        { value: "failed", label: "Failed" },
      ],
    },
    kind: {
      title: "Channel",
      options: [
        { value: "session", label: "Session" },
        { value: "api", label: "API" },
        { value: "mcp", label: "MCP" },
      ],
    },
  },
};

const BASE_FIELDS: Record<Report, string[]> = {
  orders: [
    "product",
    "status",
    "paidCents",
    "refundedCents",
    "creditStatus",
    "settledAt",
    "listCents",
    "createdAt",
    "orderId",
  ],
  revenue: ["currency", "payments", "paidCents", "refundedCents", "netCents"],
  subscriptions: ["id", "orderId", "plan", "interval", "status", "cancellation", "updatedAt"],
  ledger: ["id", "kind", "amount", "balance", "debt", "orderId", "createdAt"],
  usage: ["id", "credits", "createdAt"],
  tasks: ["id", "kind", "status", "cost", "attempts", "createdAt"],
  files: ["id", "status", "bytes", "createdAt"],
  keys: ["id", "status", "createdAt"],
  newsletter: ["id", "status", "attempts", "subscription", "createdAt"],
  waitlist: ["id", "createdAt"],
  alerts: ["id", "status", "attempts", "createdAt"],
  jobs: ["id", "provider", "status", "attempts", "createdAt", "expiresAt"],
  audit: ["actorId", "operation", "channel", "outcome", "createdAt"],
};

const DEFAULT_HIDDEN_FIELDS = new Set([
  "userId",
  "requestId",
  "keyId",
  "customerId",
  "grantId",
  "reversalId",
  "settlementId",
  "expectedCredits",
  "granted",
  "reversed",
  "beforeJson",
  "afterJson",
  "idempotencyKey",
  "approvalId",
  "paymentId",
]);

const UP_STATUSES = new Set([
  "paid",
  "active",
  "succeeded",
  "sent",
  "synced",
  "ok",
  "granted",
  "ready",
  "subscribed",
]);

const WARN_STATUSES = new Set([
  "pending",
  "queued",
  "running",
  "partially_refunded",
  "processing",
  "uploading",
  "trialing",
  "past_due",
  "creating",
  "open",
  "unsettled",
  "partially_reversed",
  "scheduled",
]);

const DOWN_STATUSES = new Set([
  "failed",
  "revoked",
  "expired",
  "refunded",
  "denied",
  "canceled",
  "deleting",
  "missing_grant",
  "grant_mismatch",
  "missing_reversal",
  "reversed",
  "unpaid",
  "unsubscribed",
]);

const BADGE_FIELDS = new Set(["status", "creditStatus", "outcome", "subscription", "cancellation"]);
const TAG_FIELDS = new Set(["kind", "channel", "provider", "plan", "interval"]);
const MONO_COUNT_FIELDS = new Set([
  "amount",
  "balance",
  "debt",
  "credits",
  "cost",
  "attempts",
  "payments",
  "bytes",
  "expectedCredits",
  "granted",
  "reversed",
]);

function formatFieldTitle(field: string): string {
  return field
    .replace(/([A-Z])/g, " $1")
    .replace(/\bId$/i, "ID")
    .replace(/\bCents$/i, "")
    .replace(/^./, (letter) => letter.toUpperCase())
    .trim();
}

function statusBadgeVariant(raw: string): BadgeVariant {
  const normalized = raw.toLowerCase();
  if (UP_STATUSES.has(normalized)) return "up";
  if (WARN_STATUSES.has(normalized)) return "warn";
  if (DOWN_STATUSES.has(normalized)) return "down";
  return "outline";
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

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[index]}`;
}

function formatTimestamp(ms: number): string {
  return new Date(ms).toLocaleString("en-US");
}

function formatPlainValue(row: ReportRow, field: string): string {
  const value = row[field];
  if (value === null || value === undefined) return "—";
  if (field.endsWith("At") && typeof value === "number") {
    return formatTimestamp(value);
  }
  if (field.endsWith("Cents") && typeof value === "number") {
    return formatCurrency(value, row.currency);
  }
  if (field === "bytes" && typeof value === "number") {
    return `${formatBytes(value)} (${value.toLocaleString("en-US")} B)`;
  }
  if (typeof value === "string" && (BADGE_FIELDS.has(field) || field === "kind")) {
    return value.replaceAll("_", " ");
  }
  if (typeof value === "number") {
    return value.toLocaleString("en-US");
  }
  return String(value);
}

function renderCellValue(name: Report, row: ReportRow, field: string): ReactNode {
  const value = row[field];
  if (value === null || value === undefined) {
    return <span className="text-ink-3">—</span>;
  }

  if (field.endsWith("At") && typeof value === "number") {
    return (
      <span className="font-mono text-xs whitespace-nowrap text-ink-2 tabular-nums">
        {formatTimestamp(value)}
      </span>
    );
  }

  if (field.endsWith("Cents") && typeof value === "number") {
    return (
      <span className="font-mono text-xs font-medium whitespace-nowrap text-ink-1 tabular-nums">
        {formatCurrency(value, row.currency)}
      </span>
    );
  }

  if (typeof value === "string" && BADGE_FIELDS.has(field)) {
    return <Badge variant={statusBadgeVariant(value)}>{value.replaceAll("_", " ")}</Badge>;
  }

  if (typeof value === "string" && TAG_FIELDS.has(field)) {
    return (
      <Badge variant="default" className="font-mono text-[11px]">
        {value.replaceAll("_", " ")}
      </Badge>
    );
  }

  if (field === "bytes" && typeof value === "number") {
    return (
      <span className="font-mono text-xs whitespace-nowrap text-ink-1 tabular-nums">
        {formatBytes(value)}
      </span>
    );
  }

  if (field === "amount" && name === "ledger" && typeof value === "number") {
    const signed = value > 0 ? `+${value.toLocaleString("en-US")}` : value.toLocaleString("en-US");
    return (
      <span
        className={cn(
          "font-mono text-xs font-semibold whitespace-nowrap tabular-nums",
          value > 0 ? "text-up" : value < 0 ? "text-down" : "text-ink-1",
        )}
      >
        {signed}
      </span>
    );
  }

  if (typeof value === "number" && MONO_COUNT_FIELDS.has(field)) {
    return (
      <span className="font-mono text-xs whitespace-nowrap text-ink-1 tabular-nums">
        {value.toLocaleString("en-US")}
      </span>
    );
  }

  if (field === "currency" && typeof value === "string") {
    return <span className="font-mono text-xs font-semibold uppercase text-ink-1">{value}</span>;
  }

  if (
    field === "id" ||
    field.endsWith("Id") ||
    field === "prefix" ||
    field === "productCode" ||
    field === "operation"
  ) {
    return (
      <span
        title={String(value)}
        className="block max-w-[180px] truncate font-mono text-xs text-ink-2"
      >
        {String(value)}
      </span>
    );
  }

  return (
    <span title={String(value)} className="block max-w-[220px] truncate text-sm text-ink-1">
      {String(value)}
    </span>
  );
}

function shellQuote(value: string): string {
  if (/^[a-zA-Z0-9._:@/,+-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function buildCodeSnippets({
  name,
  q,
  statuses,
  kinds,
  currency,
  limit,
  projection,
}: {
  name: Report;
  q: string;
  statuses: string[];
  kinds: string[];
  currency: string | null;
  limit: number;
  projection: ReportProjection;
}) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const params = new URLSearchParams();
  const mcpArgs: Record<string, string | number> = {};
  const cliFlags: string[] = [];

  if (q) {
    params.set("q", q);
    mcpArgs.q = q;
    cliFlags.push(`--q ${shellQuote(q)}`);
  }
  if (statuses.length > 0) {
    const csv = statuses.join(",");
    params.set("status", csv);
    mcpArgs.status = csv;
    cliFlags.push(`--status ${shellQuote(csv)}`);
  }
  if (kinds.length > 0) {
    const csv = kinds.join(",");
    params.set("kind", csv);
    mcpArgs.kind = csv;
    cliFlags.push(`--kind ${shellQuote(csv)}`);
  }
  if (currency) {
    params.set("currency", currency);
    mcpArgs.currency = currency;
    cliFlags.push(`--currency ${shellQuote(currency)}`);
  }
  if (projection === "full") {
    params.set("projection", "full");
    mcpArgs.projection = "full";
    cliFlags.push("--projection full");
  }
  if (name !== "jobs") {
    params.set("limit", String(limit));
    mcpArgs.limit = limit;
    cliFlags.push(`--limit ${limit}`);
  }

  const queryString = params.toString();
  const restUrl = `${origin}/api/admin/reports/${name}${queryString ? `?${queryString}` : ""}`;
  const rest = [
    `curl -sS "${restUrl}" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Accept: application/json"`,
  ].join("\n");

  const cli = [`sextant-admin ${name}`, ...cliFlags].join(" ");

  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: `admin_${name}`,
        arguments: mcpArgs,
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

function defaultVisibilityFor(name: Report, fieldNames: string[]): VisibilityState {
  const visibility: VisibilityState = {};
  const orderDefaultVisible = new Set([
    "product",
    "status",
    "paidCents",
    "refundedCents",
    "creditStatus",
    "settledAt",
    "userEmail",
  ]);
  for (const field of fieldNames) {
    if (name === "orders") {
      visibility[field] = orderDefaultVisible.has(field);
    } else if (field === "currency") {
      visibility[field] = name === "revenue";
    } else {
      visibility[field] = !DEFAULT_HIDDEN_FIELDS.has(field);
    }
  }
  return visibility;
}

function getRowKey(row: ReportRow, index: number): string {
  const parts = [row.id, row.settlementId, row.orderId, row.requestId, row.currency].filter(
    (part) => part !== null && part !== undefined && String(part).length > 0,
  );
  return parts.length > 0 ? `${parts.join(":")}:${index}` : String(index);
}

/**
 * Upgraded operational report table view backed by TanStack Table v8, server-side
 * faceted filters, redacted/full projection switching, right-anchored inspection sheet,
 * server/client exports, and live tri-mode REST/CLI/MCP command previews.
 */
export function AdminReportView({
  name,
  initialQuery,
  kicker,
  accent,
  description,
  headerActions,
  topSlot,
  renderDetailExtras,
  hiddenDetailFields,
}: AdminReportViewProps) {
  const ownerId = useAccountId();
  const { data: session, isPending: sessionPending } = useSessionQuery();

  const role = session?.user.role;
  const profile = adminProfile(role);
  const full = profile === "admin";
  const reportMeta = reports[name];
  const capabilityEnabled = !reportMeta.capability || capabilities[reportMeta.capability];
  const allowedReports = operatorReports(role, capabilities);
  const hasAccess = Boolean(session?.isAdmin) && capabilityEnabled && allowedReports.includes(name);

  const [searchInput, setSearchInput] = useState(initialQuery ?? "");
  const [committedQuery, setCommittedQuery] = useState((initialQuery ?? "").trim());
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedKinds, setSelectedKinds] = useState<string[]>([]);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [limit, setLimit] = useState<number>(20);
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const [projection, setProjection] = useState<ReportProjection>("redacted");
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(() =>
    defaultVisibilityFor(name, BASE_FIELDS[name]),
  );
  const [showCodeWell, setShowCodeWell] = useState(false);
  const [detail, setDetail] = useState<ReportRow | null>(null);
  const [retryingJob, setRetryingJob] = useState(false);
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const next = initialQuery ?? "";
    setSearchInput(next);
    setCommittedQuery(next.trim());
    setSelectedStatuses([]);
    setSelectedKinds([]);
    setSelectedCurrency(null);
    setCursorHistory([]);
    setProjection("redacted");
    setColumnVisibility(defaultVisibilityFor(name, BASE_FIELDS[name]));
    setDetail(null);
    setActionMessage("");
    setActionError(false);
    setExportError(null);
  }, [name, initialQuery]);

  const effectiveProjection: ReportProjection = full ? projection : "redacted";
  const activeCursor = cursorHistory.at(-1);
  const statusCsv = selectedStatuses.join(",");
  const kindCsv = selectedKinds.join(",");

  const query = useQuery({
    queryKey: privateQueryKey(
      "admin-reports",
      ownerId,
      full,
      name,
      committedQuery,
      statusCsv,
      kindCsv,
      selectedCurrency ?? "",
      limit,
      activeCursor ?? "",
      effectiveProjection,
    ),
    enabled: Boolean(ownerId) && hasAccess,
    meta: { private: true, ownerId },
    retry: false,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      if (committedQuery) params.set("q", committedQuery);
      if (statusCsv) params.set("status", statusCsv);
      if (kindCsv) params.set("kind", kindCsv);
      if (selectedCurrency) params.set("currency", selectedCurrency);
      if (name !== "jobs") params.set("limit", String(limit));
      if (activeCursor) params.set("cursor", activeCursor);
      if (effectiveProjection === "full") params.set("projection", "full");
      const queryString = params.toString();
      const response = await fetch(
        `/api/admin/reports/${name}${queryString ? `?${queryString}` : ""}`,
        {
          signal,
          headers: { Accept: "application/json" },
        },
      );
      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }
      return reportPage.parse(await response.json());
    },
  });

  const rows = useMemo(() => query.data?.rows ?? [], [query.data?.rows]);

  const fieldNames = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();
    const base = BASE_FIELDS[name].filter(
      (field) => !(name === "orders" && field === "creditStatus" && !capabilities.credits),
    );
    for (const field of base) {
      seen.add(field);
      ordered.push(field);
    }
    for (const row of rows) {
      for (const field of Object.keys(row)) {
        if (!seen.has(field)) {
          seen.add(field);
          ordered.push(field);
        }
      }
    }
    return ordered;
  }, [name, rows]);

  useEffect(() => {
    setColumnVisibility((prev) => {
      const defaults = defaultVisibilityFor(name, fieldNames);
      let changed = false;
      const next = { ...prev };
      for (const field of fieldNames) {
        if (!(field in next)) {
          next[field] = defaults[field] ?? true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [name, fieldNames]);

  const columns = useMemo<ColumnDef<ReportRow>[]>(() => {
    const dataColumns: ColumnDef<ReportRow>[] = fieldNames.map((field) => ({
      id: field,
      accessorFn: (row) => row[field] ?? null,
      header: formatFieldTitle(field),
      cell: ({ row }) => renderCellValue(name, row.original, field),
    }));

    dataColumns.push({
      id: "actions",
      header: "Details",
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            setDetail(row.original);
            setActionMessage("");
            setActionError(false);
          }}
        >
          Inspect
        </Button>
      ),
    });

    return dataColumns;
  }, [fieldNames, name]);

  const hiddenDetailFieldSet = useMemo(
    () => new Set(hiddenDetailFields ?? []),
    [hiddenDetailFields],
  );

  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (row, index) => getRowKey(row, index),
    getCoreRowModel: getCoreRowModel(),
    state: { columnVisibility },
    onColumnVisibilityChange: setColumnVisibility,
  });

  const facets = REPORT_FACETS[name];
  const hasActiveFilters = Boolean(
    committedQuery ||
    searchInput.trim() ||
    selectedStatuses.length > 0 ||
    selectedKinds.length > 0 ||
    selectedCurrency !== null,
  );

  const codeSnippets = useMemo(
    () =>
      buildCodeSnippets({
        name,
        q: committedQuery,
        statuses: selectedStatuses,
        kinds: selectedKinds,
        currency: selectedCurrency,
        limit,
        projection: effectiveProjection,
      }),
    [
      name,
      committedQuery,
      selectedStatuses,
      selectedKinds,
      selectedCurrency,
      limit,
      effectiveProjection,
    ],
  );

  async function handleExport(format: "csv" | "json") {
    setExportError(null);
    if (!full) {
      if (format === "csv") {
        exportRowsToCsv(`${name}.csv`, rows);
      } else {
        exportRowsToJson(`${name}.json`, rows);
      }
      return;
    }

    const params = new URLSearchParams();
    params.set("format", format);
    if (committedQuery) params.set("q", committedQuery);
    if (statusCsv) params.set("status", statusCsv);
    if (kindCsv) params.set("kind", kindCsv);
    if (selectedCurrency) params.set("currency", selectedCurrency);
    if (effectiveProjection === "full") params.set("projection", "full");

    try {
      const response = await fetch(`/api/admin/reports/${name}/export?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`Export failed (${response.status})`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${name}.${format}`;
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Could not download the export. Refresh and try again.");
    }
  }

  async function handleRetryFailedJob(id: string) {
    if (retryingJob) return;
    setRetryingJob(true);
    setActionMessage("");
    setActionError(false);
    try {
      const response = await fetch(`/api/admin/jobs/${encodeURIComponent(id)}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!response.ok) {
        throw new Error("Retry failed");
      }
      setActionMessage("Retry queued.");
      setActionError(false);
      await query.refetch();
    } catch {
      setActionMessage("Could not queue a retry. Refresh the job status.");
      setActionError(true);
    } finally {
      setRetryingJob(false);
    }
  }

  function handleResetFilters() {
    setSearchInput("");
    setCommittedQuery("");
    setSelectedStatuses([]);
    setSelectedKinds([]);
    setSelectedCurrency(null);
    setCursorHistory([]);
  }

  if (sessionPending) {
    return (
      <div className="glass-surface rounded-[22px] p-8 text-sm text-ink-3" role="status">
        Loading {reportMeta.title.toLowerCase()}…
      </div>
    );
  }

  if (!capabilityEnabled) {
    return (
      <Card className="glass-surface rounded-[22px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-warn" aria-hidden="true" />
            {reportMeta.title} unavailable
          </CardTitle>
          <CardDescription>
            This operational report requires the{" "}
            <code className="font-mono text-xs text-ink-1">{reportMeta.capability}</code>{" "}
            capability, which is currently disabled in site configuration.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!hasAccess) {
    return (
      <Card className="glass-surface rounded-[22px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-down" aria-hidden="true" />
            Forbidden
          </CardTitle>
          <CardDescription>
            Your current operator profile does not have permission to view{" "}
            {reportMeta.title.toLowerCase()}.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [];
  if (full) {
    headerBadges.push({
      label: effectiveProjection === "full" ? "Full PII" : "Redacted",
      tone: effectiveProjection === "full" ? "warn" : "default",
    });
  } else {
    headerBadges.push({ label: "Read-only", tone: "default" });
  }
  if (query.data) {
    headerBadges.push({
      label: `${rows.length} ${rows.length === 1 ? "row" : "rows"}`,
      tone: "brass",
    });
  }

  const searchPlaceholder =
    name === "orders"
      ? "User, order, subscription or payment ID…"
      : effectiveProjection === "full"
        ? "Search exact ID, email, or name…"
        : "Filter by exact ID…";

  return (
    <div className="min-w-0 space-y-6">
      <AdminPageHeader
        kicker={kicker}
        title={reportMeta.title}
        accent={accent}
        description={description}
        badges={headerBadges}
        actions={headerActions}
      />

      {topSlot && <div className="min-w-0 [&>*:first-child]:mt-0">{topSlot}</div>}

      <section className="glass-surface min-w-0 space-y-4 rounded-[22px] p-4 sm:p-6">
        <DataTableToolbar
          table={table}
          searchValue={searchInput}
          onSearchChange={(value) => {
            setSearchInput(value.slice(0, 180));
            if (value === "" && committedQuery !== "") {
              setCommittedQuery("");
              setCursorHistory([]);
            }
          }}
          searchPlaceholder={searchPlaceholder}
          searchAriaLabel={`Search ${reportMeta.title}`}
          onSearchSubmit={() => {
            setCursorHistory([]);
            setCommittedQuery(searchInput.trim());
          }}
          hasActiveFilters={hasActiveFilters}
          onReset={handleResetFilters}
          onRefresh={() => {
            void query.refetch();
          }}
          isFetching={query.isFetching}
          onExportCsv={() => {
            void handleExport("csv");
          }}
          onExportJson={() => {
            void handleExport("json");
          }}
          filters={
            <>
              {facets?.status && (
                <DataTableFacetedFilter
                  title={facets.status.title}
                  options={facets.status.options}
                  selected={selectedStatuses}
                  onChange={(next) => {
                    setSelectedStatuses(next);
                    setCursorHistory([]);
                  }}
                />
              )}
              {facets?.kind && (
                <DataTableFacetedFilter
                  title={facets.kind.title}
                  options={facets.kind.options}
                  selected={selectedKinds}
                  onChange={(next) => {
                    setSelectedKinds(next);
                    setCursorHistory([]);
                  }}
                />
              )}
              {facets?.currency && (
                <DataTableFacetedFilter
                  title={facets.currency.title}
                  options={facets.currency.options}
                  selected={selectedCurrency ? [selectedCurrency] : []}
                  onChange={(next) => {
                    setSelectedCurrency(next.length > 0 ? next[next.length - 1]! : null);
                    setCursorHistory([]);
                  }}
                />
              )}
            </>
          }
          actions={
            <>
              {full && (
                <Button
                  type="button"
                  variant={effectiveProjection === "full" ? "primary" : "outline"}
                  size="sm"
                  className="h-9"
                  aria-pressed={effectiveProjection === "full"}
                  onClick={() => {
                    setProjection((prev) => (prev === "full" ? "redacted" : "full"));
                    setCursorHistory([]);
                  }}
                >
                  {effectiveProjection === "full" ? (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Full PII</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Redacted</span>
                    </>
                  )}
                </Button>
              )}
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
            </>
          }
        />

        {exportError && (
          <p role="alert" className="text-sm text-down">
            {exportError}
          </p>
        )}

        {showCodeWell && (
          <TriModeCodeWell
            title={`${reportMeta.title} · live query`}
            rest={codeSnippets.rest}
            cli={codeSnippets.cli}
            mcp={codeSnippets.mcp}
          />
        )}

        <DataTable
          table={table}
          ariaLabel={reportMeta.title}
          isLoading={query.isPending}
          error={query.isError ? "Could not load records. Refresh to try again." : null}
          onRetry={() => {
            void query.refetch();
          }}
          retryLabel="Retry"
          emptyMessage="No matching records."
        />

        <DataTablePagination
          page={cursorHistory.length + 1}
          hasPrevious={cursorHistory.length > 0}
          hasNext={Boolean(query.data?.next)}
          onPrevious={() => {
            setCursorHistory((prev) => prev.slice(0, -1));
          }}
          onNext={() => {
            const nextCursor = query.data?.next;
            if (nextCursor) {
              setCursorHistory((prev) => [...prev, nextCursor]);
            }
          }}
          pageSize={name !== "jobs" ? limit : undefined}
          onPageSizeChange={
            name !== "jobs"
              ? (nextSize) => {
                  setLimit(nextSize);
                  setCursorHistory([]);
                }
              : undefined
          }
          summary={
            query.data
              ? `Showing ${rows.length} ${rows.length === 1 ? "record" : "records"}${
                  effectiveProjection === "full" ? " · full projection" : " · redacted projection"
                }`
              : undefined
          }
        />
      </section>

      <Sheet
        open={Boolean(detail)}
        onOpenChange={(open) => {
          if (!open) {
            setDetail(null);
            setActionMessage("");
            setActionError(false);
          }
        }}
      >
        <SheetContent side="right" aria-label="Record details">
          <SheetHeader>
            <SheetTitle>Record details</SheetTitle>
            <SheetDescription>
              {reportMeta.title} payload ({effectiveProjection} projection).
            </SheetDescription>
          </SheetHeader>

          {detail && (
            <div className="flex flex-1 flex-col gap-5">
              <dl className="divide-y divide-border rounded-2xl border border-border bg-panel-2/40 px-4 text-sm">
                {Object.keys(detail)
                  .filter((field) => !hiddenDetailFieldSet.has(field))
                  .map((field) => (
                    <div key={field} className="grid gap-1 py-3 sm:grid-cols-[9.5rem_1fr] sm:gap-3">
                      <dt className="text-xs font-medium text-ink-3">{formatFieldTitle(field)}</dt>
                      <dd className="font-mono text-xs break-all text-ink-1 tabular-nums">
                        {BADGE_FIELDS.has(field) && typeof detail[field] === "string" ? (
                          <Badge variant={statusBadgeVariant(String(detail[field]))}>
                            {String(detail[field]).replaceAll("_", " ")}
                          </Badge>
                        ) : (
                          formatPlainValue(detail, field)
                        )}
                      </dd>
                    </div>
                  ))}
              </dl>

              {renderDetailExtras?.(detail, () => setDetail(null))}

              {name === "orders" && capabilities.credits && detail.orderId && (
                <div>
                  <Button asChild variant="outline" size="sm">
                    <Link
                      to="/admin/credits/ledger"
                      search={{ q: String(detail.orderId) }}
                      onClick={() => setDetail(null)}
                    >
                      <span>View order ledger</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              )}

              {full && name === "jobs" && detail.status === "failed" && detail.id && (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={retryingJob}
                    onClick={() => void handleRetryFailedJob(String(detail.id))}
                  >
                    <RotateCw
                      className={cn("h-3.5 w-3.5", retryingJob && "motion-safe:animate-spin")}
                      aria-hidden="true"
                    />
                    <span>{retryingJob ? "Queueing retry…" : "Retry failed job"}</span>
                  </Button>
                </div>
              )}

              <p role="status" className={cn("text-sm", actionError ? "text-down" : "text-up")}>
                {actionMessage}
              </p>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
