import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { PaymentAlertPanel } from "#/components/payment-alert-panel";
import { adminProfile } from "#/lib/admin-contract";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/billing/alerts")({
  validateSearch: validateReportSearch,
  component: AdminBillingAlertsRoute,
});

function AdminBillingAlertsRoute() {
  const { q } = Route.useSearch();
  const { role } = useRouteContext({ from: "/admin" });
  const full = adminProfile(role) === "admin";

  return (
    <AdminReportView
      name="alerts"
      initialQuery={q}
      kicker="Billing"
      accent="recovery"
      description="Inspect operator payment notification deliveries and replay failed alerts after verification."
      topSlot={full ? <PaymentAlertPanel /> : undefined}
    />
  );
}
