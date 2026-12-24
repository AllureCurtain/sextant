import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/operations/tasks")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
