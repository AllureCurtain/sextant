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
      <header className="mb-5 select-none">
        <h1 className="text-xl font-semibold tracking-tight text-ink-1">Settings</h1>
        <p className="mt-0.5 text-[13px] leading-relaxed text-ink-3">
          Manage your account and enabled services.
        </p>
      </header>

      <div className="border-b border-border" role="tablist" aria-label="Settings sections">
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
                "cursor-pointer border-b-2 px-3.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 select-none focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:outline-none",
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

      <div className={cn("mt-5 min-w-0", tab === "profile" ? "max-w-3xl" : "max-w-4xl")}>
        {tab === "profile" && <ProfileTab />}
        {tab === "api-keys" && <ApiKeysTab />}
        {tab === "files" && <FilesTab />}
        {tab === "usage" && <UsageTab />}
      </div>
    </AppShell>
  );
}
