import { useState } from "react";
import { HardDrive } from "lucide-react";
import { fileCleanupResponseSchema } from "#/server/api";
import { Button } from "./ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";

interface SweepSummary {
  removed: number;
  failed: number;
  batches: number;
  cursor: string | null;
}

export function StorageMaintenancePanel() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SweepSummary | null>(null);

  async function runSweep(cursor?: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/storage/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cursor ? { cursor } : {}),
      });
      const payload = (await response.json().catch(() => null)) as unknown;
      if (!response.ok) {
        const message =
          payload &&
          typeof payload === "object" &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Storage maintenance could not complete.";
        throw new Error(message);
      }
      const parsed = fileCleanupResponseSchema.parse(payload);
      setSummary((prev) => ({
        removed: (cursor && prev ? prev.removed : 0) + parsed.removed,
        failed: (cursor && prev ? prev.failed : 0) + parsed.failed,
        batches: (cursor && prev ? prev.batches : 0) + 1,
        cursor: parsed.cursor,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Storage cleanup failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="glass-surface mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-coral-500" />
          Storage maintenance
        </CardTitle>
        <CardDescription>
          Sweep stale unfinished uploads and orphaned private bucket objects on demand between
          scheduled cron runs.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p role="alert" className="text-sm text-down">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" disabled={busy} onClick={() => void runSweep()}>
            {busy && !summary?.cursor ? "Sweeping…" : "Run storage sweep"}
          </Button>
          {summary?.cursor && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void runSweep(summary.cursor ?? undefined)}
            >
              {busy ? "Continuing…" : "Continue next batch"}
            </Button>
          )}
        </div>
        {summary && (
          <dl
            role="status"
            className="grid gap-3 rounded-2xl border border-border bg-panel-2/45 p-4 text-sm sm:grid-cols-3"
          >
            <div>
              <dt className="label-caps text-ink-3">Objects removed</dt>
              <dd className="mt-1 font-mono text-base font-bold text-ink-1 tabular-nums">
                {summary.removed}
              </dd>
            </div>
            <div>
              <dt className="label-caps text-ink-3">Failed removals</dt>
              <dd
                className={`mt-1 font-mono text-base font-bold tabular-nums ${
                  summary.failed > 0 ? "text-down" : "text-ink-1"
                }`}
              >
                {summary.failed}
              </dd>
            </div>
            <div>
              <dt className="label-caps text-ink-3">Sweep status</dt>
              <dd className="mt-1 font-medium text-ink-1 tabular-nums">
                {summary.cursor
                  ? `More objects remaining (batch ${summary.batches})`
                  : `Complete (${summary.batches} ${summary.batches === 1 ? "batch" : "batches"})`}
              </dd>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}
