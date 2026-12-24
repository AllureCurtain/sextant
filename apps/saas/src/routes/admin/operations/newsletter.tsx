import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { NewsletterSyncPanel } from "#/components/newsletter-sync-panel";
import { adminProfile } from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/admin/operations/newsletter")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminOperationsNewsletterRoute,
});

function AdminOperationsNewsletterRoute() {
  const { q } = Route.useSearch();
  const { data: session } = useSessionQuery();
  const full = adminProfile(session?.user.role) === "admin";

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
