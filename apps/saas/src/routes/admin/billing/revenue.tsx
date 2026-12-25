import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/billing/revenue")({
  validateSearch: validateReportSearch,
  component: AdminBillingRevenueRoute,
});

function AdminBillingRevenueRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="revenue"
      initialQuery={q}
      kicker="Billing"
      accent="summary"
      description="Review settled gross cash receipts, refunds, and net totals grouped by currency."
    />
  );
}
