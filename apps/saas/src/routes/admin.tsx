import { capabilities } from "@sextant/site-config";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useNavigate,
} from "@tanstack/react-router";
import { Compass } from "lucide-react";
import { useEffect } from "react";
import { AdminShell } from "#/components/admin/admin-shell";
import { AppShell } from "#/components/app-shell";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { reportName, visibleReports } from "#/lib/admin-contract";
import { LEGACY_VIEW_ROUTES } from "#/lib/admin-nav";
import { useSessionQuery } from "#/lib/api";
import { authClient } from "#/lib/auth-client";
import { getRequestUser, isAdminUser } from "#/lib/auth-server";

function resolveLegacyViewTarget(view: string | undefined): string | null {
  if (!view) return null;
  if (view === "accounts") return LEGACY_VIEW_ROUTES.accounts;
  if (view === "access") return LEGACY_VIEW_ROUTES.access;
  if (view === "approvals") return LEGACY_VIEW_ROUTES.approvals;
  if (view === "settings") return LEGACY_VIEW_ROUTES.settings;
  if (view === "redemptions") return capabilities.credits ? LEGACY_VIEW_ROUTES.redemptions : null;
  const parsed = reportName.safeParse(view);
  if (!parsed.success) return null;
  if (!visibleReports(capabilities).includes(parsed.data)) return null;
  return LEGACY_VIEW_ROUTES[parsed.data] ?? null;
}

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { view?: string; q?: string } => ({
    view: typeof search.view === "string" && search.view.trim() ? search.view.trim() : undefined,
    q: typeof search.q === "string" && search.q.trim() ? search.q.trim().slice(0, 180) : undefined,
  }),
  beforeLoad: async () => {
    const user = await getRequestUser();
    if (!user) throw redirect({ to: "/login" });
    return {
      isAdmin: isAdminUser(user),
      role: user.role ?? null,
      email: user.email,
      userId: user.id,
    };
  },
  component: AdminLayout,
});

function AdminLayout() {
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const search = Route.useSearch();
  const routeContext = Route.useRouteContext();
  const { data: session, isPending, error: sessionError } = authClient.useSession();
  const { data: sessionInfo, isPending: sessionPending } = useSessionQuery();

  const isAtAdminRoot = pathname.replace(/\/+$/, "") === "/admin";
  const legacyTarget = isAtAdminRoot ? resolveLegacyViewTarget(search.view) : null;
  const hasUnknownLegacyView = isAtAdminRoot && Boolean(search.view) && !legacyTarget;

  const isAdmin = sessionInfo?.isAdmin ?? routeContext.isAdmin;
  const role = sessionInfo?.user.role ?? routeContext.role;
  const email = sessionInfo?.user.email ?? session?.user.email ?? routeContext.email;

  useEffect(() => {
    if (!isPending && !session && !sessionError) {
      void navigate({ to: "/login" });
    }
  }, [isPending, session, sessionError, navigate]);

  useEffect(() => {
    if (!isAdmin || !legacyTarget) return;
    void navigate({
      to: legacyTarget as never,
      search: (search.q ? { q: search.q } : undefined) as never,
      replace: true,
    });
  }, [isAdmin, legacyTarget, navigate, search.q]);

  if (
    isPending ||
    (!session && !routeContext.userId) ||
    (sessionPending && !routeContext.isAdmin)
  ) {
    return <main className="mx-auto max-w-4xl px-4 py-24 text-center text-ink-3">Loading…</main>;
  }

  if (!isAdmin) {
    return (
      <AppShell active="admin" title="Admin" email={email} isAdmin={false}>
        <div className="mx-auto max-w-xl py-20 text-center">
          <h1 className="display-type text-3xl font-bold text-ink-1">Forbidden</h1>
          <p className="mt-2 text-sm text-ink-2">This section requires administrator access.</p>
          <div className="mt-6">
            <Button asChild>
              <Link to="/dashboard">Back to Dashboard</Link>
            </Button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (hasUnknownLegacyView) {
    return (
      <AdminShell email={email} role={role} isAdmin={isAdmin}>
        <Card className="mx-auto mt-12 max-w-lg text-center">
          <CardHeader className="items-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-coral-100 text-coral-600 dark:text-coral-500">
              <Compass className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle>Section not found</CardTitle>
            <CardDescription>
              The requested admin view{" "}
              <code className="rounded bg-panel-2 px-1.5 py-0.5 font-mono text-xs text-ink-1">
                {search.view}
              </code>{" "}
              does not exist or is disabled in this deployment.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to={"/admin"}>Return to Overview</Link>
            </Button>
          </CardContent>
        </Card>
      </AdminShell>
    );
  }

  if (legacyTarget) {
    return (
      <AdminShell email={email} role={role} isAdmin={isAdmin}>
        <div className="py-20 text-center text-sm text-ink-3">Redirecting…</div>
      </AdminShell>
    );
  }

  return (
    <AdminShell email={email} role={role} isAdmin={isAdmin}>
      <Outlet />
    </AdminShell>
  );
}
