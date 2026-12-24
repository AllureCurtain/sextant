import { capabilities, siteConfig } from "@sextant/site-config";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CircleDollarSign,
  CreditCard,
  FileCode2,
  HardDrive,
  KeyRound,
  KeySquare,
  LayoutDashboard,
  ListChecks,
  Mail,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  ScrollText,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  TriangleAlert,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { AccountMenu } from "#/components/account-menu";
import { BrandMark } from "#/components/brand-mark";
import { NotificationBell } from "#/components/notification-bell";
import { ThemeToggle } from "#/components/theme-toggle";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "#/components/ui/command";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import { adminProfile } from "#/lib/admin-contract";
import { buildAdminNavGroups, type AdminNavGroup, type AdminNavItem } from "#/lib/admin-nav";
import { cn } from "#/lib/utils";

const NAV_ICONS: Record<AdminNavItem["icon"], LucideIcon> = {
  overview: LayoutDashboard,
  users: Users,
  orders: Receipt,
  subscriptions: CreditCard,
  revenue: CircleDollarSign,
  alerts: TriangleAlert,
  ledger: BookOpen,
  usage: Activity,
  redemptions: Ticket,
  tasks: Sparkles,
  storage: HardDrive,
  newsletter: Mail,
  jobs: Send,
  waitlist: ListChecks,
  keys: KeyRound,
  approvals: ShieldCheck,
  audit: ScrollText,
  "admin-keys": KeySquare,
  settings: SlidersHorizontal,
};

function isNavItemActive(pathname: string, itemTo: string): boolean {
  const normalized = pathname.replace(/\/+$/, "") || "/";
  if (itemTo === "/admin") return normalized === "/admin";
  return normalized === itemTo || normalized.startsWith(`${itemTo}/`);
}

function AdminRailContent({
  navGroups,
  pathname,
  email,
  profile,
  collapsed,
  onToggleCollapse,
  onNavigateItem,
}: {
  navGroups: AdminNavGroup[];
  pathname: string;
  email: string;
  profile: string | null;
  collapsed: boolean;
  onToggleCollapse?: () => void;
  onNavigateItem?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-16 items-center border-b border-white/[0.08]",
          collapsed ? "justify-center px-2" : "justify-between gap-2 px-4",
        )}
      >
        {!collapsed && (
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to={"/admin" as never}
              onClick={onNavigateItem}
              className="truncate text-base font-bold tracking-[-0.03em] text-white transition-opacity duration-200 hover:opacity-85"
            >
              <BrandMark darkSurface />
            </Link>
            <span className="shrink-0 rounded-full border border-coral-500/40 bg-coral-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-coral-500 uppercase">
              Admin
            </span>
          </div>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-200 transition-colors duration-150 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-coral-500/40 focus-visible:outline-none"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <div className={cn("border-b border-white/[0.08] py-2.5", collapsed ? "px-2" : "px-3")}>
        <Link
          to="/dashboard"
          onClick={onNavigateItem}
          title={collapsed ? "Back to Dashboard" : undefined}
          aria-label={collapsed ? "Back to Dashboard" : undefined}
          className={cn(
            "flex items-center rounded-xl text-xs font-medium text-zinc-200 transition-[background-color,color] duration-150 hover:bg-white/[0.07] hover:text-white",
            collapsed ? "justify-center px-2 py-2.5" : "gap-2 px-3 py-2",
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Back to Dashboard</span>}
        </Link>
      </div>

      <nav
        aria-label="Admin sections"
        className={cn("flex-1 space-y-5 overflow-y-auto py-4", collapsed ? "px-2" : "px-3")}
      >
        {navGroups.map((group) => (
          <div key={group.id} className="space-y-1">
            {collapsed ? (
              <div aria-hidden="true" className="mx-auto my-1.5 h-px w-6 bg-white/10" />
            ) : (
              <p className="px-3 pb-1 text-xs font-semibold tracking-wider text-zinc-300 uppercase">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const active = isNavItemActive(pathname, item.to);
              return (
                <Link
                  key={item.id}
                  to={item.to as never}
                  onClick={onNavigateItem}
                  aria-current={active ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={cn(
                    "flex items-center rounded-xl text-sm transition-[background-color,color] duration-150",
                    collapsed ? "justify-center p-2.5" : "justify-between gap-2 px-3 py-2",
                    active
                      ? "bg-white/12 font-semibold text-white ring-1 ring-white/12"
                      : "font-medium text-zinc-200 hover:bg-white/[0.07] hover:text-white",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-coral-500" : "text-zinc-300",
                      )}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!collapsed && active && (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-coral-500"
                    />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-white/[0.08] p-3", collapsed && "px-2")}>
        {collapsed ? (
          <div
            title={`${email} (${profile ?? "admin"})`}
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] font-mono text-xs font-semibold text-zinc-200 uppercase"
          >
            {(email[0] ?? "A").toUpperCase()}
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold tracking-wider text-zinc-300 uppercase">
                Signed in
              </p>
              <span className="rounded-full border border-coral-500/35 bg-coral-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-coral-500">
                {profile ?? "admin"}
              </span>
            </div>
            <p className="mt-1 truncate font-mono text-xs text-zinc-200">{email}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export interface AdminShellProps {
  email: string;
  role: string | null | undefined;
  isAdmin: boolean;
  children: ReactNode;
}

/**
 * Modular admin console shell: non-inverting collapsible obsidian left rail,
 * mobile navigation drawer, sticky frosted topbar with Cmd/Ctrl+K command
 * palette, and scoped sonner toast notifications.
 */
export function AdminShell({ email, role, isAdmin, children }: AdminShellProps) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const profile = adminProfile(role);
  const navGroups = useMemo(() => buildAdminNavGroups(role, capabilities), [role]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((current) => !current);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function jumpTo(to: string) {
    setCommandOpen(false);
    setMobileOpen(false);
    void navigate({ to: to as never });
  }

  return (
    <div className="flex min-h-screen bg-page text-ink-1">
      {/* Desktop collapsible obsidian left rail */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-white/10 bg-[#09090b] text-zinc-100 transition-[width] duration-200 lg:flex dark:bg-[#050506]",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <AdminRailContent
          navGroups={navGroups}
          pathname={pathname}
          email={email}
          profile={profile}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((value) => !value)}
        />
      </aside>

      {/* Mobile navigation sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          aria-label="Admin navigation"
          className="w-72 border-r border-white/10 bg-[#09090b] p-0 text-zinc-100 dark:bg-[#050506]"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Admin navigation</SheetTitle>
            <SheetDescription>Navigate between admin console sections.</SheetDescription>
          </SheetHeader>
          <AdminRailContent
            navGroups={navGroups}
            pathname={pathname}
            email={email}
            profile={profile}
            collapsed={false}
            onNavigateItem={() => setMobileOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Main content column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-page/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open admin navigation"
              className="glass-pill inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-ink-2 transition-colors duration-150 hover:text-ink-1 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="glass-pill inline-flex h-9 max-w-xs cursor-pointer items-center gap-2.5 rounded-full px-3.5 text-xs font-medium text-ink-2 transition-[border-color,color,background-color] duration-150 hover:border-border-strong hover:text-ink-1 sm:min-w-56 sm:justify-between"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
                <span className="truncate">Search or jump…</span>
              </span>
              <kbd className="hidden rounded-md border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-3 sm:inline-block">
                ⌘K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {siteConfig.widgets.themeToggle && <ThemeToggle />}
            {siteConfig.widgets.notifications && <NotificationBell />}
            <AccountMenu key={email} email={email} isAdmin={isAdmin} />
          </div>
        </header>

        <main className="page-in mx-auto w-full max-w-7xl min-w-0 flex-1 px-4 py-6 sm:px-8">
          {children}
        </main>
      </div>

      {/* Cmd/Ctrl+K Command Palette */}
      <CommandDialog
        open={commandOpen}
        onOpenChange={setCommandOpen}
        ariaLabel="Admin sections"
        commandLabel="Find a section"
      >
        <CommandInput aria-label="Find a section" placeholder="Find a section…" />
        <CommandList>
          <CommandEmpty>No matching sections.</CommandEmpty>
          {navGroups.map((group) => (
            <CommandGroup key={group.id} heading={group.label}>
              {group.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                return (
                  <CommandItem
                    key={item.id}
                    value={`${item.label} ${group.label} ${item.id}`}
                    onSelect={() => jumpTo(item.to)}
                  >
                    <Icon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                    <span>{item.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          ))}
          <CommandGroup heading="Quick actions">
            <CommandItem value="Back to Dashboard" onSelect={() => jumpTo("/dashboard")}>
              <ArrowLeft className="h-4 w-4 text-ink-3" aria-hidden="true" />
              <span>Back to Dashboard</span>
            </CommandItem>
            <CommandItem value="API Explorer" onSelect={() => jumpTo("/docs/api")}>
              <FileCode2 className="h-4 w-4 text-ink-3" aria-hidden="true" />
              <span>API Explorer</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>

      <Toaster position="bottom-right" richColors={false} />
    </div>
  );
}
