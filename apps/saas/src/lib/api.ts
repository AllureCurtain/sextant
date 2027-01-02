import { capabilities, type Capabilities } from "@sextant/site-config";
import { filePageSchema, type FilePage } from "./file-contract";
import { privateQueryKey, useAccountId } from "./private-query";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type {
  AdminApprovalRecord,
  AdminApprovalStatus,
  AdminOverviewResponse,
  AppSettingRecord,
  KeyDetails,
} from "./admin-contract";
import type {
  AdminRedemptionCode,
  AvatarResponse,
  AdminUserRow,
  AdminUsersQuery,
  AdminUsersPage,
  ApiKeyRow,
  CreditLotsResponse,
  CreditRedemptionsResponse,
  Entitlement,
  NotificationList,
  SessionPayload,
  UsageEventRow,
} from "#/server/api";

/** Fetch helpers for the app's own JSON API. Server validates the session. */

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, headers: { Accept: "application/json" } });
  const body = await res.json<T & { error?: string }>();
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

export function useSessionQuery() {
  const ownerId = useAccountId();
  return useQuery<SessionPayload>({
    queryKey: privateQueryKey("session", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    queryFn: ({ signal }) => getJson<SessionPayload>("/api/session", signal),
    retry: false,
  });
}

export function useEntitlement() {
  const ownerId = useAccountId();
  return useQuery<Entitlement>({
    queryKey: privateQueryKey("entitlement", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    queryFn: ({ signal }) => getJson<Entitlement>("/api/entitlement", signal),
    retry: false,
  });
}

export function useApiKeys() {
  const ownerId = useAccountId();
  return useQuery<{ keys: ApiKeyRow[] }>({
    queryKey: privateQueryKey("api-keys", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.apiKeys,
    queryFn: ({ signal }) => getJson<{ keys: ApiKeyRow[] }>("/api/keys", signal),
    retry: false,
  });
}

export function useUsageEvents() {
  const ownerId = useAccountId();
  return useQuery<{ events: UsageEventRow[] }>({
    queryKey: privateQueryKey("usage-events", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.credits,
    queryFn: ({ signal }) => getJson<{ events: UsageEventRow[] }>("/api/usage", signal),
    retry: false,
  });
}

/** Polls the notification center every 30s — powers the topbar bell. */
export function useNotifications() {
  const ownerId = useAccountId();
  return useQuery<NotificationList>({
    queryKey: privateQueryKey("notifications", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    queryFn: ({ signal }) => getJson<NotificationList>("/api/notifications", signal),
    refetchInterval: 30_000,
    retry: false,
  });
}

export interface AppConfig {
  capabilities: Capabilities;
  ai: boolean;
  credentialLogin: boolean;
  aiSearch: boolean;
  requireEmailVerification: boolean;
  googleOAuth: boolean;
  githubOAuth: boolean;
  stripe: boolean;
  paymentProvider?: "stripe" | "creem" | "alipay" | "wechat" | null;
  paymentProviders?: ("stripe" | "creem" | "alipay" | "wechat")[];
  paymentMode: "test" | "live" | null;
  resend: boolean;
  crisp: string | null;
  chat?: {
    provider: string;
    websiteUrl?: string;
    websiteToken?: string;
    crispWebsiteId?: string;
  };
  /** Public Stripe price ids or Creem product ids keyed by plan, resolved server-side. */
  prices: Record<string, string | null>;
  productChannels?: Record<string, ("stripe" | "creem" | "alipay" | "wechat")[]>;
  cnyPrices?: Record<string, number | null>;
}

export function useAppConfig() {
  return useQuery<AppConfig>({
    queryKey: ["app-config"],
    queryFn: ({ signal }) => getJson<AppConfig>("/api/config", signal),
    staleTime: 60_000,
    retry: false,
  });
}

export type UserFileRow = FilePage["files"][number];
export function useFiles(cursor?: string) {
  const ownerId = useAccountId();
  return useQuery<FilePage>({
    queryKey: privateQueryKey("files", ownerId, cursor ?? ""),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.files,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      filePageSchema.parse(
        await getJson<FilePage>(
          `/api/files${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
          signal,
        ),
      ),
    retry: false,
  });
}

export function useAdminUsers(enabled: boolean, query: AdminUsersQuery) {
  const ownerId = useAccountId();
  return useQuery<AdminUsersPage>({
    queryKey: [...privateQueryKey("admin-users", ownerId), query],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getJson<AdminUsersPage>(
        `/api/admin/users?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`,
        signal,
      ),
    retry: false,
  });
}
export function useAdminUser(id: string | null, enabled: boolean) {
  const ownerId = useAccountId();
  return useQuery<{ user: AdminUserRow }>({
    queryKey: [...privateQueryKey("admin-user", ownerId), id],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId && id) && enabled,
    queryFn: ({ signal }) =>
      getJson<{ user: AdminUserRow }>(`/api/admin/users/${encodeURIComponent(id!)}`, signal),
    retry: false,
  });
}

export function useAdminOverview(days: 7 | 30 | 90, enabled: boolean) {
  const ownerId = useAccountId();
  return useQuery<AdminOverviewResponse>({
    queryKey: [...privateQueryKey("admin-overview", ownerId), days],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getJson<AdminOverviewResponse>(`/api/admin/overview?days=${days}`, signal),
    retry: false,
  });
}

export function useAvatar() {
  const ownerId = useAccountId();
  return useQuery<AvatarResponse>({
    queryKey: privateQueryKey("avatar", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.files,
    queryFn: ({ signal }) => getJson<AvatarResponse>("/api/account/avatar", signal),
    retry: false,
  });
}

export function useCreditLots() {
  const ownerId = useAccountId();
  return useQuery<CreditLotsResponse>({
    queryKey: privateQueryKey("credit-lots", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.credits,
    queryFn: ({ signal }) => getJson<CreditLotsResponse>("/api/credits/lots", signal),
    retry: false,
  });
}

export function useCreditRedemptions() {
  const ownerId = useAccountId();
  return useQuery<CreditRedemptionsResponse>({
    queryKey: privateQueryKey("credit-redemptions", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && capabilities.credits,
    queryFn: ({ signal }) => getJson<CreditRedemptionsResponse>("/api/credits/redemptions", signal),
    retry: false,
  });
}

export function useAdminRedemptionCodes(cursor: string | undefined, enabled: boolean) {
  const ownerId = useAccountId();
  return useQuery<{ codes: AdminRedemptionCode[]; next: string | null }>({
    queryKey: [...privateQueryKey("admin-redemption-codes", ownerId), cursor ?? ""],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled && capabilities.credits,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getJson<{ codes: AdminRedemptionCode[]; next: string | null }>(
        `/api/admin/redemption-codes${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
        signal,
      ),
    retry: false,
  });
}

export function useAdminApprovals(
  status: AdminApprovalStatus | "all",
  cursor: string | undefined,
  enabled: boolean,
) {
  const ownerId = useAccountId();
  return useQuery<{ approvals: AdminApprovalRecord[]; next: string | null }>({
    queryKey: [...privateQueryKey("admin-approvals", ownerId), status, cursor ?? ""],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (status !== "all") params.set("status", status);
      if (cursor) params.set("cursor", cursor);
      const qs = params.toString();
      return getJson<{ approvals: AdminApprovalRecord[]; next: string | null }>(
        `/api/admin/approvals${qs ? `?${qs}` : ""}`,
        signal,
      );
    },
    retry: false,
  });
}

export function useAdminSettings(enabled: boolean) {
  const ownerId = useAccountId();
  return useQuery<{ settings: AppSettingRecord[] }>({
    queryKey: privateQueryKey("admin-settings", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled,
    queryFn: ({ signal }) =>
      getJson<{ settings: AppSettingRecord[] }>("/api/admin/settings", signal),
    retry: false,
  });
}

export function useAdminKeys(cursor: string | undefined, enabled: boolean) {
  const ownerId = useAccountId();
  return useQuery<{ keys: KeyDetails[]; next: string | null }>({
    queryKey: [...privateQueryKey("admin-keys", ownerId), cursor ?? ""],
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId) && enabled,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      getJson<{ keys: KeyDetails[]; next: string | null }>(
        `/api/admin/keys${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`,
        signal,
      ),
    retry: false,
  });
}
