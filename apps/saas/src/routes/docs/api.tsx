import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Loader2,
  Play,
  Search,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useSessionQuery } from "#/lib/api";

export const Route = createFileRoute("/docs/api")({ component: ApiDocsPage });

type Plane = "product" | "admin";
type HttpMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
type CodeTab = "cURL" | "TypeScript" | "CLI" | "MCP";

interface OpenApiParameter {
  name: string;
  in: "path" | "query" | "header" | "cookie";
  required?: boolean;
  description?: string;
  schema?: Record<string, unknown>;
}

interface OpenApiMedia {
  schema?: Record<string, unknown>;
  example?: unknown;
}

interface OpenApiRequestBody {
  required?: boolean;
  description?: string;
  content?: Record<string, OpenApiMedia>;
}

interface OpenApiResponse {
  description?: string;
  content?: Record<string, OpenApiMedia>;
}

interface OpenApiOperation {
  operationId?: string;
  summary?: string;
  description?: string;
  tags?: string[];
  parameters?: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses?: Record<string, OpenApiResponse>;
  security?: Array<Record<string, string[]>>;
  "x-scope"?: string;
  "x-required-user-scopes"?: string[];
  "x-required-admin-scope"?: string;
  "x-human-only"?: boolean;
  "x-risk-tier"?: string;
}

interface OpenApiDocument {
  openapi?: string;
  info?: {
    title?: string;
    version?: string;
    description?: string;
  };
  servers?: Array<{ url: string; description?: string }>;
  paths?: Record<string, Record<string, OpenApiOperation>>;
  components?: {
    schemas?: Record<string, Record<string, unknown>>;
    securitySchemes?: Record<string, Record<string, unknown>>;
  };
}

interface ParsedEndpoint {
  id: string;
  method: HttpMethod;
  path: string;
  summary: string;
  description: string;
  tags: string[];
  parameters: OpenApiParameter[];
  requestSchema: Record<string, unknown> | null;
  responses: Array<{
    status: string;
    description: string;
    schema: Record<string, unknown> | null;
  }>;
  authLabel: string;
  requiresAuth: boolean;
  isAdminPath: boolean;
  operationId: string;
}

const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "DELETE", "PATCH"];
const FILTER_METHODS = ["ALL", "GET", "POST", "PUT", "DELETE"] as const;
const CODE_TABS: CodeTab[] = ["cURL", "TypeScript", "CLI", "MCP"];

function methodBadgeClass(method: HttpMethod): string {
  switch (method) {
    case "GET":
      return "bg-up/12 text-up";
    case "POST":
      return "bg-coral-100 text-coral-600 dark:text-coral-500";
    case "PUT":
    case "PATCH":
      return "bg-warn/12 text-warn";
    case "DELETE":
      return "bg-down/12 text-down";
  }
}

function statusBadgeClass(status: number): string {
  if (status >= 200 && status < 300) return "bg-up/12 text-up";
  if (status >= 400 && status < 500) return "bg-warn/12 text-warn";
  return "bg-down/12 text-down";
}

function resolveSchemaRef(
  schema: Record<string, unknown> | undefined,
  doc: OpenApiDocument,
  depth = 0,
): Record<string, unknown> | null {
  if (!schema || depth > 5) return schema ?? null;
  const ref = schema.$ref;
  if (typeof ref === "string" && ref.startsWith("#/components/schemas/")) {
    const name = ref.slice("#/components/schemas/".length);
    const target = doc.components?.schemas?.[name];
    return target ? resolveSchemaRef(target, doc, depth + 1) : schema;
  }
  return schema;
}

function sampleFromSchema(
  raw: Record<string, unknown> | null | undefined,
  doc: OpenApiDocument,
  depth = 0,
): unknown {
  if (!raw || depth > 4) return {};
  const schema = resolveSchemaRef(raw, doc, depth) ?? raw;
  if ("example" in schema && schema.example !== undefined) return schema.example;
  if ("default" in schema && schema.default !== undefined) return schema.default;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  if (Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    return sampleFromSchema(schema.oneOf[0] as Record<string, unknown>, doc, depth + 1);
  }
  if (Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    return sampleFromSchema(schema.anyOf[0] as Record<string, unknown>, doc, depth + 1);
  }

  const type = Array.isArray(schema.type)
    ? (schema.type.find((t) => t !== "null") ?? schema.type[0])
    : schema.type;

  if (type === "object" || schema.properties) {
    const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const out: Record<string, unknown> = {};
    for (const [key, propSchema] of Object.entries(props)) {
      out[key] = sampleFromSchema(propSchema, doc, depth + 1);
    }
    return out;
  }
  if (type === "array") {
    return [sampleFromSchema(schema.items as Record<string, unknown>, doc, depth + 1)];
  }
  if (type === "integer" || type === "number") {
    return typeof schema.minimum === "number" ? schema.minimum : 1;
  }
  if (type === "boolean") return true;
  if (schema.format === "uuid") return "00000000-0000-4000-8000-000000000000";
  if (schema.format === "email") return "user@example.com";
  return "string";
}

function deriveAuthInfo(op: OpenApiOperation, path: string): { label: string; required: boolean } {
  const isAdmin = path.startsWith("/api/admin/");
  if (op["x-human-only"]) {
    return { label: "Human admin session", required: true };
  }
  if (op["x-required-admin-scope"]) {
    return { label: `Admin scope: ${op["x-required-admin-scope"]}`, required: true };
  }
  if (Array.isArray(op["x-required-user-scopes"]) && op["x-required-user-scopes"].length > 0) {
    return { label: `Scopes: ${op["x-required-user-scopes"].join(" | ")}`, required: true };
  }
  if (op["x-scope"]) {
    return { label: `Scope: ${op["x-scope"]}`, required: true };
  }
  if (Array.isArray(op.security)) {
    if (op.security.length === 0) return { label: "Public", required: false };
    const schemes = op.security.flatMap((entry) => Object.keys(entry));
    if (schemes.some((s) => /admin/i.test(s))) {
      return { label: "Admin Bearer / Session", required: true };
    }
    if (
      schemes.some((s) => /bearer|apiKey/i.test(s)) &&
      schemes.some((s) => /cookie|session/i.test(s))
    ) {
      return { label: "Bearer or Session", required: true };
    }
    if (schemes.some((s) => /bearer|apiKey/i.test(s))) {
      return { label: isAdmin ? "Admin Bearer" : "Bearer sk_live_*", required: true };
    }
    if (schemes.some((s) => /cookie|session/i.test(s))) {
      return { label: "Session cookie", required: true };
    }
    return { label: schemes[0] ?? "Authenticated", required: true };
  }
  if (isAdmin) return { label: "Admin", required: true };
  if (
    path === "/api/health" ||
    path === "/api/ready" ||
    path === "/api/config" ||
    path === "/api/products" ||
    path === "/api/openapi.json" ||
    path === "/api/waitlist" ||
    path.startsWith("/api/newsletter/")
  ) {
    return { label: "Public", required: false };
  }
  return { label: "Authenticated", required: true };
}

function parseEndpoints(doc: OpenApiDocument): ParsedEndpoint[] {
  const list: ParsedEndpoint[] = [];
  const paths = doc.paths ?? {};
  for (const [path, pathItem] of Object.entries(paths)) {
    for (const method of HTTP_METHODS) {
      const op = pathItem[method.toLowerCase()];
      if (!op) continue;
      const auth = deriveAuthInfo(op, path);
      const reqMedia = op.requestBody?.content?.["application/json"];
      const requestSchema = reqMedia?.schema ? resolveSchemaRef(reqMedia.schema, doc) : null;
      const responses = Object.entries(op.responses ?? {}).map(([status, resp]) => {
        const media = resp.content?.["application/json"];
        return {
          status,
          description: resp.description ?? "",
          schema: media?.schema ? resolveSchemaRef(media.schema, doc) : null,
        };
      });
      list.push({
        id: `${method} ${path}`,
        method,
        path,
        summary: op.summary ?? path,
        description: op.description ?? "",
        tags: op.tags && op.tags.length > 0 ? op.tags : ["General"],
        parameters: op.parameters ?? [],
        requestSchema,
        responses,
        authLabel: auth.label,
        requiresAuth: auth.required,
        isAdminPath: path.startsWith("/api/admin/"),
        operationId:
          op.operationId ??
          `${method.toLowerCase()}_${path.replace(/^\/api\//, "").replace(/[^a-zA-Z0-9]+/g, "_")}`,
      });
    }
  }
  return list;
}

function buildCodeSnippet(
  tab: CodeTab,
  endpoint: ParsedEndpoint,
  origin: string,
  sampleBody: string,
): string {
  const tokenPlaceholder = endpoint.isAdminPath ? "sk_admin_YOUR_KEY" : "sk_live_YOUR_KEY";
  const resolvedPath = endpoint.path.replace(/\{([^}]+)\}/g, ":$1");
  const fullUrl = `${origin}${resolvedPath}`;
  const hasBody =
    endpoint.method === "POST" || endpoint.method === "PUT" || endpoint.method === "PATCH";
  const needsIdempotency =
    hasBody &&
    (endpoint.isAdminPath ||
      endpoint.path.includes("credits") ||
      endpoint.path.includes("ai/tasks"));

  if (tab === "cURL") {
    const lines = [`curl -X ${endpoint.method} "${fullUrl}"`];
    if (endpoint.requiresAuth) {
      lines.push(`  -H "Authorization: Bearer ${tokenPlaceholder}"`);
    }
    if (needsIdempotency) {
      lines.push(`  -H "Idempotency-Key: $(uuidgen)"`);
    }
    if (hasBody) {
      lines.push(`  -H "Content-Type: application/json"`);
      lines.push(`  -d '${sampleBody.replace(/\n/g, " ")}'`);
    }
    return lines.join(" \\\n");
  }

  if (tab === "TypeScript") {
    const headers: string[] = [];
    if (endpoint.requiresAuth) {
      headers.push(
        `    Authorization: \`Bearer \${process.env.${endpoint.isAdminPath ? "SEXTANT_ADMIN_KEY" : "SEXTANT_API_KEY"}}\`,`,
      );
    }
    if (needsIdempotency) {
      headers.push(`    "Idempotency-Key": crypto.randomUUID(),`);
    }
    if (hasBody) {
      headers.push(`    "Content-Type": "application/json",`);
    }
    const headerBlock = headers.length > 0 ? `  headers: {\n${headers.join("\n")}\n  },\n` : "";
    const bodyBlock = hasBody ? `  body: JSON.stringify(${sampleBody}),\n` : "";
    return [
      `// Or generate typed clients: npx openapi-typescript ${origin}/api/openapi.json -o api.d.ts`,
      `const response = await fetch("${fullUrl}", {`,
      `  method: "${endpoint.method}",`,
      `${headerBlock}${bodyBlock}});`,
      `const data = await response.json();`,
    ].join("\n");
  }

  if (tab === "CLI") {
    if (endpoint.isAdminPath) {
      const reportMatch = endpoint.path.match(/^\/api\/admin\/reports\/\{name\}/);
      if (reportMatch) {
        return [
          `export SEXTANT_ADMIN_URL="${origin}"`,
          `export SEXTANT_ADMIN_KEY="${tokenPlaceholder}"`,
          `pnpm admin orders list --limit 20`,
        ].join("\n");
      }
      return [
        `export SEXTANT_ADMIN_URL="${origin}"`,
        `export SEXTANT_ADMIN_KEY="${tokenPlaceholder}"`,
        `# Inspect available admin operations or invoke via curl:`,
        `curl -sS -X ${endpoint.method} "${fullUrl}" -H "Authorization: Bearer $SEXTANT_ADMIN_KEY"`,
      ].join("\n");
    }
    return [
      `# 1. Generate TypeScript types from the live OpenAPI 3.1.0 contract`,
      `npx openapi-typescript ${origin}/api/openapi.json -o api.d.ts`,
      ``,
      `# 2. Quick probe via curl`,
      `curl -sS -X ${endpoint.method} "${fullUrl}"${endpoint.requiresAuth ? ` -H "Authorization: Bearer $SEXTANT_API_KEY"` : ""}`,
    ].join("\n");
  }

  // MCP tab
  const mcpPath = endpoint.isAdminPath ? "/api/admin/mcp" : "/api/mcp";
  const toolName = endpoint.isAdminPath
    ? endpoint.operationId.startsWith("admin_")
      ? endpoint.operationId
      : `admin_${endpoint.operationId}`
    : endpoint.operationId;
  const rpcPayload = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: toolName,
        arguments: hasBody ? JSON.parse(sampleBody) : {},
      },
    },
    null,
    2,
  );
  return [
    `curl -X POST "${origin}${mcpPath}" \\`,
    `  -H "Authorization: Bearer ${tokenPlaceholder}" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${rpcPayload}'`,
  ].join("\n");
}

function EndpointCard({
  endpoint,
  doc,
  origin,
}: {
  endpoint: ParsedEndpoint;
  doc: OpenApiDocument;
  origin: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [codeTab, setCodeTab] = useState<CodeTab>("cURL");
  const [copied, setCopied] = useState(false);

  const defaultBody = useMemo(() => {
    if (!endpoint.requestSchema) return "{}";
    return JSON.stringify(sampleFromSchema(endpoint.requestSchema, doc), null, 2);
  }, [endpoint.requestSchema, doc]);

  const pathParams = useMemo(
    () => endpoint.parameters.filter((p) => p.in === "path"),
    [endpoint.parameters],
  );
  const queryParams = useMemo(
    () => endpoint.parameters.filter((p) => p.in === "query"),
    [endpoint.parameters],
  );

  // Try-It state (in-memory React state only; never persisted to localStorage)
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [bearerToken, setBearerToken] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [requestBodyText, setRequestBodyText] = useState(defaultBody);
  const [sending, setSending] = useState(false);
  const [tryResult, setTryResult] = useState<{
    status: number;
    latencyMs: number;
    body: string;
  } | null>(null);
  const [tryError, setTryError] = useState<string | null>(null);

  const snippet = useMemo(
    () => buildCodeSnippet(codeTab, endpoint, origin, defaultBody),
    [codeTab, endpoint, origin, defaultBody],
  );

  const hasBody =
    endpoint.method === "POST" || endpoint.method === "PUT" || endpoint.method === "PATCH";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts.
    }
  }

  async function handleSendRequest() {
    setSending(true);
    setTryError(null);
    setTryResult(null);
    const started = performance.now();
    try {
      let resolvedPath = endpoint.path;
      for (const param of pathParams) {
        const val = paramValues[param.name]?.trim() ?? "";
        if (!val && param.required) {
          setTryError(`Missing required path parameter: ${param.name}`);
          setSending(false);
          return;
        }
        resolvedPath = resolvedPath.replace(`{${param.name}}`, encodeURIComponent(val));
      }

      const qs = new URLSearchParams();
      for (const param of queryParams) {
        const val = paramValues[param.name]?.trim();
        if (val) qs.set(param.name, val);
      }
      const targetUrl = qs.toString() ? `${resolvedPath}?${qs.toString()}` : resolvedPath;

      const headers: Record<string, string> = { Accept: "application/json" };
      if (bearerToken.trim()) {
        headers.Authorization = bearerToken.trim().startsWith("Bearer ")
          ? bearerToken.trim()
          : `Bearer ${bearerToken.trim()}`;
      }
      if (idempotencyKey.trim()) {
        headers["Idempotency-Key"] = idempotencyKey.trim();
      }
      let body: string | undefined;
      if (hasBody && requestBodyText.trim()) {
        headers["Content-Type"] = "application/json";
        body = requestBodyText;
      }

      const res = await fetch(targetUrl, {
        method: endpoint.method,
        headers,
        body,
      });
      const latencyMs = Math.round(performance.now() - started);
      const rawText = await res.text();
      let formatted = rawText;
      try {
        formatted = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // Keep plain text response if not JSON.
      }
      setTryResult({ status: res.status, latencyMs, body: formatted });
    } catch (err) {
      setTryError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <article className="bg-panel">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full min-w-0 cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-ink-1/[0.025] sm:items-center dark:hover:bg-white/[0.03]"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:shrink-0">
            <span
              className={`inline-flex w-14 shrink-0 items-center justify-center rounded-md px-1.5 py-0.5 text-center font-mono text-[11px] font-bold ${methodBadgeClass(endpoint.method)}`}
            >
              {endpoint.method}
            </span>
            <code className="break-all font-mono text-[13px] font-semibold text-ink-1 select-text sm:break-normal">
              {endpoint.path}
            </code>
          </div>
          <span className="min-w-0 text-xs leading-snug text-ink-2 line-clamp-2 sm:text-[13px]">
            {endpoint.summary}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 pt-0.5 sm:pt-0">
          <span className="hidden text-[11px] font-medium whitespace-nowrap text-ink-3 sm:inline">
            {endpoint.authLabel}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`h-4 w-4 text-ink-3 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {expanded && (
        <div className="space-y-4 border-t border-border bg-panel-2/25 px-4 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex rounded-md bg-panel-2 px-2 py-0.5 text-[11px] font-medium text-ink-2 sm:hidden">
              {endpoint.authLabel}
            </span>
            {endpoint.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-panel-2 px-2 py-0.5 text-[11px] font-medium text-ink-3"
              >
                {tag}
              </span>
            ))}
          </div>

          {endpoint.description && (
            <p className="text-[13px] leading-relaxed text-ink-2">{endpoint.description}</p>
          )}

          {/* Parameters */}
          {endpoint.parameters.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-ink-2">Parameters</h3>
              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-panel">
                {endpoint.parameters.map((param) => (
                  <div
                    key={`${param.in}:${param.name}`}
                    className="flex flex-col gap-1 px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono font-semibold text-ink-1">{param.name}</code>
                      <span className="rounded-md bg-panel-2 px-1.5 py-0.5 font-mono text-[10px] text-ink-3">
                        {param.in}
                      </span>
                      {param.required && (
                        <span className="rounded-md bg-coral-100 px-1.5 py-0.5 text-[10px] font-semibold text-coral-600 dark:text-coral-500">
                          required
                        </span>
                      )}
                    </div>
                    <span className="text-ink-2">
                      {param.description ??
                        (typeof param.schema?.type === "string" ? param.schema.type : "string")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Request & Response Schemas */}
          {(endpoint.requestSchema || endpoint.responses.length > 0) && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-ink-2">Schemas</h3>
              {endpoint.requestSchema && (
                <details className="overflow-hidden rounded-lg border border-border bg-panel">
                  <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-ink-1">
                    Request body (application/json)
                  </summary>
                  <pre className="overflow-x-auto border-t border-white/10 bg-[#0c0c0e] p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                    <code>{JSON.stringify(endpoint.requestSchema, null, 2)}</code>
                  </pre>
                </details>
              )}
              {endpoint.responses.map((resp) => (
                <details
                  key={resp.status}
                  className="overflow-hidden rounded-lg border border-border bg-panel"
                >
                  <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-semibold text-ink-1">
                    <span className="font-mono tabular-nums">{resp.status}</span>
                    <span className="font-normal text-ink-2">{resp.description || "Response"}</span>
                  </summary>
                  {resp.schema ? (
                    <pre className="overflow-x-auto border-t border-white/10 bg-[#0c0c0e] p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                      <code>{JSON.stringify(resp.schema, null, 2)}</code>
                    </pre>
                  ) : (
                    <p className="border-t border-border px-3 py-2 text-xs text-ink-3">
                      No JSON body schema declared.
                    </p>
                  )}
                </details>
              ))}
            </div>
          )}

          {/* Sextant Non-Inverting #0c0c0e Code Well */}
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0c0c0e] text-zinc-200 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.02] px-3 py-2">
              <div
                role="tablist"
                aria-label="Code examples"
                className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-white/10 bg-black/40 p-0.5"
              >
                {CODE_TABS.map((tab) => {
                  const active = codeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCodeTab(tab)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                        active
                          ? "bg-white/15 text-white ring-1 ring-white/15"
                          : "text-zinc-400 hover:text-zinc-100"
                      }`}
                    >
                      {tab}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  void handleCopy();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition-colors hover:bg-white/10"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-up" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-200">
              <code>{snippet}</code>
            </pre>
          </div>

          {/* Controlled Try-It Panel */}
          <div className="rounded-xl border border-border bg-panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold text-ink-1">
                <Terminal
                  className="h-3.5 w-3.5 text-coral-600 dark:text-coral-500"
                  aria-hidden="true"
                />
                Try it live
              </h3>
              <span className="text-[11px] text-ink-3">Tokens stay in memory only</span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {pathParams.map((param) => (
                <label key={`path:${param.name}`} className="block space-y-1">
                  <span className="font-mono text-[11px] font-medium text-ink-2">
                    path:{param.name}
                    {param.required ? " *" : ""}
                  </span>
                  <input
                    type="text"
                    value={paramValues[param.name] ?? ""}
                    onChange={(e) =>
                      setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                    }
                    placeholder={param.name}
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel px-3 font-mono text-xs text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none"
                  />
                </label>
              ))}

              {queryParams.map((param) => (
                <label key={`query:${param.name}`} className="block space-y-1">
                  <span className="font-mono text-[11px] font-medium text-ink-2">
                    query:{param.name}
                  </span>
                  <input
                    type="text"
                    value={paramValues[param.name] ?? ""}
                    onChange={(e) =>
                      setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                    }
                    placeholder={param.description ?? param.name}
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel px-3 font-mono text-xs text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none"
                  />
                </label>
              ))}

              {endpoint.requiresAuth && (
                <label className="block space-y-1 sm:col-span-2">
                  <span className="font-mono text-[11px] font-medium text-ink-2">
                    Bearer token (optional — uses active session cookie if blank)
                  </span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={bearerToken}
                    onChange={(e) => setBearerToken(e.target.value)}
                    placeholder={endpoint.isAdminPath ? "sk_admin_..." : "sk_live_..."}
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel px-3 font-mono text-xs text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none"
                  />
                </label>
              )}

              {hasBody && (
                <div className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`idem-${endpoint.id}`}
                      className="font-mono text-[11px] font-medium text-ink-2"
                    >
                      Idempotency-Key (optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setIdempotencyKey(crypto.randomUUID())}
                      className="cursor-pointer text-[11px] font-medium text-coral-600 transition-colors hover:text-coral-500 dark:text-coral-500"
                    >
                      Generate UUID
                    </button>
                  </div>
                  <input
                    id={`idem-${endpoint.id}`}
                    type="text"
                    value={idempotencyKey}
                    onChange={(e) => setIdempotencyKey(e.target.value)}
                    placeholder="UUID or 8-128 character key"
                    className="h-9 w-full rounded-lg border border-border-strong bg-panel px-3 font-mono text-xs text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none"
                  />
                </div>
              )}

              {hasBody && (
                <label className="block space-y-1 sm:col-span-2">
                  <span className="font-mono text-[11px] font-medium text-ink-2">JSON body</span>
                  <textarea
                    rows={5}
                    value={requestBodyText}
                    onChange={(e) => setRequestBodyText(e.target.value)}
                    className="w-full rounded-lg border border-border-strong bg-panel p-3 font-mono text-xs text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none"
                  />
                </label>
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={sending}
                onClick={() => {
                  void handleSendRequest();
                }}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-ink-1 px-3.5 text-xs font-semibold text-page transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Send request
              </button>
              {tryResult && (
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${statusBadgeClass(tryResult.status)}`}
                  >
                    HTTP {tryResult.status}
                  </span>
                  <span className="font-mono text-[11px] text-ink-3 tabular-nums">
                    {tryResult.latencyMs} ms
                  </span>
                </div>
              )}
            </div>

            {tryError && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 rounded-lg border border-down/30 bg-down/10 px-3 py-2 text-xs text-down"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tryError}</span>
              </div>
            )}

            {tryResult && (
              <pre className="mt-3 max-h-80 overflow-auto rounded-lg border border-white/10 bg-[#0c0c0e] p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
                <code>{tryResult.body || "(empty body)"}</code>
              </pre>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

function ApiDocsPage() {
  const session = useSessionQuery();
  const isAdmin = Boolean(session.data?.isAdmin);

  const [plane, setPlane] = useState<Plane>("product");
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<(typeof FILTER_METHODS)[number]>("ALL");
  const [selectedTag, setSelectedTag] = useState<string>("ALL");

  const activePlane: Plane = isAdmin ? plane : "product";
  const specUrl = activePlane === "admin" ? "/api/admin/openapi.json" : "/api/openapi.json";

  const specQuery = useQuery<OpenApiDocument>({
    queryKey: ["openapi-spec", activePlane],
    queryFn: async ({ signal }) => {
      const res = await fetch(specUrl, { signal, headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(`Failed to load ${specUrl} (HTTP ${res.status})`);
      return await res.json<OpenApiDocument>();
    },
    staleTime: 60_000,
    retry: false,
  });

  const endpoints = useMemo(
    () => (specQuery.data ? parseEndpoints(specQuery.data) : []),
    [specQuery.data],
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const ep of endpoints) {
      for (const t of ep.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [endpoints]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return endpoints.filter((ep) => {
      if (methodFilter !== "ALL" && ep.method !== methodFilter) return false;
      if (selectedTag !== "ALL" && !ep.tags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.description.toLowerCase().includes(q) ||
        ep.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [endpoints, methodFilter, selectedTag, search]);

  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : (specQuery.data?.servers?.[0]?.url ?? "http://localhost:3000");

  return (
    <div className="w-full max-w-5xl min-w-0">
      {/* Console / Developer Tool Header */}
      <div className="border-b border-border pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-ink-1">API Reference</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-ink-2">
          Live OpenAPI 3.1.0 specification generated directly from Sextant&apos;s Zod
          contracts—self-hosted with zero external CDNs, ready for TypeScript SDK generation and
          agent discovery.
        </p>

        {/* Horizontal Monospace Meta Strip & Direct Links */}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-xs text-ink-3">
          <span>OpenAPI {specQuery.data?.openapi ?? "3.1.0"}</span>
          <span aria-hidden="true">·</span>
          <span>Zod v4 Native</span>
          <span aria-hidden="true">·</span>
          <span>Self-Hosted</span>
          <div className="flex flex-wrap items-center gap-2 font-sans">
            <a
              href={specUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-panel px-2.5 py-1 font-mono text-xs font-medium text-ink-1 transition-colors hover:border-border-strong"
            >
              <span>{specUrl}</span>
              <ExternalLink className="h-3 w-3 text-ink-3" aria-hidden="true" />
            </a>
            <a
              href="/agent.md"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-border bg-panel px-2.5 py-1 font-mono text-xs font-medium text-ink-1 transition-colors hover:border-border-strong"
            >
              <span>/agent.md</span>
              <ExternalLink className="h-3 w-3 text-ink-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Admin Plane Segmented Track */}
        {isAdmin && (
          <div className="mt-4 inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-border bg-panel-2 p-0.5">
            <button
              type="button"
              onClick={() => {
                setPlane("product");
                setSelectedTag("ALL");
              }}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePlane === "product"
                  ? "bg-panel text-ink-1 shadow-xs"
                  : "text-ink-3 hover:text-ink-1"
              }`}
            >
              Product API
            </button>
            <button
              type="button"
              onClick={() => {
                setPlane("admin");
                setSelectedTag("ALL");
              }}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                activePlane === "admin"
                  ? "bg-panel text-ink-1 shadow-xs"
                  : "text-ink-3 hover:text-ink-1"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Admin Control Plane
            </button>
          </div>
        )}
      </div>

      {/* Consolidated Filter Bar */}
      <div className="mt-5 space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-3"
            />
            <input
              type="search"
              aria-label="Filter API endpoints"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search paths, summaries, tags..."
              className="h-9 w-full rounded-lg border border-border-strong bg-panel pr-3 pl-9 text-xs text-ink-1 placeholder:text-ink-3 focus-visible:ring-2 focus-visible:ring-coral-500/30 focus-visible:outline-none sm:text-[13px]"
            />
          </div>
          <div
            role="group"
            aria-label="Filter by HTTP method"
            className="inline-flex max-w-full flex-wrap items-center gap-0.5 self-start rounded-lg border border-border bg-panel-2 p-0.5 sm:self-auto"
          >
            {FILTER_METHODS.map((method) => {
              const active = methodFilter === method;
              return (
                <button
                  key={method}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setMethodFilter(method)}
                  className={`h-8 cursor-pointer rounded-md px-2.5 font-mono text-xs font-semibold transition-colors ${
                    active ? "bg-ink-1 text-page shadow-xs" : "text-ink-2 hover:text-ink-1"
                  }`}
                >
                  {method}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quiet Borderless Tag Tabs */}
        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1" aria-label="Filter by tag">
            <button
              type="button"
              onClick={() => setSelectedTag("ALL")}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs transition-colors ${
                selectedTag === "ALL"
                  ? "bg-coral-100 font-semibold text-coral-600 dark:text-coral-500"
                  : "font-medium text-ink-3 hover:bg-panel-2 hover:text-ink-1"
              }`}
            >
              All ({endpoints.length})
            </button>
            {allTags.map((tag) => {
              const active = selectedTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`cursor-pointer rounded-md px-2.5 py-1 text-xs transition-colors ${
                    active
                      ? "bg-coral-100 font-semibold text-coral-600 dark:text-coral-500"
                      : "font-medium text-ink-3 hover:bg-panel-2 hover:text-ink-1"
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Unified Single-Container Endpoint List */}
      <div className="mt-5">
        {specQuery.isLoading && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-panel p-5 text-sm text-ink-2">
            <Loader2
              className="h-4 w-4 animate-spin text-coral-600 dark:text-coral-500"
              aria-hidden="true"
            />
            <span>
              Loading live OpenAPI specification from <code className="font-mono">{specUrl}</code>…
            </span>
          </div>
        )}

        {specQuery.isError && (
          <div
            role="alert"
            className="flex items-center gap-3 rounded-xl border border-down/30 bg-down/10 p-5 text-sm text-down"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {specQuery.error instanceof Error
                ? specQuery.error.message
                : "Could not load OpenAPI specification."}
            </span>
          </div>
        )}

        {!specQuery.isLoading && !specQuery.isError && filtered.length === 0 && (
          <div className="rounded-xl border border-border bg-panel p-5 text-sm text-ink-2">
            No endpoints match the current filter. Clear the search or select another HTTP method.
          </div>
        )}

        {specQuery.data && filtered.length > 0 && (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel">
            {filtered.map((endpoint) => (
              <EndpointCard
                key={endpoint.id}
                endpoint={endpoint}
                doc={specQuery.data}
                origin={origin}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
