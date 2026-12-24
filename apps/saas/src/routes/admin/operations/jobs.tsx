import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/operations/jobs")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
