import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/jobs")({
  validateSearch: validateReportSearch,
  component: AdminOperationsJobsRoute,
});

function AdminOperationsJobsRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="jobs"
      initialQuery={q}
      kicker="Operations"
      accent="outbox"
      description="Inspect transactional mail outbox jobs, attempt counts, and retry failed unexpired deliveries."
    />
  );
}
