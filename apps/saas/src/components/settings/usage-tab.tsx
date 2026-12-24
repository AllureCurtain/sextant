import { CreditLotsCard } from "#/components/credit-lots-card";
import { Badge } from "#/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { useCreditRedemptions, useUsageEvents } from "#/lib/api";

function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function UsageTab() {
  const { data: usageData, isLoading: usageLoading } = useUsageEvents();
  const { data: redemptionsData } = useCreditRedemptions();
  const events = usageData?.events ?? [];
  const redemptions = redemptionsData?.redemptions ?? [];

  return (
    <div className="mt-6 space-y-6">
      <CreditLotsCard compact />

      {redemptions.length > 0 && (
        <Card className="glass-surface">
          <CardHeader>
            <CardTitle>Recent redemptions</CardTitle>
            <CardDescription>Credits applied from promotional or voucher codes</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="-mx-6 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/65 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase">
                    <th className="px-6 py-2.5">Code</th>
                    <th className="px-4 py-2.5 text-right">Credits</th>
                    <th className="px-4 py-2.5">Expiry</th>
                    <th className="px-6 py-2.5">Redeemed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {redemptions.map((receipt) => (
                    <tr key={receipt.id} className="transition-colors hover:bg-panel-2/50">
                      <td className="px-6 py-3 font-medium text-ink-1">{receipt.codeName}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-up tabular-nums">
                        +{receipt.credits.toLocaleString("en-US")}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={receipt.lotExpiresAt ? "brass" : "up"}>
                          {receipt.lotExpiresAt
                            ? `Expires ${formatShortDate(receipt.lotExpiresAt)}`
                            : "Perpetual"}
                        </Badge>
                      </td>
                      <td className="px-6 py-3 text-xs text-ink-3">
                        {new Date(receipt.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Card className="glass-surface">
        <CardHeader>
          <CardTitle>Usage history</CardTitle>
          <CardDescription>Last 50 credit-consuming actions</CardDescription>
        </CardHeader>
        <CardContent>
          {usageLoading && <p className="text-sm text-ink-3">Loading usage…</p>}
          {!usageLoading && events.length === 0 && (
            <p className="text-sm text-ink-3">No usage recorded yet.</p>
          )}
          {events.length > 0 && (
            <div className="-mx-6 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/65 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase">
                    <th className="px-6 py-2.5">Action</th>
                    <th className="px-4 py-2.5 text-right">Credits</th>
                    <th className="px-6 py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {events.map((e) => (
                    <tr key={e.id} className="transition-colors hover:bg-panel-2/50">
                      <td className="px-6 py-3 font-mono text-xs font-medium text-ink-1">
                        {e.action}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-ink-2 tabular-nums">
                        {e.creditsUsed}
                      </td>
                      <td className="px-6 py-3 text-xs text-ink-3">
                        {new Date(e.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
