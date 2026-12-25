import { type Capabilities, type Capability } from "@sextant/site-config";
import { adminProfile, operatorReports, type Report } from "./admin-contract";

export interface AdminNavItem {
  id: string;
  label: string;
  to: string;
  icon:
    | "overview"
    | "users"
    | "orders"
    | "subscriptions"
    | "revenue"
    | "alerts"
    | "ledger"
    | "usage"
    | "redemptions"
    | "tasks"
    | "storage"
    | "newsletter"
    | "jobs"
    | "waitlist"
    | "keys"
    | "approvals"
    | "audit"
    | "admin-keys"
    | "settings";
  capability: Capability | null;
  report?: Report;
  fullAdminOnly?: boolean;
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

export const REPORT_TO_ROUTE: Record<Report, string> = {
  orders: "/admin/billing/orders",
  subscriptions: "/admin/billing/subscriptions",
  revenue: "/admin/billing/revenue",
  alerts: "/admin/billing/alerts",
  ledger: "/admin/credits/ledger",
  usage: "/admin/credits/usage",
  tasks: "/admin/operations/tasks",
  files: "/admin/operations/storage",
  newsletter: "/admin/operations/newsletter",
  jobs: "/admin/operations/jobs",
  waitlist: "/admin/operations/waitlist",
  keys: "/admin/operations/user-keys",
  audit: "/admin/security/audit",
};

export const LEGACY_VIEW_ROUTES: Record<string, string> = {
  accounts: "/admin/users",
  access: "/admin/security/keys",
  redemptions: "/admin/credits/redemptions",
  approvals: "/admin/security/approvals",
  settings: "/admin/settings",
  ...REPORT_TO_ROUTE,
};

const ALL_ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        id: "overview",
        label: "Overview",
        to: "/admin",
        icon: "overview",
        capability: null,
      },
    ],
  },
  {
    id: "people",
    label: "People",
    items: [
      {
        id: "users",
        label: "Users",
        to: "/admin/users",
        icon: "users",
        capability: null,
        fullAdminOnly: true,
      },
    ],
  },
  {
    id: "billing",
    label: "Billing",
    items: [
      {
        id: "orders",
        label: "Orders",
        to: "/admin/billing/orders",
        icon: "orders",
        capability: "billing",
        report: "orders",
      },
      {
        id: "subscriptions",
        label: "Subscriptions",
        to: "/admin/billing/subscriptions",
        icon: "subscriptions",
        capability: "billing",
        report: "subscriptions",
      },
      {
        id: "revenue",
        label: "Receipts by currency",
        to: "/admin/billing/revenue",
        icon: "revenue",
        capability: "billing",
        report: "revenue",
      },
      {
        id: "alerts",
        label: "Payment alerts",
        to: "/admin/billing/alerts",
        icon: "alerts",
        capability: "billing",
        report: "alerts",
      },
    ],
  },
  {
    id: "credits",
    label: "Credits",
    items: [
      {
        id: "ledger",
        label: "Credit ledger",
        to: "/admin/credits/ledger",
        icon: "ledger",
        capability: "credits",
        report: "ledger",
      },
      {
        id: "usage",
        label: "Usage",
        to: "/admin/credits/usage",
        icon: "usage",
        capability: "credits",
        report: "usage",
      },
      {
        id: "redemptions",
        label: "Redemption codes",
        to: "/admin/credits/redemptions",
        icon: "redemptions",
        capability: "credits",
        fullAdminOnly: true,
      },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      {
        id: "tasks",
        label: "AI tasks",
        to: "/admin/operations/tasks",
        icon: "tasks",
        capability: "ai",
        report: "tasks",
      },
      {
        id: "storage",
        label: "Storage",
        to: "/admin/operations/storage",
        icon: "storage",
        capability: "files",
        report: "files",
      },
      {
        id: "newsletter",
        label: "Newsletter",
        to: "/admin/operations/newsletter",
        icon: "newsletter",
        capability: "newsletter",
        report: "newsletter",
      },
      {
        id: "jobs",
        label: "Mail jobs",
        to: "/admin/operations/jobs",
        icon: "jobs",
        capability: null,
        report: "jobs",
      },
      {
        id: "waitlist",
        label: "Waitlist",
        to: "/admin/operations/waitlist",
        icon: "waitlist",
        capability: null,
        report: "waitlist",
      },
      {
        id: "user-keys",
        label: "User API keys",
        to: "/admin/operations/user-keys",
        icon: "keys",
        capability: "apiKeys",
        report: "keys",
      },
    ],
  },
  {
    id: "governance",
    label: "Governance",
    items: [
      {
        id: "approvals",
        label: "Approvals queue",
        to: "/admin/security/approvals",
        icon: "approvals",
        capability: null,
        fullAdminOnly: true,
      },
      {
        id: "audit",
        label: "Audit log",
        to: "/admin/security/audit",
        icon: "audit",
        capability: null,
        report: "audit",
        fullAdminOnly: true,
      },
      {
        id: "admin-keys",
        label: "Agent keys",
        to: "/admin/security/keys",
        icon: "admin-keys",
        capability: null,
        fullAdminOnly: true,
      },
      {
        id: "settings",
        label: "System settings",
        to: "/admin/settings",
        icon: "settings",
        capability: null,
        fullAdminOnly: true,
      },
    ],
  },
];

export function validateReportSearch(search: Record<string, unknown>): { q?: string } {
  const raw = search.q;
  if (typeof raw !== "string") return {};
  const q = raw.trim().slice(0, 180);
  return q.length > 0 ? { q } : {};
}

export function buildAdminNavGroups(
  role: string | null | undefined,
  capabilities: Capabilities,
): AdminNavGroup[] {
  const profile = adminProfile(role);
  if (!profile) return [];
  const full = profile === "admin";
  const allowed = new Set<Report>(operatorReports(role, capabilities));

  return ALL_ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.capability && !capabilities[item.capability]) return false;
      if (item.fullAdminOnly && !full) return false;
      if (item.report && !allowed.has(item.report)) return false;
      return true;
    }),
  })).filter((group) => group.items.length > 0);
}
