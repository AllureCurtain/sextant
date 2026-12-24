import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/credits/usage")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminCreditsUsageRoute,
});

function AdminCreditsUsageRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="usage"
      initialQuery={q}
      kicker="Credits"
      accent="events"
      description="Review metered credit-consuming actions recorded across user accounts."
    />
  );
}
