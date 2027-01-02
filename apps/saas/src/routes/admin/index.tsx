import { capabilities } from "@sextant/site-config";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Coins,
  CreditCard,
  Info,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AdminPageHeader } from "#/components/admin/admin-header";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import {
  AreaSparkline,
  GroupedBarChart,
  HorizontalSegmentedBar,
  type GroupedBarGroup,
} from "#/components/ui/charts";
import { Delayed } from "#/components/ui/delayed";
import { Skeleton } from "#/components/ui/skeleton";
import {
  adminProfile,
  operatorReports,
  reports,
  type AdminOverviewResponse,
} from "#/lib/admin-contract";
import { REPORT_TO_ROUTE } from "#/lib/admin-nav";
import { useAdminOverview, useSessionQuery } from "#/lib/api";
import { cn } from "#/lib/utils";

const WINDOWS: Array<7 | 30 | 90> = [7, 30, 90];

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency.toUpperCase(),
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}

function shortDayLabel(day: string): string {
  return day.length >= 10 ? day.slice(5, 10) : day;
}

function bucketCreditFlow(
  dailyFlow: NonNullable<AdminOverviewResponse["credits"]>["dailyFlow"],
): GroupedBarGroup[] {
  if (dailyFlow.length === 0) return [];
  const maxGroups = 10;
  const bucketSize = Math.max(1, Math.ceil(dailyFlow.length / maxGroups));
  const groups: GroupedBarGroup[] = [];

  for (let index = 0; index < dailyFlow.length; index += bucketSize) {
    const slice = dailyFlow.slice(index, index + bucketSize);
    const granted = slice.reduce((sum, item) => sum + item.granted, 0);
    const consumed = slice.reduce((sum, item) => sum + item.consumed, 0);
    const expired = slice.reduce((sum, item) => sum + item.expired, 0);
    groups.push({
      label: shortDayLabel(slice[0].day),
      series: [
        { key: "granted", label: "Granted", value: granted, tone: "up" },
        { key: "consumed", label: "Consumed", value: consumed, tone: "brass" },
        { key: "expired", label: "Expired", value: expired, tone: "muted" },
      ],
    });
  }

  return groups;
}

export const Route = createFileRoute("/admin/")({
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const parentContext = useRouteContext({ from: "/admin" });
  const { data: sessionInfo } = useSessionQuery();
  const role = sessionInfo?.user.role ?? parentContext.role;
  const profile = adminProfile(role);
  const full = profile === "admin";
  const allowedReports = useMemo(() => operatorReports(role, capabilities), [role]);

  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [growthSeries, setGrowthSeries] = useState<"signups" | "receipts">("signups");
  const { data: overview, isLoading, isFetching, error, refetch } = useAdminOverview(days, full);

  const primaryCurrency = useMemo(() => {
    const first =
      overview?.revenue?.byCurrency[0]?.currency ?? overview?.revenue?.daily[0]?.currency;
    return first ?? "usd";
  }, [overview]);

  const signupPoints = useMemo(
    () =>
      (overview?.users.dailySignups ?? []).map((point) => ({
        label: point.day,
        value: point.count,
      })),
    [overview],
  );

  const revenuePoints = useMemo(() => {
    const daily = overview?.revenue?.daily ?? [];
    if (daily.length === 0) return [];
    const byDay = new Map<string, number>();
    for (const row of daily) {
      if (row.currency.toLowerCase() !== primaryCurrency.toLowerCase()) continue;
      byDay.set(row.day, (byDay.get(row.day) ?? 0) + row.netCents);
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, netCents]) => ({ label: day, value: netCents }));
  }, [overview, primaryCurrency]);

  const creditFlowGroups = useMemo(
    () => (overview?.credits ? bucketCreditFlow(overview.credits.dailyFlow) : []),
    [overview],
  );

  if (!full) {
    return (
      <div className="min-w-0 space-y-4">
        <AdminPageHeader
          title="Reports"
          description="Your operator role grants read-only access to the operational reports listed below."
          badges={[
            { label: profile ?? "operator", tone: "brass" },
            { label: `${allowedReports.length} enabled`, tone: "default" },
          ]}
        />

        {allowedReports.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-ink-3">
              No operational reports are enabled for your role in the current deployment.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {allowedReports.map((report) => (
              <Card
                key={report}
                className="transition-[border-color,box-shadow] duration-150 hover:border-border-strong"
              >
                <CardHeader className="p-4 pb-2">
                  <CardTitle>{reports[report].title}</CardTitle>
                  <CardDescription className="font-mono text-xs select-text">
                    {report}
                  </CardDescription>
                </CardHeader>
                <CardContent className="p-4 pt-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link to={REPORT_TO_ROUTE[report] as never}>
                      Open report
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  const totalAttention = overview
    ? overview.attention.pendingApprovals +
      overview.attention.failedPaymentAlerts +
      overview.attention.failedNewsletterSyncs +
      overview.attention.failedMailJobs
    : 0;

  const restSnippet = `curl -sS "$SEXTANT_ADMIN_URL/api/admin/overview?days=${days}" \\
  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\
  -H "Accept: application/json"`;
  const cliSnippet = `pnpm admin overview --days ${days}`;
  const mcpSnippet = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_overview",
        arguments: { days },
      },
    },
    null,
    2,
  );

  const activeSparklineMode =
    growthSeries === "receipts" && capabilities.billing && revenuePoints.length > 0
      ? "receipts"
      : "signups";

  const subscriptions = overview?.subscriptions ?? [];
  const primarySubscription = subscriptions[0];
  const totalActiveSubscriptions = subscriptions.reduce((sum, item) => sum + item.activeCount, 0);

  return (
    <div className="min-w-0 space-y-4">
      <AdminPageHeader
        title="Operations"
        description="Windowed account growth, contracted list MRR vs. cash receipts, credit flow, and outbox health."
        codeWell={{
          title: "Overview telemetry",
          rest: restSnippet,
          cli: cliSnippet,
          mcp: mcpSnippet,
        }}
        actions={
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Telemetry window"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-panel-2 p-0.5 select-none"
            >
              {WINDOWS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={days === option}
                  onClick={() => setDays(option)}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors duration-150",
                    days === option
                      ? "bg-panel text-ink-1 shadow-xs"
                      : "text-ink-3 hover:text-ink-1",
                  )}
                >
                  {option}d
                </button>
              ))}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Refresh overview"
              disabled={isFetching}
              onClick={() => void refetch()}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", isFetching && "motion-safe:animate-spin")}
                aria-hidden="true"
              />
            </Button>
          </div>
        }
      />

      {error && (
        <Card role="alert" className="border-down/35 bg-down/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-down">{error.message}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
              Retry overview
            </Button>
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <Delayed delayMs={150}>
          <div className="space-y-4">
            <Skeleton className="h-10 w-full rounded-xl" />
            <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Card key={idx}>
                  <CardHeader className="p-4 pb-2">
                    <Skeleton className="h-3.5 w-24" />
                    <Skeleton className="mt-2 h-7 w-28" />
                  </CardHeader>
                  <CardContent className="space-y-2 p-4 pt-0">
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3.5 w-2/3" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardContent className="p-5">
                  <Skeleton className="h-44 w-full" />
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-5">
                  <Skeleton className="h-44 w-full" />
                </CardContent>
              </Card>
            </div>
          </div>
        </Delayed>
      )}

      {overview && (
        <>
          {/* Operational Attention Strip — placed immediately under AdminPageHeader */}
          {totalAttention > 0 ? (
            <section
              aria-label="Operational attention"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-needs/30 bg-needs-soft/70 px-4 py-2.5"
            >
              <div className="flex items-center gap-2 select-none">
                <BellRing className="h-3.5 w-3.5 shrink-0 text-needs" aria-hidden="true" />
                <span className="text-xs font-semibold text-needs">
                  <span className="font-mono tabular-nums">{totalAttention}</span>{" "}
                  {totalAttention === 1 ? "item requires" : "items require"} operator review
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 select-none">
                <Link
                  to={"/admin/security/approvals"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                    overview.attention.pendingApprovals > 0
                      ? "border-needs/35 bg-panel text-ink-1 hover:border-needs/60"
                      : "border-border bg-panel/80 text-ink-2 hover:border-border-strong hover:text-ink-1",
                  )}
                >
                  <ShieldAlert className="h-3.5 w-3.5 text-needs" aria-hidden="true" />
                  <span>Pending approvals</span>
                  <Badge
                    variant={overview.attention.pendingApprovals > 0 ? "needs" : "default"}
                    className="font-mono tabular-nums"
                  >
                    {overview.attention.pendingApprovals}
                  </Badge>
                </Link>

                {capabilities.billing && (
                  <Link
                    to={"/admin/billing/alerts"}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                      overview.attention.failedPaymentAlerts > 0
                        ? "border-down/35 bg-panel text-ink-1 hover:border-down/60"
                        : "border-border bg-panel/80 text-ink-2 hover:border-border-strong hover:text-ink-1",
                    )}
                  >
                    <TriangleAlert className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    <span>Payment alerts</span>
                    <Badge
                      variant={overview.attention.failedPaymentAlerts > 0 ? "down" : "default"}
                      className="font-mono tabular-nums"
                    >
                      {overview.attention.failedPaymentAlerts}
                    </Badge>
                  </Link>
                )}

                <Link
                  to={"/admin/operations/jobs"}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                    overview.attention.failedMailJobs > 0
                      ? "border-down/35 bg-panel text-ink-1 hover:border-down/60"
                      : "border-border bg-panel/80 text-ink-2 hover:border-border-strong hover:text-ink-1",
                  )}
                >
                  <Activity className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span>Mail jobs</span>
                  <Badge
                    variant={overview.attention.failedMailJobs > 0 ? "down" : "default"}
                    className="font-mono tabular-nums"
                  >
                    {overview.attention.failedMailJobs}
                  </Badge>
                </Link>

                {capabilities.newsletter && (
                  <Link
                    to={"/admin/operations/newsletter"}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150",
                      overview.attention.failedNewsletterSyncs > 0
                        ? "border-warn/35 bg-panel text-ink-1 hover:border-warn/60"
                        : "border-border bg-panel/80 text-ink-2 hover:border-border-strong hover:text-ink-1",
                    )}
                  >
                    <Mail className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                    <span>Newsletter sync</span>
                    <Badge
                      variant={overview.attention.failedNewsletterSyncs > 0 ? "warn" : "default"}
                      className="font-mono tabular-nums"
                    >
                      {overview.attention.failedNewsletterSyncs}
                    </Badge>
                  </Link>
                )}
              </div>
            </section>
          ) : (
            <section
              aria-label="Operational attention"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-panel-2/40 px-3.5 py-2 text-xs text-ink-3"
            >
              <div className="flex items-center gap-2 select-none">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-auto" aria-hidden="true" />
                <span className="font-medium text-ink-2">All operational queues healthy</span>
              </div>

              <div className="flex flex-wrap items-center gap-1 select-none">
                <Link
                  to={"/admin/security/approvals"}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs text-ink-3 transition-colors duration-150 hover:bg-panel hover:text-ink-1"
                >
                  <span>Pending approvals</span>
                  <span className="font-mono tabular-nums">
                    {overview.attention.pendingApprovals}
                  </span>
                </Link>

                {capabilities.billing && (
                  <Link
                    to={"/admin/billing/alerts"}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs text-ink-3 transition-colors duration-150 hover:bg-panel hover:text-ink-1"
                  >
                    <span>Payment alerts</span>
                    <span className="font-mono tabular-nums">
                      {overview.attention.failedPaymentAlerts}
                    </span>
                  </Link>
                )}

                <Link
                  to={"/admin/operations/jobs"}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs text-ink-3 transition-colors duration-150 hover:bg-panel hover:text-ink-1"
                >
                  <span>Mail jobs</span>
                  <span className="font-mono tabular-nums">
                    {overview.attention.failedMailJobs}
                  </span>
                </Link>

                {capabilities.newsletter && (
                  <Link
                    to={"/admin/operations/newsletter"}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs text-ink-3 transition-colors duration-150 hover:bg-panel hover:text-ink-1"
                  >
                    <span>Newsletter sync</span>
                    <span className="font-mono tabular-nums">
                      {overview.attention.failedNewsletterSyncs}
                    </span>
                  </Link>
                )}
              </div>
            </section>
          )}

          {/* Compact 4 KPI Cards */}
          <section aria-label="Key metrics" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            {/* KPI 1: Users */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="space-y-1 p-4 pb-2">
                <div className="flex items-center justify-between gap-2 select-none">
                  <Link
                    to={"/admin/users"}
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink-3 transition-colors duration-150 hover:text-ink-1"
                  >
                    <span>Users</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                  <Users className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </div>
                <p className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text">
                  {overview.users.total.toLocaleString()}
                </p>
              </CardHeader>
              <CardContent className="space-y-1.5 p-4 pt-0 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-3 select-none">New ({days}d)</span>
                  <span className="font-mono font-medium text-up tabular-nums select-text">
                    +{overview.users.newInWindow.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-3 select-none">Verified / Banned</span>
                  <span className="font-mono text-ink-2 tabular-nums select-text">
                    {overview.users.verified.toLocaleString()} /{" "}
                    <span className={overview.users.banned > 0 ? "text-down" : "text-ink-2"}>
                      {overview.users.banned.toLocaleString()}
                    </span>
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* KPI 2: Contracted List MRR & Cash Receipts */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="space-y-1 p-4 pb-2">
                <div className="flex items-center justify-between gap-2 select-none">
                  <span className="inline-flex items-center gap-1">
                    <span className="text-xs font-medium text-ink-3">Contracted List MRR</span>
                    <span
                      title="List MRR reflects catalog subscriptions; cash receipts are settled net of refunds."
                      aria-label="List MRR reflects catalog subscriptions; cash receipts are settled net of refunds."
                      className="inline-flex cursor-help text-ink-3 transition-colors duration-150 hover:text-ink-1"
                    >
                      <Info className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </span>
                  <CreditCard className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </div>
                {capabilities.billing ? (
                  primarySubscription ? (
                    <div className="space-y-0.5">
                      {subscriptions.map((sub) => (
                        <p
                          key={sub.currency}
                          className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text"
                        >
                          {formatMoney(sub.contractedListMrrCents, sub.currency)}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text">
                      $0.00
                    </p>
                  )
                ) : (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-ink-3 tabular-nums">
                    —
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 p-4 pt-0 text-xs">
                {capabilities.billing ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Active subscriptions</span>
                      <span className="font-mono text-ink-2 tabular-nums select-text">
                        {totalActiveSubscriptions.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Cash receipts ({days}d)</span>
                      <span className="font-mono font-medium text-ink-1 tabular-nums select-text">
                        {overview.revenue && overview.revenue.byCurrency.length > 0
                          ? overview.revenue.byCurrency
                              .map((row) => formatMoney(row.netCents, row.currency))
                              .join(" · ")
                          : "$0.00"}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-ink-3 select-none">Billing disabled</p>
                )}
              </CardContent>
            </Card>

            {/* KPI 3: Credits & Liability */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="space-y-1 p-4 pb-2">
                <div className="flex items-center justify-between gap-2 select-none">
                  <span className="text-xs font-medium text-ink-3">Credits &amp; liability</span>
                  <Coins className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </div>
                {capabilities.credits && overview.credits ? (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text">
                    {overview.credits.liability.activeSpendable.toLocaleString()}
                    <span className="ml-1 font-sans text-xs font-medium text-ink-3 select-none">
                      cr
                    </span>
                  </p>
                ) : (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-ink-3 tabular-nums">
                    —
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 p-4 pt-0 text-xs">
                {capabilities.credits && overview.credits ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Granted / Net ({days}d)</span>
                      <span className="font-mono tabular-nums select-text">
                        <span className="font-medium text-up">
                          +{overview.credits.flow.granted.toLocaleString()}
                        </span>{" "}
                        /{" "}
                        <span className="text-ink-1">
                          -{overview.credits.flow.totalNetConsumed.toLocaleString()}
                        </span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Expiring ≤7d / Debt</span>
                      <span className="font-mono text-ink-2 tabular-nums select-text">
                        <span className="text-warn">
                          {overview.credits.liability.expiringNext7d.toLocaleString()}
                        </span>{" "}
                        /{" "}
                        <span
                          className={
                            overview.credits.liability.totalDebt > 0 ? "text-down" : "text-ink-2"
                          }
                        >
                          {overview.credits.liability.totalDebt.toLocaleString()}
                        </span>
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-ink-3 select-none">Credits disabled</p>
                )}
              </CardContent>
            </Card>

            {/* KPI 4: AI & Operations Health */}
            <Card className="flex flex-col justify-between">
              <CardHeader className="space-y-1 p-4 pb-2">
                <div className="flex items-center justify-between gap-2 select-none">
                  <span className="text-xs font-medium text-ink-3">AI &amp; operations health</span>
                  <Sparkles className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                </div>
                {capabilities.ai && overview.ai ? (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text">
                    {overview.ai.successRate !== null
                      ? `${(overview.ai.successRate * 100).toFixed(1)}%`
                      : "—"}
                  </p>
                ) : (
                  <p className="font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums select-text">
                    {totalAttention === 0 ? "100%" : String(totalAttention)}
                  </p>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 p-4 pt-0 text-xs">
                {capabilities.ai && overview.ai ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Succeeded / Total ({days}d)</span>
                      <span className="font-mono text-ink-1 tabular-nums select-text">
                        {overview.ai.succeeded.toLocaleString()} /{" "}
                        {overview.ai.totalTasks.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Failed / In-flight</span>
                      <span className="font-mono text-ink-2 tabular-nums select-text">
                        <span className={overview.ai.failed > 0 ? "text-down" : "text-ink-2"}>
                          {overview.ai.failed.toLocaleString()}
                        </span>{" "}
                        / {overview.ai.inFlight.toLocaleString()}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Background queues</span>
                      <span className="font-mono text-ink-2 tabular-nums select-text">
                        {totalAttention === 0 ? "Healthy" : `${totalAttention} review`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-ink-3 select-none">Failed mail jobs</span>
                      <span
                        className={cn(
                          "font-mono tabular-nums select-text",
                          overview.attention.failedMailJobs > 0 ? "text-down" : "text-up",
                        )}
                      >
                        {overview.attention.failedMailJobs.toLocaleString()}
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </section>

          {/* 2-Column Zero-Dependency SVG Chart Row */}
          <section aria-label="Telemetry charts" className="grid gap-4 lg:grid-cols-2">
            {/* Left Chart: Daily Signups / Cash Receipts Sparkline */}
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
                <div>
                  <CardTitle>
                    {activeSparklineMode === "receipts"
                      ? `Daily net cash (${primaryCurrency.toUpperCase()})`
                      : "Daily account signups"}
                  </CardTitle>
                  <CardDescription>
                    {activeSparklineMode === "receipts"
                      ? `Settled receipts minus refunds over the last ${days} days.`
                      : `New accounts registered per day over the last ${days} days.`}
                  </CardDescription>
                </div>
                {capabilities.billing && revenuePoints.length > 0 && (
                  <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-panel-2 p-0.5 select-none">
                    <button
                      type="button"
                      aria-pressed={activeSparklineMode === "signups"}
                      onClick={() => setGrowthSeries("signups")}
                      className={cn(
                        "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150",
                        activeSparklineMode === "signups"
                          ? "bg-panel text-ink-1 shadow-xs"
                          : "text-ink-3 hover:text-ink-1",
                      )}
                    >
                      Signups
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeSparklineMode === "receipts"}
                      onClick={() => setGrowthSeries("receipts")}
                      className={cn(
                        "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors duration-150",
                        activeSparklineMode === "receipts"
                          ? "bg-panel text-ink-1 shadow-xs"
                          : "text-ink-3 hover:text-ink-1",
                      )}
                    >
                      Receipts
                    </button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {activeSparklineMode === "receipts" ? (
                  <AreaSparkline
                    data={revenuePoints}
                    valueFormatter={(v) => formatMoney(v, primaryCurrency)}
                    ariaLabel={`Daily net cash receipts in ${primaryCurrency.toUpperCase()} over ${days} days`}
                  />
                ) : (
                  <AreaSparkline
                    data={signupPoints}
                    valueFormatter={(v) => `${v.toLocaleString()} ${v === 1 ? "user" : "users"}`}
                    ariaLabel={`Daily account signups over ${days} days`}
                  />
                )}
              </CardContent>
            </Card>

            {/* Right Chart: Daily Credit Flow + Liability Bar */}
            <Card>
              <CardHeader>
                <CardTitle>
                  {capabilities.credits && overview.credits
                    ? "Credit flow & liability"
                    : "Account verification breakdown"}
                </CardTitle>
                <CardDescription>
                  {capabilities.credits && overview.credits
                    ? `Granted, net consumed, and expired credits (${days}d) plus current balance mix.`
                    : "Distribution of verified, unverified, and banned user accounts."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {capabilities.credits && overview.credits ? (
                  <>
                    <GroupedBarChart
                      data={creditFlowGroups}
                      valueFormatter={(v) => `${v.toLocaleString()} cr`}
                      ariaLabel={`Credit grants, consumption, and expirations over ${days} days`}
                    />
                    <div className="border-t border-border pt-3.5">
                      <p className="mb-2 text-xs font-medium text-ink-3 select-none">
                        Credit liability composition
                      </p>
                      <HorizontalSegmentedBar
                        ariaLabel="Credit liability composition"
                        segments={[
                          {
                            label: "Active (>7d)",
                            value: Math.max(
                              0,
                              overview.credits.liability.activeSpendable -
                                overview.credits.liability.expiringNext7d,
                            ),
                            tone: "up",
                          },
                          {
                            label: "Expiring ≤7d",
                            value: overview.credits.liability.expiringNext7d,
                            tone: "warn",
                          },
                          {
                            label: "Credit debt",
                            value: overview.credits.liability.totalDebt,
                            tone: "down",
                          },
                        ]}
                      />
                    </div>
                  </>
                ) : (
                  <HorizontalSegmentedBar
                    ariaLabel="Account verification and status breakdown"
                    segments={[
                      { label: "Verified", value: overview.users.verified, tone: "up" },
                      {
                        label: "Unverified",
                        value: Math.max(0, overview.users.total - overview.users.verified),
                        tone: "brass",
                      },
                      { label: "Banned", value: overview.users.banned, tone: "down" },
                    ]}
                  />
                )}
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
