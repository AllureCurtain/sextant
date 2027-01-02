import { AlertTriangle, ChevronDown, Clock, Coins } from "lucide-react";
import { Badge, type BadgeVariant } from "#/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { HorizontalSegmentedBar, type HorizontalSegmentedBarSegment } from "#/components/ui/charts";
import { Skeleton } from "#/components/ui/skeleton";
import { useCreditLots } from "#/lib/api";
import { cn } from "#/lib/utils";
import type { CreditLot } from "#/server/api";

const DAY_MS = 86_400_000;
const SEVEN_DAYS_MS = 7 * DAY_MS;

const SOURCE_LABELS: Record<string, { label: string; variant: BadgeVariant }> = {
  redeem: { label: "Redemption", variant: "brass" },
  redemption: { label: "Redemption", variant: "brass" },
  purchase: { label: "Purchase", variant: "up" },
  subscription: { label: "Subscription", variant: "up" },
  signup: { label: "Welcome", variant: "default" },
  admin_grant: { label: "Admin grant", variant: "outline" },
  compensation: { label: "Compensation", variant: "default" },
};

function formatSourceKind(sourceKind: string): { label: string; variant: BadgeVariant } {
  const mapped = SOURCE_LABELS[sourceKind];
  if (mapped) return mapped;
  const words = sourceKind.replaceAll("_", " ").trim();
  if (!words) return { label: "Grant", variant: "default" };
  return {
    label: words.charAt(0).toUpperCase() + words.slice(1),
    variant: "default",
  };
}

function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

function formatExpiry(
  expiresAt: number | null,
  now: number,
): { text: string; isSoon: boolean; title?: string } {
  if (expiresAt === null) {
    return { text: "Never expires", isSoon: false };
  }
  const diffMs = expiresAt - now;
  const exactDate = new Date(expiresAt).toLocaleString();
  if (diffMs <= DAY_MS) {
    return { text: "Expires in <1d", isSoon: true, title: exactDate };
  }
  const days = Math.ceil(diffMs / DAY_MS);
  return {
    text: `Expires in ${days}d`,
    isSoon: diffMs <= SEVEN_DAYS_MS,
    title: exactDate,
  };
}

function compareActiveLots(a: CreditLot, b: CreditLot): number {
  const aExp = a.expiresAt ?? Number.POSITIVE_INFINITY;
  const bExp = b.expiresAt ?? Number.POSITIVE_INFINITY;
  if (aExp !== bExp) return aExp - bExp;
  return a.createdAt - b.createdAt;
}

export function CreditLotsCard({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { data, isLoading, isError } = useCreditLots();
  const now = Date.now();

  const lots = data?.lots ?? [];
  const activeLots = lots.filter((lot) => lot.remainingAmount > 0).sort(compareActiveLots);
  const inactiveLots = lots
    .filter((lot) => lot.remainingAmount <= 0)
    .sort((a, b) => b.createdAt - a.createdAt);

  let expiringSoonTotal = 0;
  let timedTotal = 0;
  let perpetualTotal = 0;

  for (const lot of activeLots) {
    if (lot.expiresAt === null) {
      perpetualTotal += lot.remainingAmount;
    } else if (lot.expiresAt - now <= SEVEN_DAYS_MS) {
      expiringSoonTotal += lot.remainingAmount;
    } else {
      timedTotal += lot.remainingAmount;
    }
  }

  const segments: HorizontalSegmentedBarSegment[] = [];
  if (expiringSoonTotal > 0) {
    segments.push({ label: "Expiring soon", value: expiringSoonTotal, tone: "warn" });
  }
  if (timedTotal > 0) {
    segments.push({ label: "Timed", value: timedTotal, tone: "brass" });
  }
  if (perpetualTotal > 0) {
    segments.push({ label: "Perpetual", value: perpetualTotal, tone: "up" });
  }

  const creditDebt = data?.creditDebt ?? 0;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>Credit lots</CardTitle>
        <CardDescription>
          Active credit grants are consumed earliest-expiring first (FIFO).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3.5">
        {isLoading && (
          <div className="space-y-2.5">
            <Skeleton className="h-3 w-full rounded-full" />
            <Skeleton className="h-24 w-full rounded-xl" />
          </div>
        )}

        {isError && (
          <p role="alert" className="text-sm text-down">
            Could not load credit lots.
          </p>
        )}

        {!isLoading && !isError && creditDebt > 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-down/25 bg-down/10 px-3.5 py-2.5 text-xs text-down">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <p className="leading-relaxed">
              <span className="font-mono font-semibold tabular-nums">
                {creditDebt.toLocaleString("en-US")}
              </span>{" "}
              credit{creditDebt === 1 ? "" : "s"} of refund debt. Future credit grants offset this
              balance first.
            </p>
          </div>
        )}

        {!isLoading && !isError && lots.length === 0 && (
          <div className="flex flex-col items-center rounded-xl border border-border bg-panel-2/25 px-4 py-6 text-center">
            <Coins className="h-5 w-5 text-ink-3" aria-hidden="true" />
            <p className="mt-2 text-sm text-ink-3">No credit lots recorded yet.</p>
          </div>
        )}

        {!isLoading && !isError && activeLots.length > 0 && (
          <>
            <div className="rounded-lg border border-border bg-panel-2/25 p-3">
              <HorizontalSegmentedBar segments={segments} ariaLabel="Credit lot composition" />
            </div>

            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/25">
              {activeLots.map((lot, index) => {
                const source = formatSourceKind(lot.sourceKind);
                const expiry = formatExpiry(lot.expiresAt, now);
                const ratio =
                  lot.initialAmount > 0
                    ? Math.min(100, Math.max(0, (lot.remainingAmount / lot.initialAmount) * 100))
                    : 0;

                return (
                  <div
                    key={lot.id}
                    className={cn(
                      "transition-colors duration-150 hover:bg-panel-2/45",
                      compact ? "px-3 py-2.5" : "px-3.5 py-3",
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-ink-3 tabular-nums select-none">
                          #{index + 1}
                        </span>
                        <Badge variant={source.variant}>{source.label}</Badge>
                      </div>
                      <span className="font-mono text-xs font-semibold text-ink-1 tabular-nums">
                        {lot.remainingAmount.toLocaleString("en-US")} /{" "}
                        {lot.initialAmount.toLocaleString("en-US")} credits
                      </span>
                    </div>

                    <div
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-panel ring-1 ring-border"
                    >
                      <div
                        className="h-full rounded-full bg-coral-500 transition-[width] duration-300"
                        style={{ width: `${ratio}%` }}
                      />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span
                        title={expiry.title}
                        className={cn(
                          "inline-flex items-center gap-1 font-mono tabular-nums",
                          expiry.isSoon ? "font-semibold text-warn" : "text-ink-3",
                        )}
                      >
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        {expiry.text}
                      </span>

                      <div className="flex items-center gap-2.5 font-mono text-[11px] text-ink-3 tabular-nums">
                        {lot.expiredAmount > 0 && (
                          <span>{lot.expiredAmount.toLocaleString("en-US")} expired</span>
                        )}
                        <span>Granted {formatShortDate(lot.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {!isLoading && !isError && lots.length > 0 && activeLots.length === 0 && (
          <p className="text-sm text-ink-3">No active spendable lots remaining.</p>
        )}

        {!isLoading && !isError && inactiveLots.length > 0 && (
          <details className="group overflow-hidden rounded-xl border border-border bg-panel-2/25">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-medium text-ink-2 transition-colors duration-150 select-none hover:text-ink-1 [&::-webkit-details-marker]:hidden">
              <span className="tabular-nums">
                Depleted &amp; expired lots ({inactiveLots.length})
              </span>
              <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 text-ink-3 transition-transform duration-200 group-open:rotate-180"
              />
            </summary>
            <div className="divide-y divide-border border-t border-border">
              {inactiveLots.map((lot) => {
                const source = formatSourceKind(lot.sourceKind);
                return (
                  <div
                    key={lot.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant={source.variant}>{source.label}</Badge>
                      <span className="font-mono text-ink-3 tabular-nums">
                        0 / {lot.initialAmount.toLocaleString("en-US")} credits
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 font-mono text-[11px] text-ink-3 tabular-nums">
                      {lot.expiredAmount > 0 ? (
                        <span>{lot.expiredAmount.toLocaleString("en-US")} expired</span>
                      ) : (
                        <span>Depleted</span>
                      )}
                      <span>{formatShortDate(lot.createdAt)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </CardContent>
    </Card>
  );
}
