import { siteConfig, type AppSection } from "@sextant/site-config";
import { Link, useNavigate } from "@tanstack/react-router";
import { LayoutDashboard, LogOut, Settings, Sparkles, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearPrivateQueries } from "#/lib/private-query";
import { authClient } from "#/lib/auth-client";
import { Button } from "#/components/ui/button";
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
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [logoutError, setLogoutError] = useState<string>();
  // Non-admins never see the Admin rail entry (the API still 403s regardless —
  // this is about not surfacing a dead-end link).
  const navItems = siteConfig.navigation.app
    .filter((item) => item.key !== "admin" || isAdmin)
    .map((item) => ({ ...item, ...APP_ROUTES[item.key] }));

  async function logout() {
    setLogoutError(undefined);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error();
      await clearPrivateQueries(queryClient);
      navigate({ to: "/" });
    } catch {
      setLogoutError("Could not log out. Please try again.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <div className="flex flex-1">
        {/* Ink rail — near-black in light mode, pure black with a hairline in dark */}
        <aside className="hidden w-56 shrink-0 flex-col border-r border-white/10 bg-ink-1 text-page sm:flex dark:bg-black">
          <div className="flex h-14 items-center px-5">
            <Link to="/" className="text-[15px] font-semibold tracking-tight text-page">
              {siteConfig.brand.name}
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
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-page/55 transition-colors hover:bg-white/8 hover:text-page"
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              ),
            )}
          </nav>
          <div className="border-t border-white/10 px-4 py-3">
            <p className="truncate text-xs text-page/55">{email}</p>
            <button
              onClick={logout}
              className="mt-2 flex items-center gap-1.5 text-xs font-medium text-page/55 transition-colors hover:text-page"
            >
              <LogOut className="h-3 w-3" /> Log out
            </button>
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
              <span className="hidden text-sm text-ink-3 sm:block">{email}</span>
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut className="h-3.5 w-3.5" /> Log out
              </Button>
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

          <main className="page-in flex-1 px-4 py-6 sm:px-6">
            {logoutError && (
              <p role="alert" className="mb-4 text-down">
                {logoutError}
              </p>
            )}
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
