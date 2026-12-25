import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/tasks")({
  validateSearch: validateReportSearch,
  component: AdminOperationsTasksRoute,
});

function AdminOperationsTasksRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="tasks"
      initialQuery={q}
      kicker="Operations"
      accent="queue"
      description="Monitor durable AI generation tasks, credit holds, retries, and terminal outcomes."
    />
  );
}
