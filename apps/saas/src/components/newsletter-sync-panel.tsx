import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { newsletterSyncRowSchema } from "#/server/api";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

export function NewsletterSyncPanel() {
  const ownerId = useAccountId();
  const [error, setError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const query = useQuery({
    queryKey: privateQueryKey("newsletter-sync", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/admin/newsletter", { signal });
      if (!response.ok) throw new Error("Could not load newsletter outbox failures");
      return z.object({ entries: newsletterSyncRowSchema.array() }).parse(await response.json());
    },
  });

  async function retry(id: string) {
    if (!confirmed || busyId) return;
    setBusyId(id);
    setError("");
    setStatusMessage("");
    try {
      const response = await fetch(`/api/admin/newsletter/${encodeURIComponent(id)}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "RETRY" }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        throw new Error(
          payload.error ??
            "Sync retry unavailable. Verify the configured newsletter provider and refresh.",
        );
      }
      setConfirmed(false);
      setStatusMessage("Subscriber queued for provider synchronization.");
      await query.refetch();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Newsletter sync retry failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Card className="glass-surface mt-6">
      <CardHeader>
        <CardTitle>Newsletter synchronization</CardTitle>
        <CardDescription>
          Failed audience subscribe or unsubscribe deliveries. Verify your provider credentials and
          audience target before re-queueing.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {(error || query.error) && (
          <p role="alert" className="text-sm text-down">
            {error || query.error?.message}
          </p>
        )}
        {statusMessage && (
          <p role="status" className="text-sm text-up">
            {statusMessage}
          </p>
        )}
        <Button
          variant="outline"
          onClick={() => {
            setStatusMessage("");
            void query.refetch();
          }}
        >
          Refresh outbox
        </Button>
        {query.isPending && <p className="text-sm text-ink-3">Loading newsletter outbox…</p>}
        {query.data?.entries.length === 0 && (
          <p className="text-sm text-ink-3">No failed newsletter synchronization entries.</p>
        )}
        {Boolean(query.data?.entries.length) && (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-1">
            <input
              type="checkbox"
              className="mt-1 accent-coral-500"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            I verified the provider audience configuration and want to retry synchronization.
          </label>
        )}
        {query.data?.entries.map((row) => (
          <div key={row.id} className="rounded-2xl border border-border bg-panel-2/45 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink-1">{row.email}</p>
              <span className="rounded-full bg-panel px-2.5 py-0.5 text-xs font-medium text-ink-2 ring-1 ring-border">
                {row.subscribed ? "Subscribe" : "Unsubscribe"} · {row.provider}
              </span>
            </div>
            <p className="mt-1 font-mono text-xs break-all text-ink-3 tabular-nums">
              {row.id} · {row.status} · {row.attempts} attempts
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={!confirmed || Boolean(busyId)}
              onClick={() => void retry(row.id)}
            >
              {busyId === row.id ? "Queueing…" : "Retry sync"}
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
