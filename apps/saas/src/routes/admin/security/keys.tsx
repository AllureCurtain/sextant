import { createFileRoute } from "@tanstack/react-router";
import { ShieldAlert } from "lucide-react";
import { AdminAccess } from "#/components/admin-reports";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { adminProfile } from "#/lib/admin-contract";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/admin/security/keys")({
  component: AdminSecurityKeysRoute,
});

function AdminSecurityKeysRoute() {
  const { data: session, isPending } = useSessionQuery();
  const full = adminProfile(session?.user.role) === "admin";

  if (isPending) {
    return (
      <div className="glass-surface rounded-[22px] p-8 text-sm text-ink-3" role="status">
        Loading key controls…
      </div>
    );
  }

  if (!full) {
    return (
      <Card className="glass-surface rounded-[22px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-down" aria-hidden="true" />
            Administrator access required
          </CardTitle>
          <CardDescription>
            Creating or revoking scoped machine keys requires a full administrator session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-2">
            Restricted operator profiles can inspect assigned reports but cannot manage admin keys.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="min-w-0 space-y-2">
      <p className="label-caps text-coral-600 dark:text-coral-500">Governance</p>
      <AdminAccess />
    </div>
  );
}
