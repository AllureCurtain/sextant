import * as React from "react";
import { cn } from "#/lib/utils";

export type BadgeVariant =
  "default" | "brass" | "up" | "down" | "warn" | "outline" | "auto" | "needs";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  default: "border-border bg-panel-2 text-ink-2",
  brass: "border-coral-500/25 bg-coral-100 text-coral-600 dark:text-coral-500",
  up: "border-up/25 bg-up/10 text-up",
  down: "border-down/25 bg-down/10 text-down",
  warn: "border-warn/25 bg-warn/10 text-warn",
  outline: "border-border-strong bg-transparent text-ink-1",
  auto: "border-auto/25 bg-auto-soft text-auto",
  needs: "border-needs/30 bg-needs-soft text-needs",
};

/** Compact status and governance badge styled with Sextant ceramic and brass tokens. */
export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = "default", ...props }, ref) => (
    <span
      ref={ref}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight whitespace-nowrap select-none",
        BADGE_VARIANTS[variant],
        className,
      )}
      {...props}
    />
  ),
);
Badge.displayName = "Badge";
