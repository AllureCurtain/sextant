import { capabilities } from "@sextant/site-config";
import { createFileRoute, Link, useRouteContext } from "@tanstack/react-router";
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table";
import { Coins, Terminal } from "lucide-react";
import { useMemo, useState } from "react";
import { AdminPageHeader } from "#/components/admin/admin-header";
import { CreditAdjustDialog } from "#/components/admin/credit-adjust-dialog";
import { UserDetailSheet } from "#/components/admin/user-detail-sheet";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent } from "#/components/ui/card";
import { TriModeCodeWell } from "#/components/ui/code-well";
import { DataTable } from "#/components/ui/data-table/data-table";
import { exportRowsToCsv, exportRowsToJson } from "#/components/ui/data-table/data-table-export";
import { DataTablePagination } from "#/components/ui/data-table/data-table-pagination";
import { DataTableToolbar } from "#/components/ui/data-table/data-table-toolbar";
import { adminProfile } from "#/lib/admin-contract";
import { useAdminUsers, useSessionQuery } from "#/lib/api";
import type { AdminUserRow, AdminUsersQuery } from "#/server/api";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsersPage,
});

function buildUsersSnippets(query: AdminUsersQuery) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.role !== "all") params.set("role", query.role);
  if (query.status !== "all") params.set("status", query.status);
  params.set("limit", String(query.limit));
  if (query.offset > 0) params.set("offset", String(query.offset));
  const qs = params.toString();

  const rest = [
    `curl -sS "${origin}/api/admin/users${qs ? `?${qs}` : ""}" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Accept: application/json"`,
  ].join("\n");

  const cliParts = ["pnpm admin users list"];
  if (query.q) cliParts.push(`--q ${JSON.stringify(query.q)}`);
  if (query.role !== "all") cliParts.push(`--role ${query.role}`);
  if (query.status !== "all") cliParts.push(`--status ${query.status}`);
  cliParts.push(`--limit ${query.limit}`);
  if (query.offset > 0) cliParts.push(`--offset ${query.offset}`);
  const cli = cliParts.join(" ");

  const mcpArgs: Record<string, unknown> = { limit: query.limit };
  if (query.q) mcpArgs.q = query.q;
  if (query.role !== "all") mcpArgs.role = query.role;
  if (query.status !== "all") mcpArgs.status = query.status;
  if (query.offset > 0) mcpArgs.offset = query.offset;
  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_users_list",
        arguments: mcpArgs,
      },
    },
    null,
    2,
  );
  const mcp = [
    `curl -sS -X POST "${origin}/api/admin/mcp" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${mcpBody}'`,
  ].join("\n");

  return { rest, cli, mcp };
}

function AdminUsersPage() {
  const parentContext = useRouteContext({ from: "/admin" });
  const { data: sessionInfo } = useSessionQuery();
  const role = sessionInfo?.user.role ?? parentContext.role;
  const selfId = sessionInfo?.user.id ?? parentContext.userId;
  const full = adminProfile(role) === "admin";

  const [query, setQuery] = useState<AdminUsersQuery>({
    q: "",
    role: "all",
    status: "all",
    limit: 10,
    offset: 0,
  });
  const [searchInput, setSearchInput] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [showCodeWell, setShowCodeWell] = useState(false);
  const [creditDialog, setCreditDialog] = useState<{
    open: boolean;
    userId?: string;
    email?: string;
  }>({ open: false });

  const codeSnippets = useMemo(() => buildUsersSnippets(query), [query]);

  const { data, isLoading, isFetching, error, refetch } = useAdminUsers(full, query);

  const filter = (patch: Partial<AdminUsersQuery>) => {
    setQuery((current) => ({ ...current, ...patch, offset: 0 }));
    setSelectedUserId(null);
  };

  const page = Math.floor(query.offset / query.limit) + 1;
  const rows = useMemo(() => data?.users ?? [], [data]);

  const columns = useMemo<ColumnDef<AdminUserRow>[]>(
    () => [
      {
        id: "user",
        header: "User",
        accessorFn: (row) => `${row.name} ${row.email}`,
        cell: ({ row }) => (
          <div className="max-w-[230px] min-w-0">
            <p className="truncate font-medium text-ink-1">{row.original.name}</p>
            <p className="truncate font-mono text-xs text-ink-3">{row.original.email}</p>
          </div>
        ),
      },
      {
        id: "role",
        header: "Role",
        accessorFn: (row) => row.role ?? "user",
        cell: ({ row }) => {
          const userRole = row.original.role ?? "user";
          const isElevated = userRole.split(",").includes("admin");
          return <Badge variant={isElevated ? "brass" : "default"}>{userRole}</Badge>;
        },
      },
      {
        id: "status",
        header: "Status",
        accessorFn: (row) => (row.banned ? "Banned" : "Active"),
        cell: ({ row }) => (
          <Badge variant={row.original.banned ? "down" : "up"}>
            {row.original.banned ? "Banned" : "Active"}
          </Badge>
        ),
      },
      {
        id: "planCredits",
        header: "Plan & Credits",
        accessorFn: (row) => row.credits,
        cell: ({ row }) => (
          <div className="flex items-center gap-2 font-mono text-xs whitespace-nowrap tabular-nums">
            <span className="text-ink-2">{row.original.plan ?? "free"}</span>
            <span aria-hidden="true" className="text-ink-3">
              ·
            </span>
            <span className="font-semibold text-ink-1">
              {row.original.credits.toLocaleString()} cr
            </span>
          </div>
        ),
      },
      {
        id: "joined",
        header: "Joined",
        accessorFn: (row) => row.createdAt,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-ink-3 tabular-nums">
            {new Date(row.original.createdAt).toLocaleDateString()}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        enableHiding: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedUserId(row.original.id)}
            >
              View
            </Button>
            {capabilities.billing && (
              <Link
                to={"/admin/billing/orders" as never}
                search={{ q: row.original.id } as never}
                className="inline-flex h-8 items-center rounded-full px-2 text-xs font-medium text-ink-2 underline decoration-border-strong underline-offset-4 transition-colors hover:text-ink-1"
              >
                Orders
              </Link>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });

  if (!full) {
    return (
      <Card className="glass-surface mx-auto mt-10 max-w-lg text-center">
        <CardContent className="space-y-4 py-12">
          <h1 className="display-type text-2xl font-bold text-ink-1">Forbidden</h1>
          <p className="text-sm text-ink-2">
            User account management requires a full administrator role.
          </p>
          <Button asChild>
            <Link to={"/admin" as never}>Back to Overview</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const exportRows: Record<string, unknown>[] = rows.map((user) => ({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role ?? "user",
    status: user.banned ? "banned" : "active",
    emailVerified: user.emailVerified,
    plan: user.plan ?? "free",
    credits: user.credits,
    createdAt: new Date(user.createdAt).toISOString(),
  }));

  const hasActiveFilters = Boolean(query.q || query.role !== "all" || query.status !== "all");

  return (
    <div className="space-y-5">
      <AdminPageHeader
        kicker="People"
        title="Users"
        accent="accounts & roles"
        description="Search accounts by name or email, inspect access profiles, revoke sessions, and manage credits."
        badges={[
          { label: `Page ${page}`, tone: "default" },
          ...(data ? [{ label: `${rows.length} shown`, tone: "brass" as const }] : []),
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={showCodeWell ? "primary" : "outline"}
              size="sm"
              className="h-9"
              aria-expanded={showCodeWell}
              onClick={() => setShowCodeWell((prev) => !prev)}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API / CLI / MCP</span>
            </Button>
            {capabilities.credits && (
              <Button type="button" size="sm" onClick={() => setCreditDialog({ open: true })}>
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                Adjust credits
              </Button>
            )}
          </div>
        }
      />

      {showCodeWell && (
        <TriModeCodeWell
          title="Users · list query"
          rest={codeSnippets.rest}
          cli={codeSnippets.cli}
          mcp={codeSnippets.mcp}
        />
      )}

      <DataTableToolbar
        table={table}
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Name or email"
        searchAriaLabel="Search accounts"
        onSearchSubmit={() => filter({ q: searchInput })}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setSearchInput("");
          filter({ q: "", role: "all", status: "all" });
        }}
        onRefresh={() => void refetch()}
        isFetching={isFetching}
        onExportCsv={() => exportRowsToCsv(`sextant-users-page-${page}.csv`, exportRows)}
        onExportJson={() => exportRowsToJson(`sextant-users-page-${page}.json`, exportRows)}
        filters={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-9"
              onClick={() => filter({ q: searchInput })}
            >
              Search
            </Button>
            <select
              className="select-control h-9 text-xs"
              aria-label="Role"
              value={query.role}
              onChange={(event) => filter({ role: event.target.value as AdminUsersQuery["role"] })}
            >
              <option value="all">All roles</option>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <select
              className="select-control h-9 text-xs"
              aria-label="Status"
              value={query.status}
              onChange={(event) =>
                filter({ status: event.target.value as AdminUsersQuery["status"] })
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="banned">Banned</option>
            </select>
          </div>
        }
      />

      <DataTable
        table={table}
        ariaLabel="Accounts"
        isLoading={isLoading}
        error={error ? error.message : null}
        onRetry={() => void refetch()}
        retryLabel="Retry search"
        emptyMessage="No accounts match these filters."
      />

      <DataTablePagination
        page={page}
        hasPrevious={query.offset > 0}
        hasNext={Boolean(data?.hasMore)}
        onPrevious={() => {
          setQuery((current) => ({
            ...current,
            offset: Math.max(0, current.offset - current.limit),
          }));
          setSelectedUserId(null);
        }}
        onNext={() => {
          setQuery((current) => ({ ...current, offset: current.offset + current.limit }));
          setSelectedUserId(null);
        }}
        summary={
          data ? `${rows.length} account${rows.length === 1 ? "" : "s"} on this page` : undefined
        }
      />

      <UserDetailSheet
        userId={selectedUserId}
        selfId={selfId}
        onClose={() => setSelectedUserId(null)}
        onOpenCreditAdjust={
          capabilities.credits
            ? (userId, email) => setCreditDialog({ open: true, userId, email })
            : undefined
        }
      />

      {capabilities.credits && (
        <CreditAdjustDialog
          open={creditDialog.open}
          onOpenChange={(open) => setCreditDialog((current) => ({ ...current, open }))}
          defaultUserId={creditDialog.userId}
          userEmail={creditDialog.email}
        />
      )}
    </div>
  );
}
