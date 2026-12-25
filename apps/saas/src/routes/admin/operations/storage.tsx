import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { StorageMaintenancePanel } from "#/components/storage-maintenance-panel";
import { adminProfile } from "#/lib/admin-contract";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/storage")({
  validateSearch: validateReportSearch,
  component: AdminOperationsStorageRoute,
});

function AdminOperationsStorageRoute() {
  const { q } = Route.useSearch();
  const { role } = useRouteContext({ from: "/admin" });
  const full = adminProfile(role) === "admin";

  return (
    <AdminReportView
      name="files"
      initialQuery={q}
      kicker="Operations"
      accent="objects"
      description="Inspect private R2 user files, upload lifecycle states, and run on-demand cleanup sweeps."
      topSlot={full ? <StorageMaintenancePanel /> : undefined}
    />
  );
}
