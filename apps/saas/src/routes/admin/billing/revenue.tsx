import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/billing/revenue")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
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
