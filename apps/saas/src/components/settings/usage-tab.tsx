import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { useUsageEvents } from "#/lib/api";

export function UsageTab() {
  const { data: usageData, isLoading: usageLoading } = useUsageEvents();
  const events = usageData?.events ?? [];

  return (
    <Card className="glass-surface mt-6">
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
  );
}
