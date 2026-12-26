import { capabilities } from "@sextant/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldCheck, Trash2, TriangleAlert, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { ProfileAvatarSettings } from "#/components/profile-avatar-settings";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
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

  return (
    <div className="mt-6 space-y-6">
      <Card className="glass-surface">
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your account details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="label-caps text-ink-3">Email</dt>
              <dd className="mt-1.5 flex flex-wrap items-center gap-2 text-ink-1">
                {user.email}
                {user.emailVerified ? (
                  <span className="rounded-full bg-coral-100 px-2.5 py-0.5 text-xs font-semibold text-coral-600 dark:text-coral-500">
                    Verified
                  </span>
                ) : (
                  <span className="rounded-full bg-panel-2 px-2.5 py-0.5 text-xs font-medium text-ink-3">
                    Unverified
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="label-caps text-ink-3">Member since</dt>
              <dd className="mt-1.5 text-ink-1">{new Date(user.createdAt).toLocaleDateString()}</dd>
            </div>
            {linkedAccounts && linkedAccounts.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="label-caps text-ink-3">Connected sign-in methods</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {Array.from(
                    new Set(
                      linkedAccounts.map((account) => formatProviderLabel(account.providerId)),
                    ),
                  ).map((label) => (
                    <span
                      key={label}
                      className="rounded-full bg-panel-2 px-2.5 py-0.5 text-xs font-medium text-ink-2 ring-1 ring-border"
                    >
                      {label}
                    </span>
                  ))}
                </dd>
              </div>
            )}
          </dl>

          {capabilities.files && <ProfileAvatarSettings />}

          <form
            onSubmit={(e) => {
              void saveName(e);
            }}
            className="flex flex-wrap items-end gap-3 border-t border-border pt-5"
          >
            <div className="min-w-52 flex-1 space-y-1.5">
              <Label htmlFor="profile-name">Display name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                maxLength={64}
                required
              />
            </div>
            <Button type="submit" variant="primary" disabled={nameBusy || !name.trim()}>
              <UserRound className="h-4 w-4" />
              {nameBusy ? "Saving…" : "Save"}
            </Button>
          </form>
          {nameMessage && <p className="text-sm text-down">{nameMessage}</p>}
          {nameSaved && <p className="text-sm text-up">Name updated.</p>}
        </CardContent>
      </Card>

      <Card className="glass-surface">
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <CardDescription>
            {hasPasswordCredential
              ? "Signs out your other sessions when the password changes."
              : "Manage password credentials for your connected account."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {hasPasswordCredential ? (
            <form
              onSubmit={(e) => {
                void changePassword(e);
              }}
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="current-password">Current password</Label>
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
                  <Label htmlFor="new-password">New password</Label>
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
                disabled={pwBusy || !currentPassword || newPassword.length < 8}
              >
                {pwBusy ? "Changing…" : "Change password"}
              </Button>
              {pwMessage && <p className="text-sm text-down">{pwMessage}</p>}
              {pwSaved && <p className="text-sm text-up">Password changed.</p>}
            </form>
          ) : (
            <div className="rounded-2xl border border-border bg-panel-2/50 p-4 text-sm text-ink-2">
              <p>
                You sign in with{" "}
                <span className="font-semibold text-ink-1">
                  {socialProviders.length > 0 ? socialProviders.join(" / ") : "passwordless email"}
                </span>
                , so no password is set on this account yet.
              </p>
              <p className="mt-2 text-xs text-ink-3">
                Want to add a password fallback? Request a reset link on the{" "}
                <Link
                  to="/forgot-password"
                  className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  password recovery page
                </Link>{" "}
                for {user.email}.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="glass-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-coral-500" />
            Privacy &amp; analytics
          </CardTitle>
          <CardDescription>
            Control optional product analytics. We measure visits and completed actions without
            session replay or form input capture.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-panel-2/45 p-4">
            <div>
              <p className="text-sm font-semibold text-ink-1">
                Product analytics:{" "}
                <span className={analyticsGranted ? "text-up" : "text-ink-3"}>
                  {analyticsPrefQuery.isPending
                    ? "Checking…"
                    : analyticsGranted
                      ? "Allowed"
                      : "Off"}
                </span>
              </p>
              <p className="mt-1 text-xs text-ink-3">
                Preference is stored on your account and expires automatically after 90 days.
              </p>
            </div>
            <Button
              type="button"
              variant={analyticsGranted ? "outline" : "primary"}
              size="sm"
              disabled={analyticsBusy || analyticsPrefQuery.isPending}
              onClick={() => void toggleAnalyticsPreference(!analyticsGranted)}
            >
              {analyticsBusy
                ? "Saving…"
                : analyticsGranted
                  ? "Turn off analytics"
                  : "Allow analytics"}
            </Button>
          </div>
          {analyticsMessage && <p className="text-sm text-up">{analyticsMessage}</p>}
          {analyticsError && (
            <p role="alert" className="text-sm text-down">
              {analyticsError}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="glass-surface border-down/35">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-down">
            <TriangleAlert className="h-4 w-4" /> Danger zone
          </CardTitle>
          <CardDescription>
            Deleting your account permanently removes your profile, sessions, keys and files.
            Financial records are retained without an account link. Finish subscriptions and pending
            work first.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!confirmDelete ? (
            <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="h-4 w-4" /> Delete account
            </Button>
          ) : (
            <div className="space-y-3">
              {hasPasswordCredential ? (
                <>
                  <Label htmlFor="deletion-password">
                    Current password (or sign in again within five minutes)
                  </Label>
                  <Input
                    id="deletion-password"
                    type="password"
                    autoComplete="current-password"
                    value={deletionPassword}
                    onChange={(event) => setDeletionPassword(event.target.value)}
                  />
                </>
              ) : (
                <p className="rounded-xl border border-border bg-panel-2/50 px-3.5 py-2.5 text-xs text-ink-2">
                  Passwordless / OAuth account detected: deletion requires an active session signed
                  in within the last five minutes. If prompted, sign out and sign back in first.
                </p>
              )}
              <p className="text-sm text-ink-3">
                Cleanup may need another attempt. Once it starts, new paid work and uploads are
                blocked.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button
                  variant="destructive"
                  onClick={() => {
                    void deleteAccount();
                  }}
                  disabled={deleteBusy}
                >
                  {deleteBusy ? "Deleting…" : "Yes, delete my account"}
                </Button>
                <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
          {deleteMessage && <p className="text-sm text-down">{deleteMessage}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
