import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/billing/subscriptions")({
  validateSearch: validateReportSearch,
  component: AdminBillingSubscriptionsRoute,
});

function AdminBillingSubscriptionsRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="subscriptions"
      initialQuery={q}
      kicker="Billing"
      accent="lifecycle"
      description="Track recurring plan states, scheduled cancellations, and subscription updates."
    />
  );
}
