import { createFileRoute } from "@tanstack/react-router";
import { AdminReportView } from "#/components/admin/admin-report-view";

export const Route = createFileRoute("/admin/security/audit")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminSecurityAuditRoute,
});

function AdminSecurityAuditRoute() {
  const { q } = Route.useSearch();
  return (
    <AdminReportView
      name="audit"
      initialQuery={q}
      kicker="Governance"
      accent="trail"
      description="Trace every administrative read, mutation, approval, and key lifecycle event."
    />
  );
}
