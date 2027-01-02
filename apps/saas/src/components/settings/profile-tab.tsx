import { capabilities } from "@sextant/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { ProfileAvatarSettings } from "#/components/profile-avatar-settings";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { SettingsGroup, SettingsRow } from "#/components/ui/settings-layout";
import { Switch } from "#/components/ui/switch";
import { authClient } from "#/lib/auth-client";
import { clearPrivateQueries, privateQueryKey } from "#/lib/private-query";

const analyticsPrefResponseSchema = z.object({
  userId: z.string().nullable(),
  granted: z.boolean(),
  campaign: z.string().nullable(),
});

type GrowthWindow = Window & {
  __sextantGrowth?: { controller?: { account?: (userId: string | null) => Promise<void> } };
};

function formatProviderLabel(providerId: string): string {
  if (providerId === "google") return "Google";
  if (providerId === "github") return "GitHub";
  if (providerId === "credential") return "Email & password";
  return providerId;
}

export function ProfileTab() {
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const user = session?.user;
  const ownerId = user?.id ?? null;

  const [name, setName] = useState(user?.name ?? "");
  const [nameBusy, setNameBusy] = useState(false);
  const [nameMessage, setNameMessage] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);

  const [analyticsBusy, setAnalyticsBusy] = useState(false);
  const [analyticsMessage, setAnalyticsMessage] = useState<string | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [deletionPassword, setDeletionPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

  const linkedAccountsQuery = useQuery({
    queryKey: privateQueryKey("linked-accounts", ownerId ?? undefined),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    retry: false,
    queryFn: async () => {
      const response = await authClient.listAccounts();
      if (response.error || !Array.isArray(response.data)) return null;
      return response.data;
    },
  });

  const analyticsPrefQuery = useQuery({
    queryKey: privateQueryKey("analytics-preferences", ownerId ?? undefined),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/analytics/preferences", { signal });
      if (!response.ok) throw new Error("Could not load privacy preferences");
      return analyticsPrefResponseSchema.parse(await response.json());
    },
  });

  if (!user) return null;

  const linkedAccounts = linkedAccountsQuery.data;
  const hasPasswordCredential =
    !linkedAccounts ||
    linkedAccounts.length === 0 ||
    linkedAccounts.some((account) => account.providerId === "credential");
  const socialProviders = (linkedAccounts ?? [])
    .map((account) => account.providerId)
    .filter((providerId) => providerId !== "credential")
    .map(formatProviderLabel);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setNameBusy(true);
    setNameMessage(null);
    setNameSaved(false);
    try {
      const { error } = await authClient.updateUser({ name: name.trim() });
      if (error) {
        setNameMessage(error.message ?? "Failed to update name");
        return;
      }
      setNameSaved(true);
    } finally {
      setNameBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwBusy(true);
    setPwMessage(null);
    setPwSaved(false);
    try {
      const { error } = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (error) {
        setPwMessage(error.message ?? "Failed to change password");
        return;
      }
      setPwSaved(true);
      setCurrentPassword("");
      setNewPassword("");
    } finally {
      setPwBusy(false);
    }
  }

  async function toggleAnalyticsPreference(nextGranted: boolean) {
    if (!user || analyticsBusy) return;
    setAnalyticsBusy(true);
    setAnalyticsMessage(null);
    setAnalyticsError(null);
    try {
      const response = await fetch("/api/analytics/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          granted: nextGranted,
          campaign: nextGranted ? (analyticsPrefQuery.data?.campaign ?? null) : null,
        }),
      });
      if (!response.ok) throw new Error("Could not save analytics preference");
      await analyticsPrefQuery.refetch();
      if (typeof window !== "undefined") {
        const win = window as GrowthWindow;
        await win.__sextantGrowth?.controller?.account?.(user.id);
      }
      setAnalyticsMessage(
        nextGranted
          ? "Product analytics enabled for your account."
          : "Product analytics disabled for your account.",
      );
    } catch (cause) {
      setAnalyticsError(
        cause instanceof Error ? cause.message : "Could not update analytics preference",
      );
    } finally {
      setAnalyticsBusy(false);
    }
  }

  async function deleteAccount() {
    setDeleteBusy(true);
    setDeleteMessage(null);
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmation: "DELETE",
          ...(deletionPassword ? { password: deletionPassword } : {}),
        }),
      });
      if (!response.ok) {
        const body = await response.json<{ error?: string }>();
        setDeleteMessage(body.error ?? "Account cleanup could not finish. Please retry.");
        setDeleteBusy(false);
        return;
      }
      await clearPrivateQueries(queryClient);
      await authClient.signOut();
      window.location.assign("/");
    } catch {
      setDeleteMessage("Failed to delete account");
      setDeleteBusy(false);
    }
  }

  const analyticsGranted = analyticsPrefQuery.data?.granted === true;
  const connectedLabels =
    linkedAccounts && linkedAccounts.length > 0
      ? Array.from(
          new Set(linkedAccounts.map((account) => formatProviderLabel(account.providerId))),
        )
      : [];

  return (
    <div className="max-w-3xl space-y-6">
      <SettingsGroup title="Account & Profile">
        <SettingsRow
          title="Email"
          description="Primary sign-in address and notification destination."
          control={
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-ink-1 select-text">{user.email}</span>
              <Badge variant={user.emailVerified ? "up" : "default"}>
                {user.emailVerified ? "Verified" : "Unverified"}
              </Badge>
            </div>
          }
        />

        <SettingsRow
          title="Member since"
          description="Date your account was created."
          control={
            <span className="font-mono text-xs text-ink-2 tabular-nums">
              {new Date(user.createdAt).toLocaleDateString()}
            </span>
          }
        />

        {connectedLabels.length > 0 && (
          <SettingsRow
            title="Connected sign-in methods"
            description="Authentication providers linked to your account."
            control={
              <div className="flex flex-wrap items-center gap-1.5">
                {connectedLabels.map((label) => (
                  <Badge key={label} variant="outline">
                    {label}
                  </Badge>
                ))}
              </div>
            }
          />
        )}

        {capabilities.files && (
          <SettingsRow
            title="Avatar"
            description="Private profile image stored in your account files."
          >
            <div className="[&>div]:border-t-0 [&>div]:pt-0">
              <ProfileAvatarSettings />
            </div>
          </SettingsRow>
        )}

        <SettingsRow
          title="Display name"
          description="Shown in your account menu and workspace activity."
          highlight={name.trim() !== (user.name ?? "").trim()}
        >
          <form
            onSubmit={(e) => {
              void saveName(e);
            }}
            className="flex flex-wrap items-end gap-2.5"
          >
            <div className="min-w-52 flex-1 space-y-1.5">
              <Label htmlFor="profile-name" className="text-xs">
                Display name
              </Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameSaved) setNameSaved(false);
                }}
                placeholder="Your name"
                maxLength={64}
                required
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              className="h-9"
              disabled={nameBusy || !name.trim()}
            >
              {nameBusy ? "Saving…" : "Save"}
            </Button>
          </form>
          {nameMessage && <p className="mt-2 text-xs text-down">{nameMessage}</p>}
          {nameSaved && <p className="mt-2 text-xs text-up">Name updated.</p>}
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Security & Privacy">
        <SettingsRow
          title="Password"
          description={
            hasPasswordCredential
              ? "Signs out your other sessions when the password changes."
              : "Manage password credentials for your connected account."
          }
        >
          {hasPasswordCredential ? (
            <form
              onSubmit={(e) => {
                void changePassword(e);
              }}
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password" className="text-xs">
                    Current password
                  </Label>
                  <Input
                    id="current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-password" className="text-xs">
                    New password
                  </Label>
                  <Input
                    id="new-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
              </div>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={pwBusy || !currentPassword || newPassword.length < 8}
              >
                {pwBusy ? "Changing…" : "Change password"}
              </Button>
              {pwMessage && <p className="text-xs text-down">{pwMessage}</p>}
              {pwSaved && <p className="text-xs text-up">Password changed.</p>}
            </form>
          ) : (
            <div className="rounded-lg border border-border bg-panel-2/50 px-3.5 py-3 text-xs leading-relaxed text-ink-2">
              <p>
                You sign in with{" "}
                <span className="font-semibold text-ink-1">
                  {socialProviders.length > 0 ? socialProviders.join(" / ") : "passwordless email"}
                </span>
                , so no password is set on this account yet.
              </p>
              <p className="mt-1.5 text-ink-3">
                Want to add a password fallback? Request a reset link on the{" "}
                <Link
                  to="/forgot-password"
                  className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  password recovery page
                </Link>{" "}
                for <span className="select-text">{user.email}</span>.
              </p>
            </div>
          )}
        </SettingsRow>

        <SettingsRow
          title="Product analytics"
          description="Measure page visits and completed actions without session replay or form input capture. Stored on your account and expires after 90 days."
          badge={
            <Badge variant={analyticsGranted ? "up" : "default"}>
              {analyticsBusy
                ? "Saving…"
                : analyticsPrefQuery.isPending
                  ? "Checking…"
                  : analyticsGranted
                    ? "Allowed"
                    : "Off"}
            </Badge>
          }
          control={
            <Switch
              aria-label={analyticsGranted ? "Turn off analytics" : "Allow analytics"}
              checked={analyticsGranted}
              disabled={analyticsBusy || analyticsPrefQuery.isPending}
              onCheckedChange={(checked) => {
                void toggleAnalyticsPreference(checked);
              }}
            />
          }
        >
          {(analyticsMessage || analyticsError) && (
            <div className="space-y-1">
              {analyticsMessage && <p className="text-xs text-up">{analyticsMessage}</p>}
              {analyticsError && (
                <p role="alert" className="text-xs text-down">
                  {analyticsError}
                </p>
              )}
            </div>
          )}
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title="Danger Zone" className="[&>div:last-child]:border-down/25">
        <SettingsRow
          title="Delete account"
          description="Permanently removes your profile, sessions, API keys, and private files. Anonymized financial records are retained. Cancel active subscriptions and finish pending work first."
          className="border-down/25 bg-down/[0.02]"
          control={
            !confirmDelete ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete account
              </Button>
            ) : undefined
          }
        >
          {(confirmDelete || deleteMessage) && (
            <div className="space-y-3">
              {confirmDelete && (
                <>
                  {hasPasswordCredential ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="deletion-password" className="text-xs">
                        Current password (or sign in again within five minutes)
                      </Label>
                      <Input
                        id="deletion-password"
                        type="password"
                        autoComplete="current-password"
                        value={deletionPassword}
                        onChange={(event) => setDeletionPassword(event.target.value)}
                      />
                    </div>
                  ) : (
                    <p className="rounded-lg border border-border bg-panel-2/50 px-3.5 py-2.5 text-xs text-ink-2">
                      Passwordless / OAuth account detected: deletion requires an active session
                      signed in within the last five minutes. If prompted, sign out and sign back in
                      first.
                    </p>
                  )}
                  <p className="text-xs text-ink-3">
                    Cleanup may need another attempt. Once it starts, new paid work and uploads are
                    blocked.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        void deleteAccount();
                      }}
                      disabled={deleteBusy}
                    >
                      {deleteBusy ? "Deleting…" : "Yes, delete my account"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDelete(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                </>
              )}
              {deleteMessage && (
                <p role="alert" className="text-xs text-down">
                  {deleteMessage}
                </p>
              )}
            </div>
          )}
        </SettingsRow>
      </SettingsGroup>
    </div>
  );
}
