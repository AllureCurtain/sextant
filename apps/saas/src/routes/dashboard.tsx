import { capabilities } from "@sextant/site-config";
import { commerce } from "#/config/commerce";
import { createFileRoute, useNavigate, useLocation, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Sparkles, CreditCard, KeyRound, FileUp, Settings, ArrowRight } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import {
  useAppConfig,
  useCreditLots,
  useEntitlement,
  useUsageEvents,
  useSessionQuery,
} from "#/lib/api";
import { useT } from "#/lib/i18n";
import { BillingHistory } from "#/components/billing-history";
import { CreditLotsCard } from "#/components/credit-lots-card";
import { RedeemCodeCard } from "#/components/redeem-code-card";
import { AppShell } from "#/components/app-shell";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";

export const Route = createFileRoute("/dashboard")({
  validateSearch: (search: Record<string, unknown>): { order?: string; cancelled?: boolean } => ({
    order: typeof search.order === "string" ? search.order : undefined,
    cancelled: search.cancelled === "1" || search.cancelled === true,
  }),
  component: Dashboard,
});

function KpiTile({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-panel p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-ink-3 select-none">{label}</p>
        {accent && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-coral-500" />}
      </div>
      <p
        data-testid={label === "Credits" ? "credit-balance" : undefined}
        className="mt-2 font-mono text-2xl font-semibold tracking-tight text-ink-1 tabular-nums"
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-3 tabular-nums select-none">{hint}</p>}
    </div>
  );
}

function UsageSparkline({
  events,
  loading,
}: {
  events: { creditsUsed: number; createdAt: number }[];
  loading: boolean;
}) {
  const recent = events.slice(-14);
  const max = Math.max(1, ...recent.map((e) => e.creditsUsed));
  return (
    <div className="rounded-xl border border-border bg-panel p-4">
      <p className="text-xs font-medium text-ink-3 select-none">Usage</p>
      {loading ? (
        <p className="mt-2 text-xs text-ink-3 select-none">Loading…</p>
      ) : recent.length === 0 ? (
        <p className="mt-2 text-xs text-ink-3 select-none">No usage yet</p>
      ) : (
        <>
          <div className="mt-2 flex h-8 items-end gap-1" aria-hidden="true">
            {recent.map((e, i) => (
              <span
                key={i}
                className="flex-1 rounded-xs bg-coral-500/85"
                style={{ height: `${Math.max(14, (e.creditsUsed / max) * 100)}%` }}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-ink-3 tabular-nums select-none">
            Last {recent.length} actions
          </p>
        </>
      )}
    </div>
  );
}

function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(
    new Date(timestamp),
  );
}

function Dashboard() {
  const t = useT();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const hash = useLocation({ select: (location) => location.hash });
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const { data: appConfig } = useAppConfig();
  const { data: entitlement, refetch } = useEntitlement();
  const { data: creditLotsData } = useCreditLots();
  const { data: usageData, isLoading: usageLoading } = useUsageEvents();
  const { data: sessionInfo } = useSessionQuery();
  const isAdmin = sessionInfo?.isAdmin ?? false;
  const [busy, setBusy] = useState<"consume" | "portal" | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isPending && !session) void navigate({ to: "/login" });
  }, [isPending, session, navigate]);

  useEffect(() => {
    if (hash === "billing" && !isPending && session)
      document.getElementById("billing")?.scrollIntoView();
  }, [hash, isPending, session]);

  if (isPending || !session) {
    return <main className="mx-auto max-w-3xl px-4 py-24 text-center text-ink-3">Loading…</main>;
  }

  async function consumeCredit() {
    setBusy("consume");
    setMessage(null);
    try {
      const res = await fetch("/api/credits/consume", { method: "POST" });
      const data = await res.json<{ ok?: boolean; credits?: number; error?: string }>();
      if (!res.ok) {
        setMessage(
          data.error === "insufficient credits"
            ? "No credits left. Upgrade to get more."
            : (data.error ?? "Failed"),
        );
      } else {
        setMessage(`Action used. ${data.credits} credit${data.credits === 1 ? "" : "s"} left.`);
        void refetch();
        void queryClient.invalidateQueries({ queryKey: ["entitlement"] });
        void queryClient.invalidateQueries({ queryKey: ["usage-events"] });
        void queryClient.invalidateQueries({ queryKey: ["credit-ledger"] });
        void queryClient.invalidateQueries({ queryKey: ["credit-lots"] });
      }
    } finally {
      setBusy(null);
    }
  }

  async function openBillingPortal() {
    setBusy("portal");
    setMessage(null);
    try {
      const res = await fetch("/api/billing-portal", { method: "POST" });
      const data = await res.json<{ url?: string; error?: string }>();
      if (!res.ok || !data.url) {
        setMessage(data.error ?? "No billing account yet");
        setBusy(null);
        return;
      }
      window.location.href = data.url;
    } catch {
      setMessage("Could not open billing portal");
      setBusy(null);
    }
  }

  const plan = entitlement?.plan ?? "free";
  const credits = entitlement?.credits ?? 0;
  const earliestExpiringLot = (creditLotsData?.lots ?? [])
    .filter((lot) => lot.remainingAmount > 0 && lot.expiresAt !== null)
    .sort(
      (a, b) =>
        (a.expiresAt ?? Number.POSITIVE_INFINITY) - (b.expiresAt ?? Number.POSITIVE_INFINITY),
    )[0];
  const creditsHint = entitlement?.creditDebt
    ? `${entitlement.creditDebt} credits of refund debt`
    : earliestExpiringLot?.expiresAt !== null && earliestExpiringLot?.expiresAt !== undefined
      ? `${earliestExpiringLot.remainingAmount.toLocaleString("en-US")} expiring ${formatShortDate(earliestExpiringLot.expiresAt)}`
      : "Available credits";
  const events = (usageData?.events ?? []).slice(0, 8);
  const totalUsed = events.reduce((s, e) => s + e.creditsUsed, 0);
  const hasBillingPortal =
    appConfig?.paymentProvider !== "alipay" && appConfig?.paymentProvider !== "wechat";
  const portalDescription =
    appConfig?.paymentProvider === "creem"
      ? t("dashboard.portalCreem")
      : appConfig?.paymentProvider === "stripe"
        ? t("dashboard.portalStripe")
        : t("dashboard.portalGeneric");

  return (
    <AppShell active="dashboard" title="Dashboard" email={session.user.email} isAdmin={isAdmin}>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {capabilities.credits && (
          <KpiTile label="Credits" value={String(credits)} accent hint={creditsHint} />
        )}
        <KpiTile
          label="Plan"
          value={commerce.plans[plan ?? "free"]?.name ?? commerce.plans.free.name}
          hint={
            plan && plan !== "free"
              ? `Active · ${entitlement?.status ?? "active"}`
              : capabilities.billing
                ? "Upgrade for more"
                : "Your current plan"
          }
        />
        <KpiTile
          label="Account"
          value={session.user.emailVerified ? "Verified" : "Pending"}
          hint="Email verification"
        />
        {capabilities.credits && (
          <UsageSparkline events={usageData?.events ?? []} loading={usageLoading} />
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {capabilities.credits && (
          <Card>
            <CardHeader>
              <CardTitle>Paywalled action</CardTitle>
              <CardDescription>Consumes 1 credit per run</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                variant="primary"
                onClick={() => {
                  void consumeCredit();
                }}
                disabled={busy === "consume"}
              >
                <Sparkles className="h-4 w-4 text-coral-500" aria-hidden="true" />
                {busy === "consume" ? "Working…" : "Run action"}
              </Button>
              {message && <p className="text-sm text-ink-2 tabular-nums">{message}</p>}
            </CardContent>
          </Card>
        )}

        {capabilities.billing && hasBillingPortal && (
          <Card id="billing" className="scroll-mt-20">
            <CardHeader>
              <CardTitle>{t("dashboard.billingTitle")}</CardTitle>
              <CardDescription>{portalDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                onClick={() => {
                  void openBillingPortal();
                }}
                disabled={busy === "portal"}
              >
                <CreditCard className="h-4 w-4" aria-hidden="true" />
                {busy === "portal" ? t("dashboard.openingPortal") : t("dashboard.manageBilling")}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      {capabilities.credits && (
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <CreditLotsCard />
          <RedeemCodeCard />
        </div>
      )}

      {(capabilities.billing || capabilities.credits) && (
        <BillingHistory currentOrder={search.order} cancelled={search.cancelled} />
      )}

      {/* ── Quick actions ───────────────────────────────────────── */}
      {(capabilities.apiKeys || capabilities.files || capabilities.credits) && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>{t("dashboard.quickActions")}</CardTitle>
            <CardDescription>{t("dashboard.quickActionsHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-3">
              {capabilities.apiKeys && (
                <Link
                  to="/settings"
                  search={{ tab: "api-keys" }}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-panel-2/45 px-3.5 py-3 transition-[border-color,background-color] duration-150 select-none hover:border-border-strong hover:bg-panel-2/75"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-panel text-ink-1">
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-1">API keys</p>
                    <p className="text-xs text-ink-3">Create or revoke</p>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="ml-auto h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </Link>
              )}
              {capabilities.files && (
                <Link
                  to="/settings"
                  search={{ tab: "files" }}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-panel-2/45 px-3.5 py-3 transition-[border-color,background-color] duration-150 select-none hover:border-border-strong hover:bg-panel-2/75"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-coral-100 text-coral-600 dark:text-coral-500">
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-1">Files</p>
                    <p className="text-xs text-ink-3">Upload &amp; manage</p>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="ml-auto h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </Link>
              )}
              {capabilities.credits && (
                <Link
                  to="/settings"
                  search={{ tab: "usage" }}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-panel-2/45 px-3.5 py-3 transition-[border-color,background-color] duration-150 select-none hover:border-border-strong hover:bg-panel-2/75"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-panel text-ink-2">
                    <Settings className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-1">Usage</p>
                    <p className="text-xs text-ink-3">Usage history</p>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="ml-auto h-3.5 w-3.5 shrink-0 text-ink-3 transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Recent activity ─────────────────────────────────────── */}
      {capabilities.credits && (
        <Card className="mt-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Recent activity</CardTitle>
                <CardDescription>Latest credit-consuming actions</CardDescription>
              </div>
              {events.length > 0 && (
                <Link
                  to="/settings"
                  search={{ tab: "usage" }}
                  className="text-xs font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors duration-150 select-none hover:text-ink-1"
                >
                  View all →
                </Link>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {usageLoading && <p className="text-sm text-ink-3">Loading…</p>}
            {!usageLoading && events.length === 0 && (
              <div className="flex flex-col items-center py-6 text-center">
                <p className="text-sm text-ink-3">No activity yet.</p>
                <p className="mt-1 text-xs text-ink-3">
                  Run the paywalled action to see your first event here.
                </p>
              </div>
            )}
            {events.length > 0 && (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[460px] text-sm">
                  <thead>
                    <tr className="border-y border-border bg-panel-2/50 text-left text-[11px] font-medium text-ink-3 select-none">
                      <th className="h-9 px-5 font-medium">Action</th>
                      <th className="h-9 px-4 text-right font-medium tabular-nums">Credits</th>
                      <th className="h-9 px-5 font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {events.map((e) => (
                      <tr
                        key={e.id}
                        className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-5 py-2.5 font-mono text-xs font-medium text-ink-1 select-text">
                          {e.action}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-ink-2 tabular-nums">
                          {e.creditsUsed}
                        </td>
                        <td className="px-5 py-2.5 font-mono text-xs text-ink-3 tabular-nums">
                          {new Date(e.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {totalUsed > 0 && (
              <p className="mt-3 text-xs text-ink-3 tabular-nums select-none">
                {totalUsed} credit{totalUsed === 1 ? "" : "s"} used in the last {events.length}{" "}
                actions
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </AppShell>
  );
}
