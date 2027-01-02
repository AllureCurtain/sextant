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
    <div className="max-w-4xl space-y-5">
      <CreditLotsCard compact />

      {redemptions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent redemptions</CardTitle>
            <CardDescription>Credits applied from promotional or voucher codes.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="-mx-5 overflow-x-auto">
              <table aria-label="Recent redemptions" className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/50 text-left">
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Code
                    </th>
                    <th className="h-9 px-3.5 text-right text-[11px] font-medium text-ink-3 select-none">
                      Credits
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Expiry
                    </th>
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Redeemed
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {redemptions.map((receipt) => (
                    <tr
                      key={receipt.id}
                      className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5 font-medium text-ink-1">{receipt.codeName}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs font-semibold text-up tabular-nums">
                        +{receipt.credits.toLocaleString("en-US")}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <Badge variant={receipt.lotExpiresAt ? "brass" : "up"}>
                          {receipt.lotExpiresAt
                            ? `Expires ${formatShortDate(receipt.lotExpiresAt)}`
                            : "Perpetual"}
                        </Badge>
                      </td>
                      <td className="px-5 py-2.5 text-xs text-ink-3 tabular-nums">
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

      <Card>
        <CardHeader>
          <CardTitle>Usage history</CardTitle>
          <CardDescription>Last 50 credit-consuming actions.</CardDescription>
        </CardHeader>
        <CardContent>
          {usageLoading && <p className="text-sm text-ink-3">Loading usage…</p>}
          {!usageLoading && events.length === 0 && (
            <p className="text-sm text-ink-3">No usage recorded yet.</p>
          )}
          {events.length > 0 && (
            <div className="-mx-5 overflow-x-auto">
              <table aria-label="Usage history" className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/50 text-left">
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Action
                    </th>
                    <th className="h-9 px-3.5 text-right text-[11px] font-medium text-ink-3 select-none">
                      Credits
                    </th>
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Date
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {events.map((e) => (
                    <tr
                      key={e.id}
                      className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5 font-mono text-xs font-medium text-ink-1">
                        {e.action}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-xs text-ink-2 tabular-nums">
                        {e.creditsUsed}
                      </td>
                      <td className="px-5 py-2.5 text-xs text-ink-3 tabular-nums">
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
