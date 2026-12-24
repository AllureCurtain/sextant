import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { StorageMaintenancePanel } from "#/components/storage-maintenance-panel";
import { adminProfile } from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/admin/operations/storage")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminOperationsStorageRoute,
});

function AdminOperationsStorageRoute() {
  const { q } = Route.useSearch();
  const { data: session } = useSessionQuery();
  const full = adminProfile(session?.user.role) === "admin";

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
