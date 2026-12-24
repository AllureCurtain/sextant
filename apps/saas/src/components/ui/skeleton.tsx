import * as React from "react";
import { cn } from "#/lib/utils";

/** Reduced-motion-safe placeholder skeleton matching Sextant inset panel wells. */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("rounded-xl bg-panel-2 motion-safe:animate-pulse", className)}
      {...props}
    />
  );
}
