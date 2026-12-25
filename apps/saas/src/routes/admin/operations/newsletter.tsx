import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { NewsletterSyncPanel } from "#/components/newsletter-sync-panel";
import { adminProfile } from "#/lib/admin-contract";
import { validateReportSearch } from "#/lib/admin-nav";

export const Route = createFileRoute("/admin/operations/newsletter")({
  validateSearch: validateReportSearch,
  component: AdminOperationsNewsletterRoute,
});

function AdminOperationsNewsletterRoute() {
  const { q } = Route.useSearch();
  const { role } = useRouteContext({ from: "/admin" });
  const full = adminProfile(role) === "admin";

  return (
    <AdminReportView
      name="newsletter"
      initialQuery={q}
      kicker="Operations"
      accent="outbox"
      description="Audit newsletter subscriber sync attempts and re-queue failed audience deliveries."
      topSlot={full ? <NewsletterSyncPanel /> : undefined}
    />
  );
}
