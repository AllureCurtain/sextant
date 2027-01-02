import { capabilities, siteConfig } from "@sextant/site-config";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronRight,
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
import { ConsoleShell } from "#/components/console-shell";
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
import { useAdminOverview } from "#/lib/api";
import { cn } from "#/lib/utils";

const NAV_COLLAPSED_STORAGE_KEY = "sextant-admin-nav-collapsed";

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

function readStoredCollapsedGroups(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") result[key] = value;
    }
    return result;
  } catch {
    return {};
  }
}

function AdminRailContent({
  navGroups,
  pathname,
  email,
  profile,
  collapsed,
  pendingApprovals,
  collapsedGroups,
  onToggleGroup,
  onToggleCollapse,
  onNavigateItem,
}: {
  navGroups: AdminNavGroup[];
  pathname: string;
  email: string;
  profile: string | null;
  collapsed: boolean;
  pendingApprovals: number;
  collapsedGroups: Record<string, boolean>;
  onToggleGroup: (groupId: string, defaultCollapsed: boolean) => void;
  onToggleCollapse?: () => void;
  onNavigateItem?: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-12 shrink-0 items-center",
          collapsed
            ? "justify-center px-2"
            : cn("justify-between gap-2 px-3.5", !onToggleCollapse && "pr-12"),
        )}
      >
        {!collapsed && (
          <div className="flex min-w-0 items-center gap-2">
            <Link
              to="/admin"
              onClick={onNavigateItem}
              className="truncate text-sm font-bold tracking-[-0.03em] text-ink-1 transition-opacity duration-200 hover:opacity-80"
            >
              <BrandMark />
            </Link>
            <span className="shrink-0 rounded-md border border-coral-500/30 bg-coral-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-coral-600 uppercase dark:text-coral-500">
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
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-3 transition-colors duration-150 hover:bg-ink-1/[0.06] hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/40 focus-visible:outline-none dark:hover:bg-white/[0.06]"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <nav
        aria-label="Admin sections"
        className={cn("flex-1 space-y-4 overflow-y-auto py-2", collapsed ? "px-2" : "px-2.5")}
      >
        {navGroups.map((group) => {
          const hasActiveItem = group.items.some((item) => isNavItemActive(pathname, item.to));
          const isCollapsible = Boolean(group.defaultCollapsed);
          const isGroupCollapsed =
            !collapsed &&
            isCollapsible &&
            !hasActiveItem &&
            (collapsedGroups[group.id] ?? Boolean(group.defaultCollapsed));

          return (
            <div key={group.id} className="space-y-0.5">
              {collapsed ? (
                <div aria-hidden="true" className="mx-auto my-1.5 h-px w-5 bg-border" />
              ) : isCollapsible ? (
                <button
                  type="button"
                  onClick={() => onToggleGroup(group.id, Boolean(group.defaultCollapsed))}
                  aria-expanded={!isGroupCollapsed}
                  className="flex w-full cursor-pointer items-center justify-between rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wider text-ink-3 uppercase transition-colors duration-150 hover:bg-ink-1/[0.04] hover:text-ink-2 focus-visible:ring-2 focus-visible:ring-coral-500/40 focus-visible:outline-none dark:hover:bg-white/[0.04]"
                >
                  <span>{group.label}</span>
                  {isGroupCollapsed ? (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <p className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-ink-3 uppercase">
                  {group.label}
                </p>
              )}

              {!isGroupCollapsed &&
                group.items.map((item) => {
                  const Icon = NAV_ICONS[item.icon];
                  const active = isNavItemActive(pathname, item.to);
                  const showApprovalsBadge = item.id === "approvals" && pendingApprovals > 0;

                  return (
                    <Link
                      key={item.id}
                      to={item.to as never}
                      onClick={onNavigateItem}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={cn(
                        "relative flex items-center rounded-lg text-[13px] leading-5 transition-[background-color,color] duration-150",
                        collapsed ? "justify-center p-2" : "justify-between gap-2 px-2.5 py-1.5",
                        active
                          ? "bg-ink-1 font-medium text-page shadow-xs dark:bg-white/12 dark:text-white"
                          : "text-ink-2 hover:bg-ink-1/[0.05] hover:text-ink-1 dark:hover:bg-white/[0.06]",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          aria-hidden="true"
                          className={cn("h-4 w-4 shrink-0", active ? "text-current" : "text-ink-3")}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>

                      {!collapsed && showApprovalsBadge && (
                        <span className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-needs-soft px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-needs tabular-nums">
                          {pendingApprovals}
                        </span>
                      )}

                      {collapsed && showApprovalsBadge && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-needs"
                        />
                      )}
                    </Link>
                  );
                })}
            </div>
          );
        })}
      </nav>

      <div className={cn("mt-auto space-y-1 p-2.5", collapsed && "px-2")}>
        <Link
          to="/dashboard"
          onClick={onNavigateItem}
          title={collapsed ? "Back to Dashboard" : undefined}
          aria-label={collapsed ? "Back to Dashboard" : undefined}
          className={cn(
            "flex items-center rounded-lg text-xs font-medium text-ink-2 transition-[background-color,color] duration-150 hover:bg-ink-1/[0.05] hover:text-ink-1 dark:hover:bg-white/[0.06]",
            collapsed ? "justify-center p-2" : "gap-2 px-2.5 py-1.5",
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
          {!collapsed && <span>Back to Dashboard</span>}
        </Link>

        {collapsed ? (
          <div
            title={`${email} (${profile ?? "admin"})`}
            className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-ink-1/[0.05] font-mono text-xs font-semibold text-ink-2 uppercase dark:bg-white/[0.06]"
          >
            {(email[0] ?? "A").toUpperCase()}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1">
            <p className="min-w-0 truncate font-mono text-[11px] text-ink-3" title={email}>
              {email}
            </p>
            <span className="shrink-0 rounded bg-ink-1/[0.06] px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-2 dark:bg-white/[0.08]">
              {profile ?? "admin"}
            </span>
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
 * Modular admin console shell built on the shared Canvas & Island ConsoleShell:
 * borderless canvas left rail with collapsible groups, live approvals badge,
 * mobile navigation drawer, compact topbar with Cmd/Ctrl+K command palette, and toasts.
 */
export function AdminShell({ email, role, isAdmin, children }: AdminShellProps) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const profile = adminProfile(role);
  const navGroups = useMemo(() => buildAdminNavGroups(role, capabilities), [role]);
  const { data: overview } = useAdminOverview(7, profile === "admin");
  const pendingApprovals = overview?.attention.pendingApprovals ?? 0;

  useEffect(() => {
    setCollapsedGroups(readStoredCollapsedGroups());
  }, []);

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

  function toggleGroup(groupId: string, defaultCollapsed: boolean) {
    setCollapsedGroups((prev) => {
      const current = prev[groupId] ?? defaultCollapsed;
      const next = { ...prev, [groupId]: !current };
      try {
        window.localStorage.setItem(NAV_COLLAPSED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private browsing or blocked storage — keep in-memory state for the session.
      }
      return next;
    });
  }

  function jumpTo(to: string) {
    setCommandOpen(false);
    setMobileOpen(false);
    void navigate({ to: to as never });
  }

  return (
    <ConsoleShell
      sidebarBreakpoint="lg"
      sidebarCollapsed={collapsed}
      contentMaxWidth="max-w-7xl"
      sidebar={
        <AdminRailContent
          navGroups={navGroups}
          pathname={pathname}
          email={email}
          profile={profile}
          collapsed={collapsed}
          pendingApprovals={pendingApprovals}
          collapsedGroups={collapsedGroups}
          onToggleGroup={toggleGroup}
          onToggleCollapse={() => setCollapsed((value) => !value)}
        />
      }
      topbarLeft={
        <>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open admin navigation"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-panel/80 text-ink-2 transition-[border-color,color,background-color] duration-150 hover:border-border-strong hover:text-ink-1 lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="inline-flex h-8 max-w-xs cursor-pointer items-center gap-2 rounded-lg border border-border bg-panel/80 px-2.5 text-xs text-ink-2 transition-[border-color,color,background-color] duration-150 hover:border-border-strong hover:text-ink-1 sm:min-w-52 sm:justify-between"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-ink-3" aria-hidden="true" />
              <span className="truncate">Search or jump…</span>
            </span>
            <kbd className="rounded border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-ink-3">
              ⌘K
            </kbd>
          </button>
        </>
      }
      topbarRight={
        <>
          {siteConfig.widgets.themeToggle && <ThemeToggle />}
          {siteConfig.widgets.notifications && <NotificationBell />}
          <AccountMenu key={email} email={email} isAdmin={isAdmin} />
        </>
      }
      overlays={
        <>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetContent
              side="left"
              aria-label="Admin navigation"
              className="w-72 border-r border-border bg-canvas p-0 text-ink-1"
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
                pendingApprovals={pendingApprovals}
                collapsedGroups={collapsedGroups}
                onToggleGroup={toggleGroup}
                onNavigateItem={() => setMobileOpen(false)}
              />
            </SheetContent>
          </Sheet>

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
                    const showBadge = item.id === "approvals" && pendingApprovals > 0;
                    return (
                      <CommandItem
                        key={item.id}
                        value={`${item.label} ${group.label} ${item.id}`}
                        onSelect={() => jumpTo(item.to)}
                      >
                        <Icon className="h-4 w-4 text-ink-3" aria-hidden="true" />
                        <span>{item.label}</span>
                        {showBadge && (
                          <span className="ml-auto rounded-full bg-needs-soft px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold text-needs tabular-nums">
                            {pendingApprovals}
                          </span>
                        )}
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
        </>
      }
    >
      {children}
    </ConsoleShell>
  );
}
