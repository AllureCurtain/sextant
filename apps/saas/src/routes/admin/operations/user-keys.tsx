import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/user-keys")({
  validateSearch: validateReportSearch,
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
