import { capabilities } from "@sextant/site-config";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  BellRing,
  Coins,
  CreditCard,
  Mail,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Terminal,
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
import { TriModeCodeWell } from "#/components/ui/code-well";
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
      <div>
        <AdminPageHeader
          kicker="Operator workspace"
          title="Reports"
          accent="scoped access"
          description="Your operator role grants read-only access to the operational reports listed below."
          badges={[
            { label: profile ?? "operator", tone: "brass" },
            { label: `${allowedReports.length} enabled`, tone: "default" },
          ]}
        />

        {allowedReports.length === 0 ? (
          <Card className="glass-surface">
            <CardContent className="py-12 text-center text-sm text-ink-3">
              No operational reports are enabled for your role in the current deployment.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {allowedReports.map((report) => (
              <Card
                key={report}
                className="glass-surface transition-[border-color,box-shadow] duration-200 hover:border-border-strong hover:shadow-md"
              >
                <CardHeader>
                  <CardTitle>{reports[report].title}</CardTitle>
                  <CardDescription className="font-mono text-xs">{report}</CardDescription>
                </CardHeader>
                <CardContent>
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

  return (
    <div className="space-y-6">
      <AdminPageHeader
        kicker="Admin Console"
        title="Operations"
        accent="live telemetry"
        description="Windowed account growth, contracted list MRR vs. cash receipts, credit flow, and outbox health."
        badges={[
          { label: `${days}d window`, tone: "brass" },
          ...(overview
            ? [
                {
                  label: totalAttention > 0 ? `${totalAttention} attention` : "All queues healthy",
                  tone: (totalAttention > 0 ? "warn" : "up") as "warn" | "up",
                },
              ]
            : []),
        ]}
        actions={
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Telemetry window"
              className="inline-flex items-center gap-0.5 rounded-full border border-border bg-panel-2 p-1"
            >
              {WINDOWS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={days === option}
                  onClick={() => setDays(option)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 font-mono text-xs font-semibold tabular-nums transition-colors duration-150",
                    days === option
                      ? "bg-ink-1 text-page shadow-xs"
                      : "text-ink-2 hover:text-ink-1",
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
                className={cn("h-4 w-4", isFetching && "motion-safe:animate-spin")}
                aria-hidden="true"
              />
            </Button>
          </div>
        }
      />

      {error && (
        <Card role="alert" className="border-down/35 bg-down/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
            <p className="text-sm text-down">{error.message}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>
              Retry overview
            </Button>
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <Card key={idx} className="glass-surface">
                <CardHeader className="pb-3">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="mt-2 h-8 w-28" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-2/3" />
                </CardContent>
              </Card>
            ))}
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="glass-surface">
              <CardContent className="pt-6">
                <Skeleton className="h-44 w-full" />
              </CardContent>
            </Card>
            <Card className="glass-surface">
              <CardContent className="pt-6">
                <Skeleton className="h-44 w-full" />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {overview && (
        <>
          {/* 4 KPI Cards */}
          <section aria-label="Key metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* KPI 1: Users */}
            <Card className="glass-surface flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-caps text-ink-3">Users</span>
                  <Users className="h-4 w-4 text-coral-500" aria-hidden="true" />
                </div>
                <p className="display-type mt-1 font-mono text-3xl font-extrabold text-ink-1 tabular-nums">
                  {overview.users.total.toLocaleString()}
                </p>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between font-mono tabular-nums">
                  <span className="font-sans text-ink-3">New ({days}d)</span>
                  <span className="font-semibold text-up">
                    +{overview.users.newInWindow.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between font-mono tabular-nums">
                  <span className="font-sans text-ink-3">Verified / Banned</span>
                  <span className="text-ink-2">
                    {overview.users.verified.toLocaleString()} /{" "}
                    <span className={overview.users.banned > 0 ? "text-down" : "text-ink-2"}>
                      {overview.users.banned.toLocaleString()}
                    </span>
                  </span>
                </div>
                <div className="pt-1">
                  <Link
                    to={"/admin/users" as never}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                  >
                    Manage users
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
              </CardContent>
            </Card>

            {/* KPI 2: Revenue & MRR (Contracted List MRR vs Cash Receipts by Currency) */}
            <Card className="glass-surface flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-caps text-ink-3">Revenue &amp; MRR</span>
                  <CreditCard className="h-4 w-4 text-coral-500" aria-hidden="true" />
                </div>
                {capabilities.billing ? (
                  <div className="mt-1 space-y-1">
                    <p className="text-[11px] font-medium text-ink-3">Contracted List MRR</p>
                    {overview.subscriptions && overview.subscriptions.length > 0 ? (
                      <div className="space-y-0.5">
                        {overview.subscriptions.map((sub) => (
                          <div
                            key={sub.currency}
                            className="flex items-baseline justify-between gap-2"
                          >
                            <span className="display-type font-mono text-2xl font-extrabold text-ink-1 tabular-nums">
                              {formatMoney(sub.contractedListMrrCents, sub.currency)}
                            </span>
                            <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                              {sub.activeCount} active
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="display-type font-mono text-2xl font-extrabold text-ink-1 tabular-nums">
                        $0.00
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-ink-3">Billing disabled</p>
                )}
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {capabilities.billing && (
                  <>
                    <div className="border-t border-border pt-2.5">
                      <p className="font-medium text-ink-3">Cash Receipts ({days}d net)</p>
                      {overview.revenue && overview.revenue.byCurrency.length > 0 ? (
                        <div className="mt-1 space-y-1 font-mono tabular-nums">
                          {overview.revenue.byCurrency.map((row) => (
                            <div
                              key={row.currency}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="font-semibold text-ink-1">
                                {formatMoney(row.netCents, row.currency)}
                              </span>
                              <span className="text-[11px] text-ink-3">
                                {row.payments.toLocaleString()} settled
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 font-mono text-ink-3 tabular-nums">No settled cash</p>
                      )}
                    </div>
                    <p className="text-[11px] leading-snug text-ink-3">
                      List MRR reflects catalog subscriptions; cash receipts are settled net of
                      refunds.
                    </p>
                  </>
                )}
              </CardContent>
            </Card>

            {/* KPI 3: Credits & Liability */}
            <Card className="glass-surface flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-caps text-ink-3">Credits &amp; Liability</span>
                  <Coins className="h-4 w-4 text-coral-500" aria-hidden="true" />
                </div>
                {capabilities.credits && overview.credits ? (
                  <>
                    <p className="display-type mt-1 font-mono text-3xl font-extrabold text-ink-1 tabular-nums">
                      {overview.credits.liability.activeSpendable.toLocaleString()}
                      <span className="ml-1 text-sm font-semibold text-ink-3">cr</span>
                    </p>
                    <p className="text-[11px] text-ink-3">Active spendable liability</p>
                  </>
                ) : (
                  <p className="mt-2 text-sm text-ink-3">Credits disabled</p>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {capabilities.credits && overview.credits && (
                  <>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-ink-3">Granted ({days}d)</span>
                      <span className="font-semibold text-up">
                        +{overview.credits.flow.granted.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-ink-3">Net consumed</span>
                      <span className="text-ink-1">
                        -{overview.credits.flow.totalNetConsumed.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-ink-3">Expiring ≤7d / Debt</span>
                      <span className="text-ink-2">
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
                )}
              </CardContent>
            </Card>

            {/* KPI 4: AI & Operations Health */}
            <Card className="glass-surface flex flex-col justify-between">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-caps text-ink-3">AI &amp; Operations Health</span>
                  <Sparkles className="h-4 w-4 text-coral-500" aria-hidden="true" />
                </div>
                {capabilities.ai && overview.ai ? (
                  <>
                    <p className="display-type mt-1 font-mono text-3xl font-extrabold text-ink-1 tabular-nums">
                      {overview.ai.successRate !== null
                        ? `${(overview.ai.successRate * 100).toFixed(1)}%`
                        : "—"}
                    </p>
                    <p className="text-[11px] text-ink-3">AI task completion rate ({days}d)</p>
                  </>
                ) : (
                  <>
                    <p className="display-type mt-1 font-mono text-3xl font-extrabold text-ink-1 tabular-nums">
                      {totalAttention === 0 ? "100%" : `${totalAttention}`}
                    </p>
                    <p className="text-[11px] text-ink-3">
                      {totalAttention === 0
                        ? "All background queues healthy"
                        : "Items needing review"}
                    </p>
                  </>
                )}
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {capabilities.ai && overview.ai ? (
                  <>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-ink-3">Succeeded / Total</span>
                      <span className="text-ink-1">
                        {overview.ai.succeeded.toLocaleString()} /{" "}
                        {overview.ai.totalTasks.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums">
                      <span className="font-sans text-ink-3">Failed / In-flight</span>
                      <span className="text-ink-2">
                        <span className={overview.ai.failed > 0 ? "text-down" : "text-ink-2"}>
                          {overview.ai.failed.toLocaleString()}
                        </span>{" "}
                        / {overview.ai.inFlight.toLocaleString()}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between font-mono tabular-nums">
                    <span className="font-sans text-ink-3">Failed mail jobs</span>
                    <span
                      className={overview.attention.failedMailJobs > 0 ? "text-down" : "text-up"}
                    >
                      {overview.attention.failedMailJobs.toLocaleString()}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          {/* Attention Strip */}
          <section
            aria-label="Operational attention"
            className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-[20px] px-4 py-3.5"
          >
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-coral-500" aria-hidden="true" />
              <span className="label-caps text-ink-2">Attention queue</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={"/admin/security/approvals" as never}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-panel px-3 py-1.5 text-xs font-medium text-ink-1 transition-colors hover:border-border-strong hover:bg-panel-2"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-coral-500" aria-hidden="true" />
                <span>Pending approvals</span>
                <Badge
                  variant={overview.attention.pendingApprovals > 0 ? "brass" : "default"}
                  className="font-mono tabular-nums"
                >
                  {overview.attention.pendingApprovals}
                </Badge>
              </Link>

              {capabilities.billing && (
                <Link
                  to={"/admin/billing/alerts" as never}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-panel px-3 py-1.5 text-xs font-medium text-ink-1 transition-colors hover:border-border-strong hover:bg-panel-2"
                >
                  <TriangleAlert className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span>Payment alerts</span>
                  <Badge
                    variant={overview.attention.failedPaymentAlerts > 0 ? "down" : "up"}
                    className="font-mono tabular-nums"
                  >
                    {overview.attention.failedPaymentAlerts}
                  </Badge>
                </Link>
              )}

              <Link
                to={"/admin/operations/jobs" as never}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-panel px-3 py-1.5 text-xs font-medium text-ink-1 transition-colors hover:border-border-strong hover:bg-panel-2"
              >
                <Activity className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                <span>Mail jobs</span>
                <Badge
                  variant={overview.attention.failedMailJobs > 0 ? "down" : "up"}
                  className="font-mono tabular-nums"
                >
                  {overview.attention.failedMailJobs}
                </Badge>
              </Link>

              {capabilities.newsletter && (
                <Link
                  to={"/admin/operations/newsletter" as never}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-panel px-3 py-1.5 text-xs font-medium text-ink-1 transition-colors hover:border-border-strong hover:bg-panel-2"
                >
                  <Mail className="h-3.5 w-3.5 text-ink-3" aria-hidden="true" />
                  <span>Newsletter sync</span>
                  <Badge
                    variant={overview.attention.failedNewsletterSyncs > 0 ? "warn" : "up"}
                    className="font-mono tabular-nums"
                  >
                    {overview.attention.failedNewsletterSyncs}
                  </Badge>
                </Link>
              )}
            </div>
          </section>

          {/* 2-Column Zero-Dependency SVG Chart Row */}
          <section aria-label="Telemetry charts" className="grid gap-5 lg:grid-cols-2">
            {/* Left Chart: Daily Signups / Cash Receipts Sparkline */}
            <Card className="glass-surface">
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
                  <div className="inline-flex items-center gap-0.5 rounded-full border border-border bg-panel-2 p-0.5">
                    <button
                      type="button"
                      onClick={() => setGrowthSeries("signups")}
                      className={cn(
                        "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                        activeSparklineMode === "signups"
                          ? "bg-panel text-ink-1 shadow-xs"
                          : "text-ink-3 hover:text-ink-1",
                      )}
                    >
                      Signups
                    </button>
                    <button
                      type="button"
                      onClick={() => setGrowthSeries("receipts")}
                      className={cn(
                        "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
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
            <Card className="glass-surface">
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
              <CardContent className="space-y-5">
                {capabilities.credits && overview.credits ? (
                  <>
                    <GroupedBarChart
                      data={creditFlowGroups}
                      valueFormatter={(v) => `${v.toLocaleString()} cr`}
                      ariaLabel={`Credit grants, consumption, and expirations over ${days} days`}
                    />
                    <div className="border-t border-border pt-4">
                      <p className="label-caps mb-2.5 text-ink-3">Credit liability composition</p>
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

          {/* Collapsible Tri-Mode Web/CLI/MCP Parity Code Well */}
          <details className="faq-item glass-surface rounded-[22px] p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink-1">
              <span className="flex items-center gap-2.5">
                <Terminal className="h-4 w-4 text-coral-500" aria-hidden="true" />
                <span>Query this overview via REST, CLI, or MCP</span>
              </span>
              <Badge variant="outline" className="font-mono">
                GET /api/admin/overview?days={days}
              </Badge>
            </summary>
            <div className="mt-4">
              <TriModeCodeWell
                title="Overview telemetry"
                rest={restSnippet}
                cli={cliSnippet}
                mcp={mcpSnippet}
              />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
