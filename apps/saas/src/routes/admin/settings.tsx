import { capabilities, type Capability } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { AlertCircle, RefreshCw, RotateCcw, Save, ShieldAlert, Terminal } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AdminPageHeader, type AdminHeaderBadge } from "#/components/admin/admin-header";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { TriModeCodeWell } from "#/components/ui/code-well";
import { Input } from "#/components/ui/input";
import { Skeleton } from "#/components/ui/skeleton";
import { Switch } from "#/components/ui/switch";
import {
  adminProfile,
  appSettingDefaults,
  appSettingHighRiskKeys,
  appSettingKeys,
  type AppSettingKey,
  type AppSettingRecord,
} from "#/lib/admin-contract";
import { useAdminSettings, useSessionQuery } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettingsRoute,
});

interface SettingsDraftState {
  announcement_banner: { enabled: boolean; text: string; href: string };
  maintenance_mode: { enabled: boolean; message: string };
  registration_open: { enabled: boolean };
  welcome_credits_enabled: { enabled: boolean };
  welcome_credits_amount: { amount: string };
  welcome_credits_daily_cap: { cap: string };
}

const SETTING_TITLES: Record<AppSettingKey, string> = {
  announcement_banner: "Announcement banner",
  maintenance_mode: "Maintenance mode",
  registration_open: "User registration",
  welcome_credits_enabled: "Welcome credits",
  welcome_credits_amount: "Welcome credits amount",
  welcome_credits_daily_cap: "Welcome credits daily cap",
};

const CREDIT_SETTING_KEYS = new Set<AppSettingKey>([
  "welcome_credits_enabled",
  "welcome_credits_amount",
  "welcome_credits_daily_cap",
]);

const VISIBLE_SETTING_KEYS: AppSettingKey[] = capabilities.credits
  ? [...appSettingKeys]
  : appSettingKeys.filter((key) => !CREDIT_SETTING_KEYS.has(key));

const CAPABILITY_METADATA: Array<{ key: Capability; title: string; description: string }> = [
  {
    key: "billing",
    title: "Billing & checkout",
    description: "Orders, subscriptions, checkout links, and payment webhooks.",
  },
  {
    key: "credits",
    title: "Credits ledger",
    description: "Integer credit balances, expiring lots, usage events, and redemptions.",
  },
  {
    key: "apiKeys",
    title: "User API keys",
    description: "Customer-scoped bearer keys and user MCP access.",
  },
  {
    key: "files",
    title: "Private files",
    description: "Cloudflare R2 uploads, avatars, and orphan cleanup sweeps.",
  },
  {
    key: "ai",
    title: "AI workloads",
    description: "Durable generation tasks, streaming chat, and media tools.",
  },
  {
    key: "cache",
    title: "Edge KV cache",
    description: "Key-value cache endpoints backed by Cloudflare KV.",
  },
  {
    key: "newsletter",
    title: "Newsletter sync",
    description: "Subscriber opt-in forms and asynchronous provider sync jobs.",
  },
];

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function buildDraftsFromRecords(records: readonly AppSettingRecord[]): SettingsDraftState {
  const map = new Map<AppSettingKey, unknown>();
  for (const key of appSettingKeys) {
    map.set(key, appSettingDefaults[key].value);
  }
  for (const record of records) {
    map.set(record.key, record.value);
  }

  const banner = asRecord(map.get("announcement_banner"));
  const maintenance = asRecord(map.get("maintenance_mode"));
  const registration = asRecord(map.get("registration_open"));
  const welcomeEnabled = asRecord(map.get("welcome_credits_enabled"));
  const welcomeAmount = asRecord(map.get("welcome_credits_amount"));
  const welcomeCap = asRecord(map.get("welcome_credits_daily_cap"));

  return {
    announcement_banner: {
      enabled: Boolean(banner.enabled),
      text: typeof banner.text === "string" ? banner.text : "",
      href: typeof banner.href === "string" ? banner.href : "",
    },
    maintenance_mode: {
      enabled: Boolean(maintenance.enabled),
      message: typeof maintenance.message === "string" ? maintenance.message : "",
    },
    registration_open: {
      enabled: Boolean(registration.enabled),
    },
    welcome_credits_enabled: {
      enabled: Boolean(welcomeEnabled.enabled),
    },
    welcome_credits_amount: {
      amount: typeof welcomeAmount.amount === "number" ? String(welcomeAmount.amount) : "10",
    },
    welcome_credits_daily_cap: {
      cap: typeof welcomeCap.cap === "number" ? String(welcomeCap.cap) : "100000",
    },
  };
}

function normalizeForApi(
  key: AppSettingKey,
  drafts: SettingsDraftState,
): { ok: true; value: unknown } | { ok: false; error: string } {
  switch (key) {
    case "announcement_banner": {
      const trimmedHref = drafts.announcement_banner.href.trim();
      return {
        ok: true,
        value: {
          enabled: drafts.announcement_banner.enabled,
          text: drafts.announcement_banner.text.trim(),
          href: trimmedHref.length > 0 ? trimmedHref : null,
        },
      };
    }
    case "maintenance_mode":
      return {
        ok: true,
        value: {
          enabled: drafts.maintenance_mode.enabled,
          message: drafts.maintenance_mode.message.trim(),
        },
      };
    case "registration_open":
      return { ok: true, value: { enabled: drafts.registration_open.enabled } };
    case "welcome_credits_enabled":
      return { ok: true, value: { enabled: drafts.welcome_credits_enabled.enabled } };
    case "welcome_credits_amount": {
      const raw = drafts.welcome_credits_amount.amount.trim();
      const parsed = raw === "" ? NaN : Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10_000) {
        return {
          ok: false,
          error: "Welcome credits amount must be an integer between 0 and 10,000.",
        };
      }
      return { ok: true, value: { amount: parsed } };
    }
    case "welcome_credits_daily_cap": {
      const raw = drafts.welcome_credits_daily_cap.cap.trim();
      const parsed = raw === "" ? NaN : Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1_000_000) {
        return {
          ok: false,
          error: "Welcome credits daily cap must be an integer between 0 and 1,000,000.",
        };
      }
      return { ok: true, value: { cap: parsed } };
    }
  }
}

function normalizeServerValue(key: AppSettingKey, raw: unknown): unknown {
  const obj = asRecord(raw);
  switch (key) {
    case "announcement_banner": {
      const href = typeof obj.href === "string" ? obj.href.trim() : "";
      return {
        enabled: Boolean(obj.enabled),
        text: typeof obj.text === "string" ? obj.text.trim() : "",
        href: href.length > 0 ? href : null,
      };
    }
    case "maintenance_mode":
      return {
        enabled: Boolean(obj.enabled),
        message: typeof obj.message === "string" ? obj.message.trim() : "",
      };
    case "registration_open":
      return { enabled: Boolean(obj.enabled) };
    case "welcome_credits_enabled":
      return { enabled: Boolean(obj.enabled) };
    case "welcome_credits_amount":
      return { amount: typeof obj.amount === "number" ? obj.amount : 10 };
    case "welcome_credits_daily_cap":
      return { cap: typeof obj.cap === "number" ? obj.cap : 100_000 };
  }
}

function formatTimestamp(ms: number | null): string {
  if (ms === null) return "Default value";
  return new Date(ms).toLocaleString("en-US");
}

function buildSettingsSnippets() {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const rest = [
    `curl -sS "${origin}/api/admin/settings" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Accept: application/json"`,
  ].join("\n");

  const cli = `pnpm admin settings list`;

  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_settings_list",
        arguments: {},
      },
    },
    null,
    2,
  );
  const mcp = [
    `curl -sS -X POST "${origin}/api/admin/mcp" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${mcpBody}'`,
  ].join("\n");

  return { rest, cli, mcp };
}

function AdminSettingsRoute() {
  const parentContext = useRouteContext({ from: "/admin" });
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = useSessionQuery();

  const role = session?.user.role ?? parentContext.role;
  const full = adminProfile(role) === "admin";

  const query = useAdminSettings(full);
  const settings = useMemo(() => {
    const incoming = query.data?.settings ?? [];
    const byKey = new Map(incoming.map((item) => [item.key, item]));
    return VISIBLE_SETTING_KEYS.map(
      (key): AppSettingRecord =>
        byKey.get(key) ?? {
          key,
          value: appSettingDefaults[key].value,
          version: 0,
          description: appSettingDefaults[key].description,
          updatedBy: null,
          updatedAt: null,
          riskTier: appSettingHighRiskKeys.has(key) ? "L3" : "L2",
        },
    );
  }, [query.data?.settings]);

  const recordsByKey = useMemo(
    () => new Map<AppSettingKey, AppSettingRecord>(settings.map((item) => [item.key, item])),
    [settings],
  );

  const [drafts, setDrafts] = useState<SettingsDraftState>(() => buildDraftsFromRecords([]));
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);
  const [showCodeWell, setShowCodeWell] = useState(false);

  const serverSignature = useMemo(
    () => (query.data?.settings ? JSON.stringify(query.data.settings) : ""),
    [query.data?.settings],
  );
  const lastSyncedSignatureRef = useRef("");

  useEffect(() => {
    if (query.data?.settings && serverSignature !== lastSyncedSignatureRef.current) {
      lastSyncedSignatureRef.current = serverSignature;
      setDrafts(buildDraftsFromRecords(query.data.settings));
    }
  }, [query.data?.settings, serverSignature]);

  const dirtyKeys = useMemo(() => {
    if (!query.data?.settings) return [] as AppSettingKey[];
    return VISIBLE_SETTING_KEYS.filter((key) => {
      const record = recordsByKey.get(key);
      if (!record) return false;
      const normalizedDraft = normalizeForApi(key, drafts);
      if (!normalizedDraft.ok) return true;
      const normalizedServer = normalizeServerValue(key, record.value);
      return JSON.stringify(normalizedDraft.value) !== JSON.stringify(normalizedServer);
    });
  }, [drafts, query.data?.settings, recordsByKey]);

  const dirtyKeySet = useMemo(() => new Set(dirtyKeys), [dirtyKeys]);
  const codeSnippets = useMemo(() => buildSettingsSnippets(), []);

  function handleResetDrafts() {
    if (query.data?.settings) {
      setDrafts(buildDraftsFromRecords(query.data.settings));
    }
    setReason("");
    setSaveError(null);
    setConflictError(null);
  }

  async function handleReloadLatest() {
    setConflictError(null);
    setSaveError(null);
    const result = await query.refetch();
    if (result.data?.settings) {
      lastSyncedSignatureRef.current = JSON.stringify(result.data.settings);
      setDrafts(buildDraftsFromRecords(result.data.settings));
    }
    toast.success("Reloaded latest setting versions.");
  }

  async function handleSaveChanges() {
    if (saving || dirtyKeys.length === 0) return;
    setSaveError(null);
    setConflictError(null);

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setSaveError("Provide a change reason before saving.");
      return;
    }

    const updates: Array<{ key: AppSettingKey; value: unknown; expectedVersion: number }> = [];
    for (const key of dirtyKeys) {
      const normalized = normalizeForApi(key, drafts);
      if (!normalized.ok) {
        setSaveError(normalized.error);
        return;
      }
      const record = recordsByKey.get(key);
      updates.push({
        key,
        value: normalized.value,
        expectedVersion: record?.version ?? 0,
      });
    }

    setSaving(true);
    let savedCount = 0;
    try {
      for (const update of updates) {
        const response = await fetch(`/api/admin/settings/${encodeURIComponent(update.key)}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({
            value: update.value,
            expectedVersion: update.expectedVersion,
            reason: trimmedReason,
          }),
        });
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        if (response.status === 409) {
          setConflictError(
            `Version conflict while saving "${update.key}". Another operator updated this setting after you loaded the page. Reload the latest versions before retrying.`,
          );
          if (savedCount > 0) {
            await refreshPrivateQuery(queryClient, "admin-settings", ownerId);
          }
          return;
        }
        if (!response.ok) {
          throw new Error(body.error ?? `Failed to save ${update.key} (${response.status})`);
        }
        savedCount += 1;
      }

      setReason("");
      await refreshPrivateQuery(queryClient, "admin-settings", ownerId);
      toast.success(
        `Saved ${savedCount} ${savedCount === 1 ? "setting" : "settings"} with audit attribution.`,
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save settings.");
      if (savedCount > 0) {
        await refreshPrivateQuery(queryClient, "admin-settings", ownerId);
      }
    } finally {
      setSaving(false);
    }
  }

  if (sessionPending && !parentContext.role) {
    return (
      <div className="glass-surface rounded-[22px] p-8 text-sm text-ink-3">
        Loading system settings…
      </div>
    );
  }

  if (!full) {
    return (
      <Card className="glass-surface rounded-[22px]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-down" aria-hidden="true" />
            Forbidden
          </CardTitle>
          <CardDescription>
            Editing runtime system settings requires a full administrator session.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-ink-2">
            Restricted operator profiles cannot read or modify runtime business controls.
          </p>
        </CardContent>
      </Card>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [
    { label: `${VISIBLE_SETTING_KEYS.length} controls`, tone: "brass" },
  ];
  if (dirtyKeys.length > 0) {
    headerBadges.push({ label: `${dirtyKeys.length} modified`, tone: "warn" });
  }

  return (
    <div className="min-w-0 space-y-6">
      <AdminPageHeader
        kicker="Governance"
        title="System settings"
        accent="runtime controls"
        description="Adjust allowlisted operational flags with optimistic version checks and audited reasons. Secrets and credentials are never managed here."
        badges={headerBadges}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant={showCodeWell ? "primary" : "outline"}
              size="sm"
              className="h-9"
              aria-expanded={showCodeWell}
              onClick={() => setShowCodeWell((prev) => !prev)}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API / CLI / MCP</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              aria-label="Refresh"
              disabled={query.isFetching}
              onClick={() => void query.refetch()}
            >
              <RefreshCw
                className={cn("h-3.5 w-3.5", query.isFetching && "motion-safe:animate-spin")}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        }
      />

      {showCodeWell && (
        <TriModeCodeWell
          title="System settings · read command"
          rest={codeSnippets.rest}
          cli={codeSnippets.cli}
          mcp={codeSnippets.mcp}
        />
      )}

      {conflictError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-down/30 bg-down/10 px-4 py-3.5 text-sm text-down"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{conflictError}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void handleReloadLatest()}
          >
            Reload latest
          </Button>
        </div>
      )}

      {query.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-down/30 bg-down/10 px-4 py-3.5 text-sm text-down"
        >
          <span>Could not load runtime settings. Refresh to try again.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {query.isPending ? (
        <div className="grid gap-4 md:grid-cols-2">
          {VISIBLE_SETTING_KEYS.map((key) => (
            <Card key={key} className="glass-surface">
              <CardHeader>
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-64" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <section aria-label="Allowlisted runtime settings" className="grid gap-4 md:grid-cols-2">
          {settings.map((record) => {
            const isDirty = dirtyKeySet.has(record.key);
            return (
              <Card
                key={record.key}
                className={cn(
                  "glass-surface flex flex-col justify-between",
                  isDirty && "border-coral-500/45",
                )}
              >
                <CardHeader className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle>{SETTING_TITLES[record.key]}</CardTitle>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={record.riskTier === "L3" ? "warn" : "brass"}>
                        {record.riskTier}
                      </Badge>
                      <Badge variant="outline" className="font-mono tabular-nums">
                        v{record.version}
                      </Badge>
                      {isDirty && <Badge variant="warn">Modified</Badge>}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="default" className="font-mono text-[11px]">
                      {record.key}
                    </Badge>
                    <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                      Updated: {formatTimestamp(record.updatedAt)}
                    </span>
                  </div>
                  <CardDescription>
                    {record.description ?? appSettingDefaults[record.key].description}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-3">
                  {record.key === "announcement_banner" && (
                    <>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/40 px-3.5 py-2.5">
                        <span className="text-sm font-medium text-ink-1">Banner enabled</span>
                        <Switch
                          aria-label="Enable announcement banner"
                          checked={drafts.announcement_banner.enabled}
                          disabled={saving}
                          onCheckedChange={(checked) =>
                            setDrafts((prev) => ({
                              ...prev,
                              announcement_banner: {
                                ...prev.announcement_banner,
                                enabled: checked,
                              },
                            }))
                          }
                        />
                      </div>
                      <Input
                        aria-label="Banner text"
                        value={drafts.announcement_banner.text}
                        maxLength={240}
                        placeholder="Announcement message shown across the site…"
                        disabled={saving}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            announcement_banner: {
                              ...prev.announcement_banner,
                              text: event.target.value,
                            },
                          }))
                        }
                      />
                      <Input
                        aria-label="Banner link (optional)"
                        value={drafts.announcement_banner.href}
                        maxLength={240}
                        placeholder="Optional link URL (e.g. /changelog)"
                        disabled={saving}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            announcement_banner: {
                              ...prev.announcement_banner,
                              href: event.target.value,
                            },
                          }))
                        }
                      />
                    </>
                  )}

                  {record.key === "maintenance_mode" && (
                    <>
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/40 px-3.5 py-2.5">
                        <span className="text-sm font-medium text-ink-1">Maintenance active</span>
                        <Switch
                          aria-label="Enable maintenance mode"
                          checked={drafts.maintenance_mode.enabled}
                          disabled={saving}
                          onCheckedChange={(checked) =>
                            setDrafts((prev) => ({
                              ...prev,
                              maintenance_mode: { ...prev.maintenance_mode, enabled: checked },
                            }))
                          }
                        />
                      </div>
                      <Input
                        aria-label="Maintenance message"
                        value={drafts.maintenance_mode.message}
                        maxLength={240}
                        placeholder="Scheduled maintenance window notice…"
                        disabled={saving}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            maintenance_mode: {
                              ...prev.maintenance_mode,
                              message: event.target.value,
                            },
                          }))
                        }
                      />
                    </>
                  )}

                  {record.key === "registration_open" && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/40 px-3.5 py-2.5">
                      <span className="text-sm font-medium text-ink-1">
                        Accept new account signups
                      </span>
                      <Switch
                        aria-label="Open user registration"
                        checked={drafts.registration_open.enabled}
                        disabled={saving}
                        onCheckedChange={(checked) =>
                          setDrafts((prev) => ({
                            ...prev,
                            registration_open: { enabled: checked },
                          }))
                        }
                      />
                    </div>
                  )}

                  {record.key === "welcome_credits_enabled" && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-panel-2/40 px-3.5 py-2.5">
                      <span className="text-sm font-medium text-ink-1">
                        Grant welcome credits on signup
                      </span>
                      <Switch
                        aria-label="Enable welcome credits"
                        checked={drafts.welcome_credits_enabled.enabled}
                        disabled={saving}
                        onCheckedChange={(checked) =>
                          setDrafts((prev) => ({
                            ...prev,
                            welcome_credits_enabled: { enabled: checked },
                          }))
                        }
                      />
                    </div>
                  )}

                  {record.key === "welcome_credits_amount" && (
                    <div className="space-y-1.5">
                      <Input
                        type="number"
                        aria-label="Welcome credits amount"
                        min={0}
                        max={10_000}
                        step={1}
                        className="font-mono tabular-nums"
                        value={drafts.welcome_credits_amount.amount}
                        disabled={saving}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            welcome_credits_amount: { amount: event.target.value },
                          }))
                        }
                      />
                      <p className="font-mono text-[11px] text-ink-3 tabular-nums">
                        Integer units (0 – 10,000)
                      </p>
                    </div>
                  )}

                  {record.key === "welcome_credits_daily_cap" && (
                    <div className="space-y-1.5">
                      <Input
                        type="number"
                        aria-label="Welcome credits daily cap"
                        min={0}
                        max={1_000_000}
                        step={1}
                        className="font-mono tabular-nums"
                        value={drafts.welcome_credits_daily_cap.cap}
                        disabled={saving}
                        onChange={(event) =>
                          setDrafts((prev) => ({
                            ...prev,
                            welcome_credits_daily_cap: { cap: event.target.value },
                          }))
                        }
                      />
                      <p className="font-mono text-[11px] text-ink-3 tabular-nums">
                        Rolling daily ceiling (0 – 1,000,000)
                      </p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      {dirtyKeys.length > 0 && (
        <section
          aria-label="Save pending setting changes"
          className="glass-surface sticky bottom-4 z-20 space-y-3 rounded-[22px] border-coral-500/35 p-4 shadow-md sm:p-5"
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant="warn" className="font-mono tabular-nums">
                {dirtyKeys.length} {dirtyKeys.length === 1 ? "setting" : "settings"} modified
              </Badge>
            </div>

            <div className="min-w-0 flex-1">
              <Input
                aria-label="Change reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  if (saveError) setSaveError(null);
                }}
                placeholder="Explain why this setting is changing…"
                maxLength={240}
                disabled={saving}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={handleResetDrafts}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={() => void handleSaveChanges()}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? "Saving…" : "Save changes"}</span>
              </Button>
            </div>
          </div>

          {saveError && (
            <p role="alert" className="text-sm text-down">
              {saveError}
            </p>
          )}
        </section>
      )}

      <section aria-label="Deployment capabilities" className="space-y-4 pt-2">
        <div className="space-y-1">
          <p className="label-caps text-coral-600 dark:text-coral-500">Build-time configuration</p>
          <h2 className="display-type text-xl font-bold text-ink-1">Deployment capabilities</h2>
          <p className="text-sm text-ink-2">
            Read-only build-time feature flags compiled from{" "}
            <code className="font-mono text-xs text-ink-1">@sextant/site-config</code>. Redeploy to
            toggle these modules.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {CAPABILITY_METADATA.map((item) => {
            const enabled = capabilities[item.key];
            return (
              <Card key={item.key} className="glass-surface">
                <CardHeader className="space-y-2 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-sm">{item.title}</CardTitle>
                    <Badge variant={enabled ? "up" : "default"}>
                      {enabled ? "Enabled" : "Disabled"}
                    </Badge>
                  </div>
                  <code className="font-mono text-[11px] text-ink-3">{item.key}</code>
                  <CardDescription className="text-xs">{item.description}</CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
