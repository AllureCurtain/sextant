import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Search, RotateCw, X } from "lucide-react";
import { capabilities } from "@sextant/site-config";
import {
  adminScopeLabel,
  keyCreated,
  keyList,
  reportPage,
  reports,
  visibleReports,
  type Report,
  type ReportPage,
} from "#/lib/admin-contract";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { Button } from "./ui/button";
import { Card, CardHeader, CardContent, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

type Section = Report | "accounts" | "access";
const enabled = visibleReports(capabilities);
const label = (name: Section | string) =>
  name === "accounts" ? "Users" : name === "access" ? "Agent keys" : adminScopeLabel(name);
export function AdminNavigation({
  section,
  full,
  allowed,
}: {
  section: Section;
  full: boolean;
  allowed: Report[];
}) {
  const sections: Section[] = full ? ["accounts", ...allowed, "access"] : allowed;
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState("");
  useEffect(() => {
    function open(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        dialog.current?.showModal();
      }
    }
    window.addEventListener("keydown", open);
    return () => window.removeEventListener("keydown", open);
  }, []);
  const link = (name: Section) => (
    <Link
      key={name}
      to="/admin"
      search={{ view: name }}
      onClick={() => dialog.current?.close()}
      aria-current={section === name ? "page" : undefined}
      className={`rounded-lg px-3 py-2 text-sm font-medium outline-offset-2 ${section === name ? "bg-panel-2 text-ink-1" : "text-ink-2 hover:bg-panel-2"}`}
    >
      {label(name)}
    </Link>
  );
  return (
    <>
      <nav
        aria-label="Admin sections"
        className="mb-6 flex flex-wrap items-center gap-1 border-b border-border pb-4"
      >
        {sections
          .filter((name) =>
            ["accounts", "orders", "ledger", "jobs", "access", section].includes(name),
          )
          .map(link)}
        <Button
          size="sm"
          variant="outline"
          className="sm:ml-auto"
          onClick={() => dialog.current?.showModal()}
        >
          <Search size={14} />
          All sections <kbd className="hidden text-ink-3 sm:inline">⌘K</kbd>
        </Button>
      </nav>
      <dialog
        ref={dialog}
        aria-label="Admin sections"
        className="m-auto max-h-[70vh] w-full max-w-md rounded-2xl border border-border bg-panel p-5 text-ink-1 backdrop:bg-black/40"
        onClose={() => setSearch("")}
      >
        <div className="mb-3 flex items-center gap-3">
          <Input
            autoFocus
            placeholder="Find a section"
            aria-label="Find a section"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Button
            size="sm"
            variant="ghost"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <X size={16} />
          </Button>
        </div>
        <div className="grid">
          {sections
            .filter((name) => label(name).toLowerCase().includes(search.trim().toLowerCase()))
            .map(link)}
        </div>
      </dialog>
    </>
  );
}

function usePage() {
  const [history, setHistory] = useState<string[]>([]);
  return {
    cursor: history.at(-1),
    reset: () => setHistory([]),
    controls: (next: string | null) => (
      <div className="mt-5 flex items-center justify-between gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={!history.length}
          onClick={() => setHistory(history.slice(0, -1))}
        >
          <ArrowLeft size={14} /> Previous
        </Button>
        <span className="text-sm text-ink-3 tabular-nums">Page {history.length + 1}</span>
        <Button
          variant="outline"
          size="sm"
          disabled={!next}
          onClick={() => {
            if (next) setHistory([...history, next]);
          }}
        >
          Next <ArrowRight size={14} />
        </Button>
      </div>
    ),
  };
}
async function request(path: string, signal?: AbortSignal, body?: object) {
  const result = await fetch(`/api/admin/${path}`, {
    signal,
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!result.ok) throw new Error("Request failed");
  return result.json();
}

type Row = ReportPage["rows"][number];
function title(field: string) {
  return field
    .replace(/([A-Z])/g, " $1")
    .replace(/Id$/, "ID")
    .replace(/Cents$/, "")
    .replace(/^./, (letter) => letter.toUpperCase());
}
function display(row: Row, field: string) {
  const value = row[field];
  if (value === null) return "—";
  if (field.endsWith("At") && typeof value === "number")
    return new Date(value).toLocaleString("en-US");
  if (field.endsWith("Cents") && typeof value === "number")
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: String(row.currency),
    }).format(value / 100);
  if (typeof value === "string" && ["status", "creditStatus", "kind"].includes(field))
    return value.replaceAll("_", " ");
  return value;
}

function Records({
  name,
  rows,
  refresh,
  full,
}: {
  name: Report;
  rows: Row[];
  refresh: () => void;
  full: boolean;
}) {
  const [detail, setDetail] = useState<Row>();
  const [message, setMessage] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  if (!rows.length)
    return (
      <p role="status" className="py-10 text-center text-sm text-ink-2">
        No matching records.
      </p>
    );
  const fields = Object.keys(rows[0]);
  const columns =
    name === "orders"
      ? ["product", "status", "paidCents", "refundedCents", "creditStatus", "settledAt"].filter(
          (field) => fields.includes(field),
        )
      : fields.filter((field) => !["currency", "userId", "requestId", "keyId"].includes(field));
  async function retry(id: string) {
    try {
      await request(`jobs/${encodeURIComponent(id)}/retry`, undefined, {});
      setMessage("Retry queued.");
      refresh();
    } catch {
      setMessage("Could not queue a retry. Refresh the job status.");
    }
  }
  return (
    <>
      <div className="-mx-6 overflow-x-auto">
        <table aria-label={reports[name].title} className="w-full text-left text-sm tabular-nums">
          <thead className="hidden border-y border-border bg-panel-2/65 text-xs text-ink-2 sm:table-header-group">
            <tr>
              {columns.map((field) => (
                <th key={field} className="px-5 py-3 whitespace-nowrap">
                  {title(field)}
                </th>
              ))}
              <th className="px-5 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                key={String(
                  row.id ?? row.settlementId ?? row.orderId ?? row.requestId ?? row.currency,
                )}
                className="grid gap-2 px-6 py-4 hover:bg-panel-2/50 sm:table-row sm:p-0"
              >
                {columns.map((field) => (
                  <td
                    key={field}
                    className="flex min-w-0 justify-between gap-4 text-ink-2 sm:table-cell sm:max-w-52 sm:px-5 sm:py-4"
                  >
                    <span className="shrink-0 text-ink-3 sm:hidden">{title(field)}</span>
                    <span className="block truncate">{display(row, field)}</span>
                  </td>
                ))}
                <td className="pt-1 sm:px-5 sm:py-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDetail(row);
                      setMessage("");
                      modal.current?.showModal();
                    }}
                  >
                    Inspect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dialog
        ref={modal}
        aria-label="Record details"
        className="m-auto max-h-[85vh] w-full max-w-xl overflow-auto rounded-2xl border border-border bg-panel p-6 text-ink-1 backdrop:bg-black/40"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="display-type text-xl font-semibold">Record details</h2>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Close details"
            onClick={() => modal.current?.close()}
          >
            <X size={16} />
          </Button>
        </div>
        {detail && (
          <>
            <dl className="divide-y divide-border text-sm">
              {Object.keys(detail).map((field) => (
                <div key={field} className="grid gap-1 py-2.5 sm:grid-cols-[9rem_1fr]">
                  <dt className="text-ink-3">{title(field)}</dt>
                  <dd className="font-mono text-xs break-all">{display(detail, field)}</dd>
                </div>
              ))}
            </dl>
            {name === "orders" && capabilities.credits && (
              <Link
                to="/admin"
                className="mt-3 inline-block text-sm underline"
                search={{ view: "ledger", q: String(detail.orderId) }}
              >
                View order ledger
              </Link>
            )}
            {full && name === "jobs" && detail.status === "failed" && !message && (
              <Button className="mt-4" onClick={() => void retry(String(detail.id))}>
                Retry failed job
              </Button>
            )}
            <p role="status" className="mt-3 text-sm">
              {message}
            </p>
          </>
        )}
      </dialog>
    </>
  );
}

export function AdminReport({
  name,
  initial,
  full,
}: {
  name: Report;
  initial?: string;
  full: boolean;
}) {
  const page = usePage();
  const ownerId = useAccountId();
  const [filter, setFilter] = useState(initial ?? "");
  const [q, setQuery] = useState(filter);
  const result = useQuery({
    queryKey: privateQueryKey("admin-reports", ownerId, full, name, q, page.cursor),
    enabled: Boolean(ownerId),
    meta: { private: true, ownerId },
    retry: false,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (page.cursor) params.set("cursor", page.cursor);
      return reportPage.parse(await request(`reports/${name}?${params}`, signal));
    },
  });
  return (
    <>
      <h1 className="display-type text-2xl font-bold text-ink-1">{label(name)}</h1>
      <Card className="glass-surface mt-6">
        <CardContent className="pt-6">
          <form
            className="mb-6 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              page.reset();
              setQuery(filter.trim());
            }}
          >
            <label className="min-w-48 flex-1 text-sm font-medium text-ink-2">
              {name === "orders" ? "User, order, subscription or payment ID" : "Exact ID"}
              <Input
                className="mt-1.5"
                maxLength={180}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
            <Button type="submit">
              <Search size={16} /> Search
            </Button>
            <Button
              type="button"
              variant="outline"
              aria-label="Refresh"
              disabled={result.isFetching}
              onClick={() => void result.refetch()}
            >
              <RotateCw size={16} />
            </Button>
          </form>
          {result.isPending && <p role="status">Loading…</p>}
          {result.isError ? (
            <p role="alert" className="text-down">
              Could not load records. Refresh to try again.
            </p>
          ) : (
            result.data && (
              <>
                <Records
                  key={JSON.stringify([q, page.cursor])}
                  name={name}
                  full={full}
                  rows={result.data.rows}
                  refresh={() => void result.refetch()}
                />
                {page.controls(result.data.next)}
              </>
            )
          )}
        </CardContent>
      </Card>
    </>
  );
}

export function AdminAccess() {
  const page = usePage();
  const ownerId = useAccountId();
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const result = useQuery({
    queryKey: privateQueryKey("admin-keys", ownerId, page.cursor),
    enabled: Boolean(ownerId),
    meta: { private: true, ownerId },
    retry: false,
    queryFn: async ({ signal }) =>
      keyList.parse(await request(`keys?cursor=${page.cursor ?? "0"}`, signal)),
  });
  async function save(form: HTMLFormElement | null, id?: string) {
    setBusy(true);
    setError("");
    setSecret("");
    try {
      if (form) {
        const data = new FormData(form);
        const body = {
          name: data.get("name"),
          days: Number(data.get("days")),
          scopes: data.getAll("scopes"),
        };
        if (!body.scopes.length) {
          setError("Choose at least one report.");
          return;
        }
        const created = keyCreated.parse(await request("keys", undefined, body));
        setSecret(created.secret);
        form.reset();
        page.reset();
      } else await request("keys/revoke", undefined, { id });
      await result.refetch();
    } catch {
      setError("Check your permissions and refresh the key list before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="display-type text-2xl font-bold text-ink-1">Agent keys</h1>
      <Card className="glass-surface mt-6">
        <CardHeader>
          <CardTitle>Create a read-only key</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-5 text-sm"
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <div className="flex flex-wrap gap-4">
              <label className="min-w-40 flex-1">
                Key name
                <Input className="mt-1.5" name="name" maxLength={64} required />
              </label>
              <label>
                Expires in days
                <Input
                  className="mt-1.5"
                  name="days"
                  type="number"
                  defaultValue={7}
                  min={1}
                  max={90}
                  required
                />
              </label>
            </div>
            <fieldset>
              <legend className="mb-3 font-semibold">Allowed reports</legend>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {enabled
                  .filter((name) => name !== "audit")
                  .map((name) => (
                    <label key={name} className="flex items-center gap-2">
                      <input type="checkbox" name="scopes" value={name} />
                      {label(name)}
                    </label>
                  ))}
              </div>
            </fieldset>
            <Button disabled={busy || Boolean(secret)}>Create key</Button>
          </form>
          {secret && (
            <div role="status" className="mt-4 space-y-3 rounded-xl bg-panel-2 p-4 text-sm">
              <p>Copy this key now. It is shown once.</p>
              <code className="block break-all select-all">{secret}</code>
              <Button variant="outline" size="sm" onClick={() => setSecret("")}>
                Dismiss
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 text-down">
              {error}
            </p>
          )}
        </CardContent>
      </Card>
      <Card className="glass-surface mt-6">
        <CardHeader>
          <CardTitle>Your keys</CardTitle>
        </CardHeader>
        <CardContent>
          {result.isPending && <p role="status">Loading…</p>}
          {result.isError ? (
            <p role="alert">Could not load keys.</p>
          ) : (
            result.data && (
              <>
                {!result.data.keys.length && <p className="text-sm text-ink-2">No keys yet.</p>}
                {result.data.keys.map((key) => (
                  <div
                    key={key.id}
                    className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-4 text-sm"
                  >
                    <div className="min-w-0 flex-1 break-words">
                      <p className="font-semibold">{key.name}</p>
                      <p className="text-ink-2">
                        {key.scopes.map(label).join(", ")} · Expires{" "}
                        {new Date(key.expiresAt).toLocaleDateString()}
                      </p>
                      <code className="text-xs break-all text-ink-3">{key.id}</code>
                    </div>
                    {key.revokedAt ? (
                      <span role="status">Revoked</span>
                    ) : key.expiresAt <= Date.now() ? (
                      <span>Expired</span>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Revoke ${key.name}?`)) void save(null, key.id);
                        }}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                ))}
                {page.controls(result.data.next)}
              </>
            )
          )}
        </CardContent>
      </Card>
    </>
  );
}
