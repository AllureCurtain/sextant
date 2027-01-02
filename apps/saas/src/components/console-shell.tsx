import type { ReactNode } from "react";
import { cn } from "#/lib/utils";

export interface ConsoleShellProps {
  sidebar: ReactNode;
  sidebarCollapsed?: boolean;
  sidebarBreakpoint?: "sm" | "lg";
  topbarLeft: ReactNode;
  topbarRight: ReactNode;
  mobileNav?: ReactNode;
  contentMaxWidth?: "max-w-6xl" | "max-w-7xl";
  children: ReactNode;
  overlays?: ReactNode;
}

/**
 * Unified MailX-inspired Canvas & Island layout shell shared by AppShell and AdminShell.
 * Navigation sits directly on the muted canvas while primary content floats in a crisp island.
 */
export function ConsoleShell({
  sidebar,
  sidebarCollapsed = false,
  sidebarBreakpoint = "lg",
  topbarLeft,
  topbarRight,
  mobileNav,
  contentMaxWidth = "max-w-7xl",
  children,
  overlays,
}: ConsoleShellProps) {
  return (
    <div className="console-shell flex min-h-screen w-full text-ink-1">
      <aside
        className={cn(
          "sticky top-0 h-screen shrink-0 flex-col bg-canvas select-none transition-[width] duration-200",
          sidebarBreakpoint === "sm" ? "hidden sm:flex" : "hidden lg:flex",
          sidebarCollapsed ? "w-[68px]" : "w-60",
        )}
      >
        {sidebar}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between gap-3 bg-canvas/90 px-3.5 backdrop-blur-md select-none sm:px-5">
          <div className="flex min-w-0 items-center gap-2">{topbarLeft}</div>
          <div className="flex shrink-0 items-center gap-2">{topbarRight}</div>
        </header>

        {mobileNav}

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col px-2 pb-2 sm:px-3 sm:pb-3",
            sidebarBreakpoint === "sm" ? "sm:pl-0" : "lg:pl-0",
          )}
        >
          <main className="console-island page-in min-w-0 flex-1 rounded-2xl px-4 py-5 sm:px-7 sm:py-6">
            <div className={cn("mx-auto w-full min-w-0", contentMaxWidth)}>{children}</div>
          </main>
        </div>
      </div>

      {overlays}
    </div>
  );
}
