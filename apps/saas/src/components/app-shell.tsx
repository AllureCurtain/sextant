import { BrandMark } from "#/components/brand-mark";
import { LocaleSwitcher } from "#/components/locale-switcher";
import { siteConfig, navigationVisible, type AppSection } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Settings, Sparkles, Users, PanelsTopLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AccountMenu } from "#/components/account-menu";
import { ThemeToggle } from "#/components/theme-toggle";
import { NotificationBell } from "#/components/notification-bell";
import { translateAppSectionLabel, useLocale, useT } from "#/lib/i18n";

/**
 * Shared authenticated workbench shell: sculpted obsidian left rail + frosted
 * sticky topbar + bounded content column matching the homepage workbench preview.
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
    <div className="flex min-h-screen flex-col bg-page">
      <div className="flex flex-1">
        {/* Sculpted obsidian rail — deep carbon in light mode, recessed pure black in dark */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-white/10 bg-[#09090b] text-zinc-100 sm:flex dark:bg-[#050506]">
          <div className="flex h-16 items-center border-b border-white/[0.07] px-5">
            <Link
              to="/"
              className="text-base font-bold tracking-[-0.03em] text-white transition-opacity duration-200 hover:opacity-85"
            >
              <BrandMark darkSurface />
            </Link>
          </div>

          <nav className="flex-1 space-y-1.5 px-3.5 py-5">
            {navItems.map((item) =>
              item.key === active ? (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-xl bg-white/11 px-3.5 py-2.5 text-sm font-semibold text-white shadow-xs ring-1 ring-white/10"
                >
                  <span className="flex items-center gap-2.5">
                    <item.icon className="h-4 w-4 text-coral-500" />
                    {item.displayLabel}
                  </span>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
                </div>
              ) : (
                <Link
                  key={item.key}
                  to={item.to}
                  className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white/65 transition-[background-color,color] duration-150 hover:bg-white/[0.06] hover:text-white"
                >
                  <item.icon className="h-4 w-4" />
                  {item.displayLabel}
                </Link>
              ),
            )}
          </nav>

          <div className="border-t border-white/[0.08] p-3.5">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
              <p className="text-[11px] font-medium tracking-wide text-white/45 uppercase">
                Signed in
              </p>
              <p className="mt-0.5 truncate font-mono text-xs text-white/80">{email}</p>
            </div>
          </div>
        </aside>

        {/* Content column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-page/80 px-4 backdrop-blur-xl sm:px-8">
            <div className="flex items-center gap-2.5">
              <span className="display-type text-base font-bold text-ink-1">{title}</span>
            </div>
            <div className="flex items-center gap-2.5">
              {siteConfig.widgets.localeSwitcher !== false && <LocaleSwitcher />}
              {siteConfig.widgets.themeToggle && <ThemeToggle />}
              {siteConfig.widgets.notifications && <NotificationBell />}
              <AccountMenu key={email} email={email} isAdmin={isAdmin} />
            </div>
          </header>

          <nav
            aria-label="App navigation"
            className="flex gap-1.5 overflow-x-auto border-b border-border bg-panel/75 px-3 py-2.5 backdrop-blur-md sm:hidden"
          >
            {navItems.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                aria-current={item.key === active ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors duration-150 ${
                  item.key === active
                    ? "bg-ink-1 text-page shadow-xs"
                    : "border border-border bg-panel text-ink-2 hover:text-ink-1"
                }`}
              >
                <item.icon aria-hidden="true" className="h-4 w-4" />
                {item.displayLabel}
              </Link>
            ))}
          </nav>

          <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
