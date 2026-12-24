import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/operations/user-keys")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminOperationsUserKeysRoute,
});

function AdminOperationsUserKeysRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="keys"
      initialQuery={q}
      kicker="Operations"
      accent="inventory"
      description="Audit user-issued API keys, active versus revoked status, and recent usage timestamps."
    />
  );
}
