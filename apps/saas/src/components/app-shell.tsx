import { BrandMark } from "#/components/brand-mark";
import { siteConfig, navigationVisible, type AppSection } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import { LayoutDashboard, Settings, Sparkles, Users, PanelsTopLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AccountMenu } from "#/components/account-menu";
import { ThemeToggle } from "#/components/theme-toggle";
import { NotificationBell } from "#/components/notification-bell";

/**
 * Shared app shell: ink left rail + topbar + content column.
 *
 * `active` marks the current section in the rail; `title` sets the topbar
 * heading. Pages render their own content as `children`.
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
  // Non-admins never see the Admin rail entry (the API still 403s regardless —
  // this is about not surfacing a dead-end link).
  const navItems = siteConfig.navigation.app
    .filter((item) => navigationVisible(item, isAdmin))
    .map((item) => ({
      ...item,
      ...(item.to
        ? { to: item.to, icon: PanelsTopLeft }
        : APP_ROUTES[item.key as keyof typeof APP_ROUTES]),
    }));

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <div className="flex flex-1">
        {/* Ink rail — near-black in light mode, pure black with a hairline in dark */}
        <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 bg-ink-1 text-white sm:flex dark:bg-black">
          <div className="flex h-14 items-center px-5">
            <Link to="/" className="text-[15px] font-semibold tracking-tight text-white">
              <BrandMark darkSurface />
            </Link>
          </div>
          <nav className="flex-1 space-y-1 px-3 py-4">
            {navItems.map((item) =>
              item.key === active ? (
                <div
                  key={item.key}
                  className="flex items-center gap-2.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium text-white"
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </div>
              ) : (
                <Link
                  key={item.key}
                  to={item.to}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-white/8 hover:text-white"
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ),
            )}
          </nav>
          <div className="border-t border-white/10 px-4 py-3">
            <p className="truncate text-xs text-white/70">{email}</p>
          </div>
        </aside>

        {/* Content column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 items-center justify-between border-b border-border bg-panel px-4 sm:px-6">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium text-ink-1">{title}</span>
            </div>
            <div className="flex items-center gap-3">
              {siteConfig.widgets.themeToggle && <ThemeToggle />}
              {siteConfig.widgets.notifications && <NotificationBell />}
              <AccountMenu key={email} email={email} isAdmin={isAdmin} />
            </div>
          </header>

          <nav
            aria-label="App navigation"
            className="flex gap-1 overflow-x-auto border-b border-border bg-panel px-3 py-2 sm:hidden"
          >
            {navItems.map((item) => (
              <Link
                key={item.key}
                to={item.to}
                aria-current={item.key === active ? "page" : undefined}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium ${item.key === active ? "bg-panel-2 text-ink-1" : "text-ink-2"}`}
              >
                <item.icon aria-hidden="true" className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
          </nav>

          <main className="page-in flex-1 px-4 py-6 sm:px-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
