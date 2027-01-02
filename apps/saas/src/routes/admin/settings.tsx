import { capabilities, type Capability } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AdminPageHeader, type AdminHeaderBadge } from "#/components/admin/admin-header";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Delayed } from "#/components/ui/delayed";
import { Input } from "#/components/ui/input";
import {
  SettingsCommitBar,
  SettingsDisclosure,
  SettingsGroup,
  SettingsRow,
} from "#/components/ui/settings-layout";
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

const ENABLED_CAPABILITY_COUNT = CAPABILITY_METADATA.filter(
  (item) => capabilities[item.key],
).length;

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

function fallbackSettingRecord(key: AppSettingKey): AppSettingRecord {
  return {
    key,
    value: appSettingDefaults[key].value,
    version: 0,
    description: appSettingDefaults[key].description,
    updatedBy: null,
    updatedAt: null,
    riskTier: appSettingHighRiskKeys.has(key) ? "L3" : "L2",
  };
}

function renderSettingBadge(record: AppSettingRecord) {
  return record.riskTier === "L3" ? <Badge variant="needs">L3 approval</Badge> : undefined;
}

function renderSettingMeta(record: AppSettingRecord) {
  return (
    <>
      <span className="font-mono tabular-nums select-text">{`v${record.version}`}</span>
      <span aria-hidden="true" className="select-none">
        ·
      </span>
      <span className="font-mono tabular-nums">Updated: {formatTimestamp(record.updatedAt)}</span>
    </>
  );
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
      (key): AppSettingRecord => byKey.get(key) ?? fallbackSettingRecord(key),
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

  const dirtyKeys = useMemo<AppSettingKey[]>(() => {
    if (!query.data?.settings) return [];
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
  const l3DirtyCount = useMemo(
    () => dirtyKeys.filter((k) => recordsByKey.get(k)?.riskTier === "L3").length,
    [dirtyKeys, recordsByKey],
  );
  const codeSnippets = useMemo(() => buildSettingsSnippets(), []);

  function getRecord(key: AppSettingKey): AppSettingRecord {
    return recordsByKey.get(key) ?? fallbackSettingRecord(key);
  }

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
      <Delayed delayMs={150}>
        <div className="max-w-3xl">
          <Card>
            <CardContent className="p-5 text-sm text-ink-3">Loading system settings…</CardContent>
          </Card>
        </div>
      </Delayed>
    );
  }

  if (!full) {
    return (
      <div className="max-w-3xl">
        <Card>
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
      </div>
    );
  }

  const headerBadges: AdminHeaderBadge[] = [
    { label: `${VISIBLE_SETTING_KEYS.length} controls`, tone: "brass" },
  ];
  if (dirtyKeys.length > 0) {
    headerBadges.push({ label: `${dirtyKeys.length} modified`, tone: "warn" });
  }

  const registrationRecord = getRecord("registration_open");
  const maintenanceRecord = getRecord("maintenance_mode");
  const bannerRecord = getRecord("announcement_banner");
  const welcomeEnabledRecord = getRecord("welcome_credits_enabled");
  const welcomeAmountRecord = getRecord("welcome_credits_amount");
  const welcomeCapRecord = getRecord("welcome_credits_daily_cap");

  const showMaintenanceMessage =
    drafts.maintenance_mode.enabled || drafts.maintenance_mode.message.trim().length > 0;
  const showBannerFields =
    drafts.announcement_banner.enabled ||
    drafts.announcement_banner.text.trim().length > 0 ||
    drafts.announcement_banner.href.trim().length > 0;

  return (
    <div className="min-w-0 max-w-3xl space-y-6">
      <AdminPageHeader
        title="System settings"
        description="Adjust allowlisted operational flags with optimistic version checks and audited reasons."
        badges={headerBadges}
        codeWell={{
          title: "System settings · read command",
          rest: codeSnippets.rest,
          cli: codeSnippets.cli,
          mcp: codeSnippets.mcp,
        }}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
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
        }
      />

      {conflictError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-down/30 bg-down/10 px-4 py-3 text-sm text-down"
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
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-down/30 bg-down/10 px-4 py-3 text-sm text-down"
        >
          <span>Could not load runtime settings. Refresh to try again.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </div>
      )}

      {query.isPending ? (
        <Delayed delayMs={150}>
          <div className="space-y-6">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-24 rounded-md" />
              <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36 rounded-md" />
                      <Skeleton className="h-3 w-64 rounded-md" />
                    </div>
                    <Skeleton className="h-6 w-10 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Delayed>
      ) : (
        <div className="space-y-6">
          <SettingsGroup title="Site & Access">
            <SettingsRow
              title={SETTING_TITLES.registration_open}
              description={
                registrationRecord.description ?? appSettingDefaults.registration_open.description
              }
              badge={renderSettingBadge(registrationRecord)}
              meta={renderSettingMeta(registrationRecord)}
              highlight={dirtyKeySet.has("registration_open")}
              control={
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
              }
            />

            <SettingsRow
              title={SETTING_TITLES.maintenance_mode}
              description={
                maintenanceRecord.description ?? appSettingDefaults.maintenance_mode.description
              }
              badge={renderSettingBadge(maintenanceRecord)}
              meta={renderSettingMeta(maintenanceRecord)}
              highlight={dirtyKeySet.has("maintenance_mode")}
              control={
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
              }
            >
              {showMaintenanceMessage ? (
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
              ) : undefined}
            </SettingsRow>

            <SettingsRow
              title={SETTING_TITLES.announcement_banner}
              description={
                bannerRecord.description ?? appSettingDefaults.announcement_banner.description
              }
              badge={renderSettingBadge(bannerRecord)}
              meta={renderSettingMeta(bannerRecord)}
              highlight={dirtyKeySet.has("announcement_banner")}
              control={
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
              }
            >
              {showBannerFields ? (
                <div className="space-y-2.5">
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
                </div>
              ) : undefined}
            </SettingsRow>
          </SettingsGroup>

          {capabilities.credits && (
            <SettingsGroup title="Onboarding & Credits">
              <SettingsRow
                title={SETTING_TITLES.welcome_credits_enabled}
                description={
                  welcomeEnabledRecord.description ??
                  appSettingDefaults.welcome_credits_enabled.description
                }
                badge={renderSettingBadge(welcomeEnabledRecord)}
                meta={renderSettingMeta(welcomeEnabledRecord)}
                highlight={dirtyKeySet.has("welcome_credits_enabled")}
                control={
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
                }
              />

              <SettingsRow
                title={SETTING_TITLES.welcome_credits_amount}
                description={
                  welcomeAmountRecord.description ??
                  appSettingDefaults.welcome_credits_amount.description
                }
                badge={renderSettingBadge(welcomeAmountRecord)}
                meta={renderSettingMeta(welcomeAmountRecord)}
                highlight={dirtyKeySet.has("welcome_credits_amount")}
                control={
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      aria-label="Welcome credits amount"
                      min={0}
                      max={10_000}
                      step={1}
                      className="w-28 text-right font-mono tabular-nums"
                      value={drafts.welcome_credits_amount.amount}
                      disabled={saving}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          welcome_credits_amount: { amount: event.target.value },
                        }))
                      }
                    />
                    <span className="text-xs text-ink-3 select-none">credits</span>
                  </div>
                }
              />

              <SettingsRow
                title={SETTING_TITLES.welcome_credits_daily_cap}
                description={
                  welcomeCapRecord.description ??
                  appSettingDefaults.welcome_credits_daily_cap.description
                }
                badge={renderSettingBadge(welcomeCapRecord)}
                meta={renderSettingMeta(welcomeCapRecord)}
                highlight={dirtyKeySet.has("welcome_credits_daily_cap")}
                control={
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      aria-label="Welcome credits daily cap"
                      min={0}
                      max={1_000_000}
                      step={1}
                      className="w-32 text-right font-mono tabular-nums"
                      value={drafts.welcome_credits_daily_cap.cap}
                      disabled={saving}
                      onChange={(event) =>
                        setDrafts((prev) => ({
                          ...prev,
                          welcome_credits_daily_cap: { cap: event.target.value },
                        }))
                      }
                    />
                    <span className="text-xs text-ink-3 select-none">credits/day</span>
                  </div>
                }
              />
            </SettingsGroup>
          )}
        </div>
      )}

      <SettingsDisclosure
        title="Deployment capabilities"
        summary={`${ENABLED_CAPABILITY_COUNT}/${CAPABILITY_METADATA.length} enabled`}
      >
        <div className="bg-panel-2/35 px-4 py-2.5 text-xs text-ink-3">
          Read-only build-time feature flags compiled from{" "}
          <code className="font-mono text-[11px] text-ink-1 select-text">@sextant/site-config</code>
          . Redeploy to toggle these modules.
        </div>
        {CAPABILITY_METADATA.map((item) => {
          const enabled = capabilities[item.key];
          return (
            <SettingsRow
              key={item.key}
              title={item.title}
              description={item.description}
              meta={<code className="font-mono text-[11px] select-text">{item.key}</code>}
              control={
                <Badge variant={enabled ? "auto" : "default"}>
                  {enabled ? "Enabled" : "Disabled"}
                </Badge>
              }
            />
          );
        })}
      </SettingsDisclosure>

      <SettingsCommitBar
        dirtyCount={dirtyKeys.length}
        l3Count={l3DirtyCount}
        reasonSlot={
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
            className="h-8 text-xs"
          />
        }
        error={saveError}
        onReset={handleResetDrafts}
        onSave={handleSaveChanges}
        saving={saving}
        saveLabel="Save changes"
      />
    </div>
  );
}
