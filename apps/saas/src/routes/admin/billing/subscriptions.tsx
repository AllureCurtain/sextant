import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/billing/subscriptions")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
