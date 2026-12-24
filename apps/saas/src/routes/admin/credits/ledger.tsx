import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { SlidersHorizontal } from "lucide-react";
import { AdminReportView } from "#/components/admin/admin-report-view";
import { CreditAdjustDialog } from "#/components/admin/credit-adjust-dialog";
import { Button } from "#/components/ui/button";
import { adminProfile } from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/admin/credits/ledger")({
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const raw = search.q;
    if (typeof raw !== "string") return {};
    const q = raw.slice(0, 180);
    return q.length > 0 ? { q } : {};
  },
  component: AdminCreditsLedgerRoute,
});

function AdminCreditsLedgerRoute() {
  const { q } = Route.useSearch();
  const queryClient = useQueryClient();
  const { data: session } = useSessionQuery();
  const full = adminProfile(session?.user.role) === "admin";
  const [adjustOpen, setAdjustOpen] = useState(false);

  return (
    <>
      <AdminReportView
        name="ledger"
        initialQuery={q}
        kicker="Credits"
        accent="journal"
        description="Audit integer credit grants, consumptions, reservations, expirations, refunds, and manual adjustments."
        headerActions={
          full ? (
            <Button size="sm" onClick={() => setAdjustOpen(true)}>
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Adjust credits
            </Button>
          ) : undefined
        }
      />
      {full && (
        <CreditAdjustDialog
          open={adjustOpen}
          onOpenChange={setAdjustOpen}
          onAdjusted={() => {
            void queryClient.invalidateQueries({
              predicate: (query) =>
                query.queryKey[0] === "admin-reports" || query.queryKey[0] === "admin-overview",
            });
          }}
        />
      )}
    </>
  );
}
