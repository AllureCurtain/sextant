import { useMemo, useState } from "react";
import { Loader2, Search, Trash2 } from "lucide-react";
import { GenerationResult } from "#/components/generation-result";
import { pendingTask, PLAYGROUND_TABS } from "#/components/playground/playground-config";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import type { GenerationTask } from "#/server/api";

export interface SavedResultsListProps {
  tasks: GenerationTask[] | undefined;
  isPending: boolean;
  hasError: boolean;
  deletingId: string | null;
  deleteError: string | null;
  onDeleteTask: (id: string) => void;
  onRetryLoad: () => void;
  onPrepareNewAttempt: () => void;
}

const KIND_LABELS: Record<string, string> = Object.fromEntries(
  PLAYGROUND_TABS.map((tab) => [tab.key, tab.label]),
);

export function SavedResultsList({
  tasks,
  isPending,
  hasError,
  deletingId,
  deleteError,
  onDeleteTask,
  onRetryLoad,
  onPrepareNewAttempt,
}: SavedResultsListProps) {
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const presentKinds = useMemo(() => {
    if (!tasks || tasks.length === 0) return [];
    return Array.from(new Set(tasks.map((task) => task.kind)));
  }, [tasks]);

  const effectiveKind =
    kindFilter === "all" || presentKinds.includes(kindFilter as GenerationTask["kind"])
      ? kindFilter
      : "all";

  const filteredTasks = useMemo(() => {
    if (!tasks) return undefined;
    const needle = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (effectiveKind !== "all" && task.kind !== effectiveKind) return false;
      if (!needle) return true;
      const haystack = [
        task.kind,
        KIND_LABELS[task.kind] ?? "",
        task.status,
        task.result ?? "",
        task.error ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [tasks, effectiveKind, query]);

  return (
    <section className="mt-8 space-y-4" aria-label="Saved results" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="display-type text-lg font-bold text-ink-1">Saved results</h2>
        {tasks && tasks.length > 0 && (
          <span className="font-mono text-xs text-ink-3 tabular-nums">
            {filteredTasks?.length ?? 0} of {tasks.length}
          </span>
        )}
      </div>

      {tasks && tasks.length > 1 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter results by type">
            <button
              type="button"
              aria-pressed={effectiveKind === "all"}
              onClick={() => setKindFilter("all")}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                effectiveKind === "all"
                  ? "bg-ink-1 text-page"
                  : "bg-panel-2 text-ink-2 hover:text-ink-1"
              }`}
            >
              All
            </button>
            {presentKinds.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={effectiveKind === kind}
                onClick={() => setKindFilter(kind)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  effectiveKind === kind
                    ? "bg-ink-1 text-page"
                    : "bg-panel-2 text-ink-2 hover:text-ink-1"
                }`}
              >
                {KIND_LABELS[kind] ?? kind}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter saved output…"
              aria-label="Filter saved results"
              className="h-9 pl-8 text-xs"
            />
          </div>
        </div>
      )}

      {isPending && <p className="text-sm text-ink-3">Loading results…</p>}
      {hasError && (
        <p role="alert" className="text-sm text-down">
          Could not load results.{" "}
          <button type="button" onClick={onRetryLoad} className="underline">
            Retry
          </button>
        </p>
      )}
      {deleteError && (
        <p role="alert" className="text-sm text-down">
          {deleteError}
        </p>
      )}
      {tasks?.length === 0 && (
        <p className="text-sm text-ink-3">Your first result will appear here.</p>
      )}
      {tasks && tasks.length > 0 && filteredTasks?.length === 0 && (
        <p className="text-sm text-ink-3">No saved results match your current filter.</p>
      )}
      {filteredTasks?.map((task) => {
        const isTerminal = !pendingTask(task);
        const isDeleting = deletingId === task.id;
        return (
          <Card key={task.id} className="glass-surface">
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    {pendingTask(task) ? (
                      <Loader2 className="h-4 w-4 animate-spin text-coral-500" />
                    ) : (
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${
                          task.status === "succeeded" ? "bg-up" : "bg-down"
                        }`}
                      />
                    )}
                    {task.kind} · {task.status}
                  </CardTitle>
                  <CardDescription className="mt-1">
                    {new Date(task.createdAt).toLocaleString()}
                  </CardDescription>
                </div>
                {isTerminal && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isDeleting}
                    aria-label={`Remove ${task.kind} result`}
                    onClick={() => onDeleteTask(task.id)}
                    className="h-8 px-2.5 text-xs text-ink-3 hover:text-down"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {isDeleting ? "Removing…" : "Remove"}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {pendingTask(task) && (
                <p className="text-sm text-ink-3">
                  Your task is saved. You can leave this page and return later.
                </p>
              )}
              {task.status === "failed" && (
                <p className="text-sm text-ink-2">
                  {task.error === "search_payment_required"
                    ? "Search needs provider access. Ask the site owner to configure gateway credits or a provider key."
                    : "Generation could not complete."}{" "}
                  Your reserved credit has been returned.{" "}
                  <button
                    type="button"
                    className="cursor-pointer font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                    onClick={onPrepareNewAttempt}
                  >
                    Prepare a new attempt
                  </button>
                </p>
              )}
              <GenerationResult task={task} />
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
