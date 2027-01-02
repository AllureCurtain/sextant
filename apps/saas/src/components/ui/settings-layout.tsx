import { ChevronDown } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";

export interface SettingsGroupProps {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * MailX-inspired grouped settings section with a compact 12px muted heading
 * above a divided panel card container.
 */
export function SettingsGroup({
  title,
  description,
  badge,
  children,
  className,
}: SettingsGroupProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={cn("space-y-2", className)}>
      <div className="space-y-1 px-0.5">
        <div className="flex items-center justify-between gap-2">
          <h2 id={headingId} className="text-[12px] font-medium text-ink-3">
            {title}
          </h2>
          {badge != null && <div className="flex shrink-0 items-center gap-1.5">{badge}</div>}
        </div>
        {description != null && (
          <div className="text-xs leading-relaxed text-ink-3">{description}</div>
        )}
      </div>
      <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel">
        {children}
      </div>
    </section>
  );
}

export interface SettingsRowProps {
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  control?: ReactNode;
  children?: ReactNode;
  highlight?: boolean;
  className?: string;
}

/**
 * Individual row inside a `SettingsGroup` with left metadata stack, right-aligned
 * control, subtle dirty/active highlight, and optional expandable inline fields.
 */
export function SettingsRow({
  title,
  description,
  badge,
  meta,
  control,
  children,
  highlight = false,
  className,
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        "px-4 py-3.5 transition-colors duration-150",
        highlight && "bg-coral-100/20 dark:bg-coral-500/[0.05]",
        className,
      )}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-sm font-medium text-ink-1">{title}</div>
            {badge != null && <div className="flex flex-wrap items-center gap-1.5">{badge}</div>}
          </div>
          {description != null && (
            <div className="text-xs leading-relaxed text-ink-3">{description}</div>
          )}
          {meta != null && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] text-ink-3">
              {meta}
            </div>
          )}
        </div>
        {control != null && <div className="shrink-0 sm:self-center">{control}</div>}
      </div>
      {children != null && <div className="mt-3">{children}</div>}
    </div>
  );
}

export interface SettingsDisclosureProps {
  title: ReactNode;
  summary?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Native `<details>` disclosure panel for secondary or read-only settings blocks.
 */
export function SettingsDisclosure({
  title,
  summary,
  defaultOpen = false,
  children,
  className,
}: SettingsDisclosureProps) {
  return (
    <details
      open={defaultOpen}
      className={cn("group overflow-hidden rounded-xl border border-border bg-panel", className)}
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-ink-1 select-none transition-colors duration-150 hover:bg-ink-1/[0.02] dark:hover:bg-white/[0.025] [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 truncate">{title}</span>
        <span className="flex shrink-0 items-center gap-2">
          {summary != null &&
            (typeof summary === "string" || typeof summary === "number" ? (
              <span className="rounded-md border border-border bg-panel-2 px-2 py-0.5 text-[11px] font-medium text-ink-3">
                {summary}
              </span>
            ) : (
              <span className="flex items-center text-xs text-ink-3">{summary}</span>
            ))}
          <ChevronDown
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-ink-3 transition-transform duration-200 group-open:rotate-180"
          />
        </span>
      </summary>
      <div className="divide-y divide-border border-t border-border">{children}</div>
    </details>
  );
}

export interface SettingsCommitBarProps {
  dirtyCount: number;
  l3Count?: number;
  reasonSlot?: ReactNode;
  error?: ReactNode;
  onReset: () => void;
  onSave: () => void | Promise<void>;
  saving?: boolean;
  saveLabel?: ReactNode;
  resetLabel?: ReactNode;
  ariaLabel?: string;
  className?: string;
}

/**
 * Sticky bottom commit bar for dirty settings forms with optional L3 approval queue
 * notice, audit reason input slot, inline alert feedback, and Reset / Save actions.
 */
export function SettingsCommitBar({
  dirtyCount,
  l3Count,
  reasonSlot,
  error,
  onReset,
  onSave,
  saving = false,
  saveLabel = "Save changes",
  resetLabel = "Reset",
  ariaLabel = "Save pending changes",
  className,
}: SettingsCommitBarProps): ReactNode {
  if (dirtyCount <= 0) {
    return null;
  }

  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "sticky bottom-4 z-20 space-y-2.5 rounded-xl border border-coral-500/35 bg-panel px-4 py-3 shadow-md dark:shadow-none",
        className,
      )}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge variant="needs" className="font-mono tabular-nums">
            {dirtyCount} modified
          </Badge>
          {Boolean(l3Count && l3Count > 0) && (
            <span className="text-xs text-ink-3">
              <span className="font-mono font-medium text-needs tabular-nums">{l3Count}</span> L3{" "}
              {l3Count === 1 ? "change queues" : "changes queue"} for approval
            </span>
          )}
        </div>

        {reasonSlot != null && <div className="min-w-0 flex-1">{reasonSlot}</div>}

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={saving} onClick={onReset}>
            {resetLabel}
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={saving}
            onClick={() => {
              void onSave();
            }}
          >
            {saving ? "Saving…" : saveLabel}
          </Button>
        </div>
      </div>

      {Boolean(error) && (
        <div role="alert" className="text-xs font-medium text-down">
          {error}
        </div>
      )}
    </section>
  );
}
