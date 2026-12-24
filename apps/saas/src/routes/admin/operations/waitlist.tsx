import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/operations/waitlist")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
