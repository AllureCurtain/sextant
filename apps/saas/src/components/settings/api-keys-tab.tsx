import { capabilities } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, ChevronDown, Copy, KeyRound, Terminal, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useApiKeys, useEntitlement } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import { cn } from "#/lib/utils";
import { userApiScopes, type CreateKeyResponse, type UserApiScope } from "#/server/api";

const SCOPE_LABELS: Record<UserApiScope, string> = {
  read: capabilities.billing ? "Read account & orders" : "Read account",
  ai: capabilities.ai ? "AI tasks & chat" : "AI tasks & chat (disabled)",
  files: capabilities.files ? "Files upload/download" : "Files upload/download (disabled)",
  credits: capabilities.credits ? "Credits & lots" : "Credits & lots (disabled)",
};

const ENABLED_SCOPES: UserApiScope[] = userApiScopes.filter((scope) => {
  if (scope === "read") return true;
  if (scope === "ai") return capabilities.ai;
  if (scope === "files") return capabilities.files;
  if (scope === "credits") return capabilities.credits;
  return true;
});

export function ApiKeysTab() {
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const { data: keysData, isLoading: keysLoading } = useApiKeys();
  const { data: entitlement } = useEntitlement();

  const [copyStatus, setCopyStatus] = useState("");
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<UserApiScope[]>([...ENABLED_SCOPES]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<CreateKeyResponse | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  function toggleScope(scope: UserApiScope) {
    if (!ENABLED_SCOPES.includes(scope)) return;
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.filter((item) => item !== scope)
        : ENABLED_SCOPES.filter((item) => item === scope || prev.includes(item)),
    );
  }

  async function createKey(e: FormEvent) {
    e.preventDefault();
    if (selectedScopes.length === 0) return;
    setBusy(true);
    setMessage(null);
    try {
      const isFullAccess = selectedScopes.length === userApiScopes.length;
      const body = isFullAccess
        ? { name: name.trim() }
        : { name: name.trim(), scopes: selectedScopes };
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json<CreateKeyResponse & { error?: string }>();
      if (!res.ok) {
        setMessage(data.error ?? "Failed to create key");
        return;
      }
      setCopyStatus("");
      setNewKey(data);
      setName("");
      setSelectedScopes([...ENABLED_SCOPES]);
      await refreshPrivateQuery(queryClient, "api-keys", ownerId);
    } finally {
      setBusy(false);
    }
  }

  async function revokeKey(id: string) {
    setRevoking(id);
    setMessage(null);
    try {
      const res = await fetch(`/api/keys/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json<{ error?: string }>();
        setMessage(data.error ?? "Failed to revoke key");
        return;
      }
      await refreshPrivateQuery(queryClient, "api-keys", ownerId);
    } finally {
      setRevoking(null);
    }
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(newKey.key);
      setCopyStatus("Key copied.");
    } catch {
      setCopyStatus("Copy failed. Select and copy the key manually before dismissing it.");
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const tokenPlaceholder = newKey?.key ?? "$SEXTANT_API_KEY";

  const curlBlocks: string[] = [];
  let step = 1;
  curlBlocks.push(
    [
      `# ${step++}. Inspect plan limits & remaining credits`,
      `curl -sS ${origin}/api/entitlement \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}"`,
    ].join("\n"),
  );
  if (capabilities.credits) {
    curlBlocks.push(
      [
        `# ${step++}. List active credit lots and expiry schedule`,
        `curl -sS ${origin}/api/credits/lots \\`,
        `  -H "Authorization: Bearer ${tokenPlaceholder}"`,
      ].join("\n"),
    );
  }
  if (capabilities.ai) {
    curlBlocks.push(
      [
        `# ${step++}. Stream multi-turn AI chat over Server-Sent Events (1 credit)`,
        `curl -N ${origin}/api/ai/chat/stream \\`,
        `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
        '  -H "Idempotency-Key: $(uuidgen)" \\',
        '  -H "Content-Type: application/json" \\',
        '  -d \'{"messages":[{"role":"user","content":"Summarize edge caching trade-offs."}]}\'',
      ].join("\n"),
    );
  } else if (capabilities.credits) {
    curlBlocks.push(
      [
        `# ${step++}. Execute a metered action (1 credit)`,
        `curl -sS -X POST ${origin}/api/credits/consume \\`,
        `  -H "Authorization: Bearer ${tokenPlaceholder}"`,
      ].join("\n"),
    );
  }
  if (capabilities.files) {
    curlBlocks.push(
      [
        `# ${step++}. Upload a private file (multipart/form-data)`,
        `curl -sS -X POST ${origin}/api/files/upload \\`,
        `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
        '  -F "file=@./document.pdf"',
      ].join("\n"),
    );
  }
  curlBlocks.push(
    [
      `# ${step++}. Discover available MCP tools over JSON-RPC`,
      `curl -sS -X POST ${origin}/api/mcp \\`,
      `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
      '  -H "Content-Type: application/json" \\',
      '  -H "Accept: application/json, text/event-stream" \\',
      '  -d \'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\'',
    ].join("\n"),
  );
  const curlSnippet = curlBlocks.join("\n\n");

  const keys = keysData?.keys ?? [];
  const activeKeyCount = keys.filter((key) => !key.revokedAt).length;

  return (
    <div className="max-w-4xl space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>API keys</CardTitle>
                {entitlement && (
                  <Badge variant="default" className="font-mono tabular-nums">
                    {activeKeyCount} / {entitlement.limits.apiKeys} active
                  </Badge>
                )}
              </div>
              <CardDescription>
                Authenticate programmatic requests with{" "}
                <code className="font-mono text-[11px] text-ink-2 select-text">
                  Authorization: Bearer sk_live_…
                </code>
                . Keys do not expire automatically; revoking a key disables it immediately and
                releases its slot.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to="/docs/api">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                API Reference
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              void createKey(e);
            }}
            className="space-y-3 rounded-lg border border-border bg-panel-2/35 p-3.5"
          >
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-52 flex-1 space-y-1.5">
                <Label htmlFor="key-name" className="text-xs">
                  Key name
                </Label>
                <Input
                  id="key-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. CI pipeline"
                  maxLength={64}
                  required
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                disabled={busy || !name.trim() || selectedScopes.length === 0}
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? "Creating…" : "Create key"}
              </Button>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-xs font-medium text-ink-2">
                Scopes{" "}
                <span className="font-normal text-ink-3">(select all for full account access)</span>
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {ENABLED_SCOPES.map((scope) => {
                  const checked = selectedScopes.includes(scope);
                  return (
                    <label
                      key={scope}
                      className={cn(
                        "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors duration-150 select-none",
                        checked
                          ? "border-coral-500/40 bg-coral-100/50 text-ink-1 dark:bg-coral-100"
                          : "border-border bg-panel text-ink-3 hover:border-border-strong hover:text-ink-2",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(scope)}
                        className="h-3.5 w-3.5 rounded accent-coral-500"
                      />
                      <span className="font-mono font-semibold text-ink-1">{scope}</span>
                      <span className="text-ink-3">{SCOPE_LABELS[scope]}</span>
                    </label>
                  );
                })}
              </div>
              {selectedScopes.length === 0 && (
                <p className="text-xs text-down">Select at least one scope to create a key.</p>
              )}
            </fieldset>
          </form>

          {newKey && (
            <div className="rounded-xl border border-zinc-800 bg-[#0c0c0e] p-4 text-zinc-100">
              <p className="text-xs font-medium text-coral-500">
                New key — copy it now, it won&apos;t be shown again
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-zinc-100 select-all">
                  {newKey.key}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-white/15 bg-white/5 text-zinc-100 hover:border-white/30 hover:bg-white/10 hover:text-white"
                  onClick={() => void copyKey()}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-zinc-300 hover:bg-white/10 hover:text-white"
                  onClick={() => {
                    setNewKey(null);
                    setCopyStatus("");
                  }}
                >
                  Dismiss key
                </Button>
              </div>
              {copyStatus && (
                <p role="status" className="mt-2 text-xs text-zinc-200">
                  {copyStatus}
                </p>
              )}
            </div>
          )}

          {message && (
            <p role="alert" className="text-xs text-down">
              {message}
            </p>
          )}

          {keysLoading && <p className="text-sm text-ink-3">Loading keys…</p>}
          {!keysLoading && keys.length === 0 && (
            <p className="text-sm text-ink-3">No API keys yet.</p>
          )}
          {keys.length > 0 && (
            <div className="-mx-5 overflow-x-auto">
              <table aria-label="API keys" className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="border-y border-border bg-panel-2/50 text-left">
                    <th className="h-9 px-5 text-[11px] font-medium text-ink-3 select-none">
                      Name
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Prefix
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Created
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Last used
                    </th>
                    <th className="h-9 px-3.5 text-[11px] font-medium text-ink-3 select-none">
                      Expires
                    </th>
                    <th className="h-9 px-5 text-right text-[11px] font-medium text-ink-3 select-none">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {keys.map((k) => (
                    <tr
                      key={k.id}
                      className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-5 py-2.5">
                        <p className="font-medium text-ink-1">{k.name}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {k.scopes && k.scopes.length > 0 ? (
                            k.scopes.map((scope) => (
                              <Badge
                                key={scope}
                                variant="brass"
                                className="px-1.5 py-0 font-mono text-[10px]"
                              >
                                {scope}
                              </Badge>
                            ))
                          ) : (
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0 font-mono text-[10px] text-ink-3"
                            >
                              all scopes
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-xs text-ink-2 select-text">
                        {k.prefix}…
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-3 tabular-nums">
                        {new Date(k.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-3 tabular-nums">
                        {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString() : "Never"}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs text-ink-3">Never</td>
                      <td className="px-5 py-2.5 text-right">
                        {k.revokedAt ? (
                          <span className="text-xs text-ink-3">Revoked</span>
                        ) : (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              void revokeKey(k.id);
                            }}
                            disabled={revoking === k.id}
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {revoking === k.id ? "Revoking…" : "Revoke"}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <details className="group overflow-hidden rounded-xl border border-border bg-panel">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-ink-1 select-none transition-colors duration-150 hover:bg-ink-1/[0.02] dark:hover:bg-white/[0.025] [&::-webkit-details-marker]:hidden">
          <span className="inline-flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-coral-500" aria-hidden="true" />
            Programmatic API quickstart (cURL)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="font-mono text-[11px] text-ink-3">Bearer sk_live_…</span>
            <ChevronDown
              aria-hidden="true"
              className="h-3.5 w-3.5 text-ink-3 transition-transform duration-200 group-open:rotate-180"
            />
          </span>
        </summary>
        <div className="border-t border-border p-3.5">
          <div className="overflow-hidden rounded-lg border border-zinc-800 bg-[#0c0c0e] text-zinc-100">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-1.5 text-[11px]">
              <span className="font-mono text-zinc-400 select-none">bash</span>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(curlSnippet);
                  setCopiedCurl(true);
                  window.setTimeout(() => setCopiedCurl(false), 1500);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                {copiedCurl ? (
                  <>
                    <Check className="h-3 w-3 text-up" aria-hidden="true" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" /> Copy snippet
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
              <code>{curlSnippet}</code>
            </pre>
          </div>
        </div>
      </details>
    </div>
  );
}
