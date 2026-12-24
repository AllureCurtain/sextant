import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { AdminReportView, type ReportRow } from "#/components/admin/admin-report-view";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/admin/security/audit")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminSecurityAuditRoute,
});

const AUDIT_HIDDEN_DETAIL_FIELDS = ["beforeJson", "afterJson"] as const;

interface ParsedJsonState {
  hasValue: boolean;
  formatted: string;
  object: Record<string, unknown> | null;
}

function parseJsonState(raw: unknown): ParsedJsonState {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return { hasValue: false, formatted: "None", object: null };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const isPlainObject = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
    return {
      hasValue: true,
      formatted: JSON.stringify(parsed, null, 2),
      object: isPlainObject ? (parsed as Record<string, unknown>) : null,
    };
  } catch {
    return { hasValue: true, formatted: raw, object: null };
  }
}

interface TopLevelDiff {
  added: Set<string>;
  changed: Set<string>;
  removed: Set<string>;
}

function computeTopLevelDiff(
  beforeObj: Record<string, unknown> | null,
  afterObj: Record<string, unknown> | null,
): TopLevelDiff {
  const added = new Set<string>();
  const changed = new Set<string>();
  const removed = new Set<string>();

  if (!beforeObj && afterObj) {
    for (const key of Object.keys(afterObj)) added.add(key);
    return { added, changed, removed };
  }
  if (beforeObj && !afterObj) {
    for (const key of Object.keys(beforeObj)) removed.add(key);
    return { added, changed, removed };
  }
  if (!beforeObj || !afterObj) {
    return { added, changed, removed };
  }

  const keys = new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]);
  for (const key of keys) {
    const inBefore = key in beforeObj;
    const inAfter = key in afterObj;
    if (!inBefore && inAfter) {
      added.add(key);
    } else if (inBefore && !inAfter) {
      removed.add(key);
    } else if (JSON.stringify(beforeObj[key]) !== JSON.stringify(afterObj[key])) {
      changed.add(key);
    }
  }
  return { added, changed, removed };
}

function renderJsonPaneLines(
  formatted: string,
  hasValue: boolean,
  side: "before" | "after",
  diff: TopLevelDiff,
) {
  if (!hasValue) {
    return <span className="text-zinc-500">None</span>;
  }

  const lines = formatted.split("\n");
  return lines.map((line, index) => {
    const topKeyMatch = /^ {2}"([^"]+)":/.exec(line);
    const key = topKeyMatch?.[1];
    let toneClass = "text-zinc-200";
    if (key) {
      if (side === "after" && diff.added.has(key)) {
        toneClass = "text-emerald-400";
      } else if (diff.changed.has(key)) {
        toneClass = "text-coral-500";
      } else if (side === "before" && diff.removed.has(key)) {
        toneClass = "text-down";
      }
    }
    return (
      <span key={`${side}-${index}`} className={cn("block", toneClass)}>
        {line}
      </span>
    );
  });
}

function AuditDetailExtras({ row, close }: { row: ReportRow; close: () => void }) {
  const before = parseJsonState(row.beforeJson);
  const after = parseJsonState(row.afterJson);
  const diff = computeTopLevelDiff(before.object, after.object);
  const approvalId =
    typeof row.approvalId === "string" && row.approvalId.trim().length > 0
      ? row.approvalId.trim()
      : null;

  const hasSummaryTags = diff.added.size > 0 || diff.changed.size > 0 || diff.removed.size > 0;

  return (
    <div className="space-y-4">
      <div
        data-testid="audit-diff-well"
        className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e] text-zinc-100 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <span className="h-1.5 w-1.5 rounded-full bg-coral-500" aria-hidden="true" />
            <span>State diff</span>
          </div>
          {hasSummaryTags && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              {[...diff.added].map((key) => (
                <span
                  key={`add-${key}`}
                  className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-emerald-400"
                >
                  +{key}
                </span>
              ))}
              {[...diff.changed].map((key) => (
                <span
                  key={`chg-${key}`}
                  className="rounded-full border border-coral-500/30 bg-coral-500/10 px-2 py-0.5 text-coral-500"
                >
                  ~{key}
                </span>
              ))}
              {[...diff.removed].map((key) => (
                <span
                  key={`rem-${key}`}
                  className="rounded-full border border-down/30 bg-down/10 px-2 py-0.5 text-down"
                >
                  -{key}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="grid divide-y divide-white/10 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          <div className="min-w-0 p-3.5">
            <p className="mb-2 font-sans text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              Before state
            </p>
            <pre className="max-h-64 overflow-auto font-mono text-xs leading-relaxed tabular-nums">
              <code>{renderJsonPaneLines(before.formatted, before.hasValue, "before", diff)}</code>
            </pre>
          </div>

          <div className="min-w-0 p-3.5">
            <p className="mb-2 font-sans text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">
              After state
            </p>
            <pre className="max-h-64 overflow-auto font-mono text-xs leading-relaxed tabular-nums">
              <code>{renderJsonPaneLines(after.formatted, after.hasValue, "after", diff)}</code>
            </pre>
          </div>
        </div>
      </div>

      {approvalId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-panel-2/60 p-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-1">
              <ShieldCheck
                className="h-4 w-4 text-coral-600 dark:text-coral-500"
                aria-hidden="true"
              />
              <span>Linked L3 approval</span>
            </div>
            <Badge variant="brass" className="max-w-full truncate font-mono text-[11px]">
              {approvalId}
            </Badge>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to={"/admin/security/approvals" as never} onClick={close}>
              <span>Inspect approval queue</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      )}
    </div>
  );
}

function AdminSecurityAuditRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="audit"
      initialQuery={q}
      kicker="Governance"
      accent="trail"
      description="Trace every administrative read, mutation, approval, and key lifecycle event."
      hiddenDetailFields={AUDIT_HIDDEN_DETAIL_FIELDS}
      renderDetailExtras={(row, close) => <AuditDetailExtras row={row} close={close} />}
    />
  );
}
