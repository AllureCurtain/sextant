import { navigationVisible, siteConfig, type AppSection } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, PanelsTopLeft, Settings, Sparkles, Users } from "lucide-react";
import type { ReactNode } from "react";
import { AccountMenu } from "#/components/account-menu";
import { BrandMark } from "#/components/brand-mark";
import { ConsoleShell } from "#/components/console-shell";
import { LocaleSwitcher } from "#/components/locale-switcher";
import { NotificationBell } from "#/components/notification-bell";
import { ThemeToggle } from "#/components/theme-toggle";
import { translateAppSectionLabel, useLocale, useT } from "#/lib/i18n";
import { cn } from "#/lib/utils";

/**
 * Shared authenticated workbench shell built on the unified Canvas & Island
 * ConsoleShell so transitioning between /dashboard and /admin feels seamless.
 */

type Section = AppSection;

const APP_ROUTES = {
  dashboard: { to: "/dashboard", icon: LayoutDashboard },
  playground: { to: "/playground", icon: Sparkles },
  settings: { to: "/settings", icon: Settings },
  admin: { to: "/admin", icon: Users },
} as const;

export function AppShell({
  active,
  title,
  email,
  isAdmin = false,
  children,
}: {
  active: Section;
  title: string;
  email: string;
  /** Hide the Admin nav entry for non-admin accounts. */
  isAdmin?: boolean;
  children: ReactNode;
}) {
  const locale = useLocale();
  const t = useT();
  const navItems = siteConfig.navigation.app
    .filter((item) => navigationVisible(item, isAdmin))
    .map((item) => ({
      ...item,
      displayLabel: translateAppSectionLabel(item.key, item.label, locale, t),
      ...(item.to
        ? { to: item.to, icon: PanelsTopLeft }
        : APP_ROUTES[item.key as keyof typeof APP_ROUTES]),
    }));

  return (
    <ConsoleShell
      sidebarBreakpoint="sm"
      contentMaxWidth="max-w-6xl"
      sidebar={
        <div className="flex h-full flex-col">
          <div className="flex h-12 shrink-0 items-center px-4">
            <Link
              to="/"
              className="truncate text-sm font-bold tracking-[-0.03em] text-ink-1 transition-opacity duration-200 hover:opacity-80"
            >
              <BrandMark />
            </Link>
          </div>

          <nav className="flex-1 space-y-1 px-2.5 py-2">
            {navItems.map((item) => {
              const isActive = item.key === active;
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-5 transition-[background-color,color] duration-150",
                    isActive
                      ? "bg-ink-1 font-medium text-page shadow-xs dark:bg-white/12 dark:text-white"
                      : "text-ink-2 hover:bg-ink-1/[0.05] hover:text-ink-1 dark:hover:bg-white/[0.06]",
                  )}
                >
                  <item.icon
                    aria-hidden="true"
                    className={cn("h-4 w-4 shrink-0", isActive ? "text-current" : "text-ink-3")}
                  />
                  <span className="truncate">{item.displayLabel}</span>
                </Link>
              );
            })}
          </nav>

          <div className="mt-auto px-4 py-3">
            <p className="truncate font-mono text-[11px] text-ink-3" title={email}>
              {email}
            </p>
          </div>
        </div>
      }
      topbarLeft={
        <span className="truncate text-sm font-semibold tracking-tight text-ink-1">{title}</span>
      }
      topbarRight={
        <>
          {siteConfig.widgets.localeSwitcher !== false && <LocaleSwitcher />}
          {siteConfig.widgets.themeToggle && <ThemeToggle />}
          {siteConfig.widgets.notifications && <NotificationBell />}
          <AccountMenu key={email} email={email} isAdmin={isAdmin} />
        </>
      }
      mobileNav={
        <nav
          aria-label="App navigation"
          className="flex gap-1.5 overflow-x-auto px-3.5 pb-2.5 sm:hidden"
        >
          {navItems.map((item) => {
            const isActive = item.key === active;
            return (
              <Link
                key={item.key}
                to={item.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-[background-color,color] duration-150",
                  isActive
                    ? "bg-ink-1 text-page shadow-xs dark:bg-white/12 dark:text-white"
                    : "text-ink-2 hover:bg-ink-1/[0.05] hover:text-ink-1 dark:hover:bg-white/[0.06]",
                )}
              >
                <item.icon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                {item.displayLabel}
              </Link>
            );
          })}
        </nav>
      }
    >
      {children}
    </ConsoleShell>
  );
}
