import { Link, useRouterState } from "@tanstack/react-router";

export const DOCS_LINKS = [
  { to: "/docs", label: "Quickstart", exact: true },
  { to: "/docs/authentication", label: "Authentication", exact: false },
  { to: "/docs/billing", label: "Billing", exact: false },
  { to: "/docs/database", label: "Database", exact: false },
  { to: "/docs/storage", label: "Storage", exact: false },
  { to: "/docs/deployment", label: "Deployment", exact: false },
  { to: "/docs/api", label: "API Reference", exact: false },
] as const;

export function DocsNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (mobile) {
    return (
      <nav
        aria-label="Documentation topics"
        className="mb-8 flex gap-2 overflow-x-auto pb-1 lg:hidden"
      >
        {DOCS_LINKS.map((link) => {
          const active = link.exact ? pathname === link.to : pathname.startsWith(link.to);
          return (
            <Link
              key={link.to}
              to={link.to}
              aria-current={active ? "page" : undefined}
              className={`inline-flex h-9 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? "bg-ink-1 text-page shadow-xs"
                  : "border border-border bg-panel text-ink-2 hover:text-ink-1"
              }`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Documentation navigation" className="sticky top-24 space-y-1">
      <p className="label-caps mb-3 px-3 text-ink-3">Documentation</p>
      {DOCS_LINKS.map((link) => {
        const active = link.exact ? pathname === link.to : pathname.startsWith(link.to);
        return (
          <Link
            key={link.to}
            to={link.to}
            aria-current={active ? "page" : undefined}
            className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm transition-colors duration-150 ${
              active
                ? "bg-panel-2 font-semibold text-ink-1 shadow-2xs ring-1 ring-border"
                : "text-ink-3 hover:bg-panel-2/50 hover:text-ink-1"
            }`}
          >
            <span>{link.label}</span>
            {active && (
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
