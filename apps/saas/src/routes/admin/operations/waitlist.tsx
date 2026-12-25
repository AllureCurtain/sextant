import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/waitlist")({
  validateSearch: validateReportSearch,
  component: AdminOperationsWaitlistRoute,
});

function AdminOperationsWaitlistRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="waitlist"
      initialQuery={q}
      kicker="Operations"
      accent="signups"
      description="Review waitlist signups and acquisition sources."
    />
  );
}
