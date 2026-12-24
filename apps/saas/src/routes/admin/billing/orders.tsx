import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/billing/orders")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
