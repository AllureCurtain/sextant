import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/billing/orders")({
  validateSearch: validateReportSearch,
  component: AdminBillingOrdersRoute,
});

function AdminBillingOrdersRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="orders"
      initialQuery={q}
      kicker="Billing"
      accent="settlements"
      description="Inspect checkout orders, payment settlements, refunds, and credit grant reconciliation."
    />
  );
}
