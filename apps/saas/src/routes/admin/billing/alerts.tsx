import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { PaymentAlertPanel } from "#/components/payment-alert-panel";
import { adminProfile } from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/admin/billing/alerts")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminBillingAlertsRoute,
});

function AdminBillingAlertsRoute() {
  const { q } = Route.useSearch();
  const { data: session } = useSessionQuery();
  const full = adminProfile(session?.user.role) === "admin";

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
