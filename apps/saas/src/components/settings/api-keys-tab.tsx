import { capabilities } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { BookOpen, Check, Copy, KeyRound, Terminal, Trash2 } from "lucide-react";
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

  return (
    <Card className="glass-surface mt-6">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>API keys</CardTitle>
            <CardDescription>
              Call programmatic endpoints with{" "}
              <code className="font-mono text-xs">Authorization: Bearer sk_live_…</code>. Keys do
              not expire automatically. Revoke a key to disable it immediately.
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
      <CardContent className="space-y-5">
        {entitlement && (
          <p className="text-sm text-ink-3 tabular-nums">
            {keys.filter((key) => !key.revokedAt).length} / {entitlement.limits.apiKeys} active
            keys. Revoking a key releases its slot.
          </p>
        )}
        <form
          onSubmit={(e) => {
            void createKey(e);
          }}
          className="space-y-3.5"
        >
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-52 flex-1 space-y-1.5">
              <Label htmlFor="key-name">Key name</Label>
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
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {busy ? "Creating…" : "Create key"}
            </Button>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-ink-2">
              Scopes{" "}
              <span className="font-normal text-ink-3">(select all for full account access)</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {ENABLED_SCOPES.map((scope) => {
                const checked = selectedScopes.includes(scope);
                return (
                  <label
                    key={scope}
                    className={cn(
                      "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors",
                      checked
                        ? "border-coral-500/40 bg-coral-100/50 text-ink-1 dark:bg-coral-100"
                        : "border-border bg-panel-2/60 text-ink-3 hover:border-border-strong hover:text-ink-2",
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
          <div className="rounded-2xl border border-coral-500/35 bg-coral-100/50 p-4 dark:bg-coral-100">
            <p className="label-caps text-coral-600 dark:text-coral-500">
              New key — copy it now, it won&apos;t be shown again
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded-xl border border-border bg-panel px-3.5 py-2 font-mono text-sm text-ink-1">
                {newKey.key}
              </code>
              <Button variant="outline" size="sm" onClick={() => void copyKey()}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
              </Button>
            </div>
            {copyStatus && (
              <p role="status" className="mt-2 text-sm text-ink-1">
                {copyStatus}
              </p>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="mt-2"
              onClick={() => {
                setNewKey(null);
                setCopyStatus("");
              }}
            >
              Dismiss key
            </Button>
          </div>
        )}

        {message && <p className="text-sm text-down">{message}</p>}

        {keysLoading && <p className="text-sm text-ink-3">Loading keys…</p>}
        {!keysLoading && keys.length === 0 && (
          <p className="text-sm text-ink-3">No API keys yet.</p>
        )}
        {keys.length > 0 && (
          <div className="-mx-6 overflow-x-auto">
            <table aria-label="API keys" className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-y border-border bg-panel-2/65 text-left text-xs font-semibold tracking-wide text-ink-3 uppercase">
                  <th className="px-6 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Prefix</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5">Last used</th>
                  <th className="px-4 py-2.5">Expires</th>
                  <th className="px-6 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.map((k) => (
                  <tr key={k.id} className="transition-colors hover:bg-panel-2/50">
                    <td className="px-6 py-3">
                      <p className="font-medium text-ink-1">{k.name}</p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {k.scopes && k.scopes.length > 0 ? (
                          k.scopes.map((scope) => (
                            <Badge
                              key={scope}
                              variant="brass"
                              className="px-2 py-0 font-mono text-[10px]"
                            >
                              {scope}
                            </Badge>
                          ))
                        ) : (
                          <Badge
                            variant="outline"
                            className="px-2 py-0 font-mono text-[10px] text-ink-3"
                          >
                            all scopes
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-2">{k.prefix}…</td>
                    <td className="px-4 py-3 text-ink-3">
                      {new Date(k.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-ink-3">
                      {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleDateString() : "Never"}
                    </td>
                    <td className="px-4 py-3 text-ink-3">Never</td>
                    <td className="px-6 py-3 text-right">
                      {k.revokedAt ? (
                        <span className="text-xs text-ink-3">Revoked</span>
                      ) : (
                        <Button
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

        {/* Interactive Programmatic API Quickstart */}
        <details className="rounded-2xl border border-border bg-panel-2/55 p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-ink-1 [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5 text-coral-500" aria-hidden="true" />
              Programmatic API quickstart (cURL)
            </span>
            <span className="font-mono text-[11px] text-ink-3">Bearer sk_live_…</span>
          </summary>
          <div className="mt-3 overflow-hidden rounded-xl border border-zinc-800 bg-[#0c0c0e] text-zinc-100">
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-1.5 text-[11px]">
              <span className="font-mono text-zinc-400">bash</span>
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
        </details>
      </CardContent>
    </Card>
  );
}
