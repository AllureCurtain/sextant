import { capabilities } from "@sextant/site-config";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "#/components/app-shell";
import { ApiKeysTab } from "#/components/settings/api-keys-tab";
import { FilesTab } from "#/components/settings/files-tab";
import { ProfileTab } from "#/components/settings/profile-tab";
import { UsageTab } from "#/components/settings/usage-tab";
import { authClient } from "#/lib/auth-client";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: SettingsTab } => ({
    tab: TABS.some((tab) => tab.key === search.tab) ? (search.tab as SettingsTab) : undefined,
  }),
  component: SettingsPage,
});

type SettingsTab = "profile" | "api-keys" | "files" | "usage";

const TABS = (
  [
    { key: "profile", label: "Profile" },
    { key: "api-keys", label: "API Keys" },
    { key: "files", label: "Files" },
    { key: "usage", label: "Usage" },
  ] as { key: SettingsTab; label: string }[]
).filter(
  (tab) =>
    tab.key === "profile" ||
    (tab.key === "api-keys"
      ? capabilities.apiKeys
      : tab.key === "files"
        ? capabilities.files
        : capabilities.credits),
);

function SettingsPage() {
  const navigate = useNavigate();
  const { data: session, isPending } = authClient.useSession();
  const { tab = "profile" } = Route.useSearch();

  useEffect(() => {
    if (!isPending && !session) void navigate({ to: "/login" });
  }, [isPending, session, navigate]);

  if (isPending || !session) {
    return <main className="mx-auto max-w-3xl px-4 py-24 text-center text-ink-3">Loading…</main>;
  }

  return (
    <AppShell active="settings" title="Settings" email={session.user.email}>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="display-type text-2xl font-bold text-ink-1">Settings</h1>
          <p className="mt-1 text-sm text-ink-3">Manage your account and enabled services.</p>
        </div>
      </div>

      <div className="mt-6 border-b border-border" role="tablist" aria-label="Settings sections">
        <div className="-mb-px flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() =>
                void navigate({ to: "/settings", search: { tab: t.key }, replace: true })
              }
              className={cn(
                "cursor-pointer rounded-t-xl border-b-2 px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-colors",
                tab === t.key
                  ? "border-coral-500 text-ink-1"
                  : "border-transparent text-ink-3 hover:border-border-strong hover:text-ink-1",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "profile" && <ProfileTab />}
      {tab === "api-keys" && <ApiKeysTab />}
      {tab === "files" && <FilesTab />}
      {tab === "usage" && <UsageTab />}
    </AppShell>
  );
}
