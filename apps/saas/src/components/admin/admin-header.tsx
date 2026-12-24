import type { ReactNode } from "react";
import { Badge } from "#/components/ui/badge";
import { cn } from "#/lib/utils";

export interface AdminHeaderBadge {
  label: string;
  tone?: "default" | "brass" | "up" | "warn";
}

export interface AdminPageHeaderProps {
  kicker?: string;
  title: string;
  accent?: string;
  description?: string;
  badges?: AdminHeaderBadge[];
  actions?: ReactNode;
  className?: string;
}

/**
 * Editorial-meets-telemetry page header shared across admin console views.
 * Pairs bold geometric display typography with an optional italicized
 * Instrument Serif maritime-brass accent and compact telemetry pills.
 */
export function AdminPageHeader({
  kicker,
  title,
  accent,
  description,
  badges,
  actions,
  className,
}: AdminPageHeaderProps) {
  return (
    <header
      className={cn(
        "mb-6 flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-1.5">
        {kicker && <p className="label-caps text-coral-600 dark:text-coral-500">{kicker}</p>}
        <h1 className="display-type text-2xl font-extrabold text-ink-1 sm:text-3xl">
          <span>{title}</span>
          {accent && (
            <>
              <span aria-hidden="true" className="mx-2 font-normal text-ink-3">
                ·
              </span>
              <span className="font-editorial font-normal text-coral-600 italic dark:text-coral-500">
                {accent}
              </span>
            </>
          )}
        </h1>
        {description && (
          <p className="max-w-2xl text-sm leading-relaxed text-ink-2">{description}</p>
        )}
      </div>
      {(badges?.length || actions) && (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {badges?.map((badge) => (
            <Badge
              key={badge.label}
              variant={badge.tone ?? "default"}
              className="font-mono tabular-nums"
            >
              {badge.label}
            </Badge>
          ))}
          {actions}
        </div>
      )}
    </header>
  );
}
