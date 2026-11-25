import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { paymentAlertPublicSchema } from "#/server/api";
import { Button } from "./ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "./ui/card";
export function PaymentAlertPanel() {
  const ownerId = useAccountId(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false);
  const query = useQuery({
    queryKey: privateQueryKey("payment-alerts", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/admin/payment-alerts", { signal });
      if (!response.ok) throw new Error("Could not load payment alerts");
      return z.object({ entries: paymentAlertPublicSchema.array() }).parse(await response.json());
    },
  });
  async function retry(id: string) {
    if (!confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/payment-alerts/retry", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, acknowledgeDuplicateRisk: true }),
      });
      if (!response.ok)
        throw new Error("Retry unavailable. Check the original destination and refresh.");
      setConfirmed(false);
      await query.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Retry failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle>Payment alerts</CardTitle>
        <CardDescription>
          Failed team notifications. Confirm the destination before retrying an uncertain delivery.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {(error || query.error) && <p role="alert">{error || query.error?.message}</p>}
        <Button variant="outline" onClick={() => void query.refetch()}>
          Refresh alerts
        </Button>
        {query.isPending && <p>Loading alerts…</p>}
        {query.data?.entries.length === 0 && (
          <p className="text-sm text-ink-3">No failed payment alerts.</p>
        )}
        {Boolean(query.data?.entries.length) && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I checked the channel. Retrying may send a duplicate message.
          </label>
        )}
        {query.data?.entries.map((row) => (
          <div key={row.id} className="rounded-lg border border-border p-3 text-sm">
            <p className="font-medium">
              {row.productName} · {row.provider}
            </p>
            <p className="break-all text-ink-3">
              {row.id} · {row.error ?? "failed"} · {row.attempts} attempts
            </p>
            <Button
              variant="outline"
              className="mt-2"
              disabled={!confirmed || busy}
              onClick={() => void retry(row.id)}
            >
              Retry alert
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
