import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/credits/usage")({
  validateSearch: validateReportSearch,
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
