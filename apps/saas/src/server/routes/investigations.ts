import { capabilities } from "@sextant/site-config";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  adminProfile,
  operatorReports,
  keyCreated,
  keyList,
  keyRequest,
  reportList,
  reportName,
  reportPage,
  reportQuery,
  reports,
  revokeKey,
  visibleReports,
  type Report,
  type ReportQuery,
} from "../../lib/admin-contract";
import { getStore } from "../data";
import { withDataContext } from "../data/context";
import { getEnv } from "../env";
import {
  generateApiKey,
  hashApiKey,
  isAdmin,
  requireUser,
  type ApiApp,
  type AppContext,
} from "../http-context";
import { listJobMetadata } from "../jobs";

type Actor = {
  actorId: string;
  channel: "session" | "api" | "mcp";
  keyId: string | null;
  requestId: string;
  allowed: Report[];
};

async function actor(c: AppContext): Promise<Actor | null> {
  const requestId = c.res.headers.get("X-Request-Id")!;
  const header = c.req.header("authorization");
  const mcp = c.req.path === "/api/admin/mcp";
  if (header === undefined && !mcp) {
    const session = await requireUser(c.req.raw);
    if (!session || !adminProfile(session.user.role)) return null;
    if (!isAdmin(session) && !c.req.path.startsWith("/api/admin/reports")) return null;
    return {
      actorId: session.user.id,
      keyId: null,
      channel: "session",
      requestId,
      allowed: operatorReports(session.user.role, capabilities),
    };
  }
  if (!header || !/^Bearer sk_admin_[a-f0-9]{32}$/.test(header)) return null;
  const store = getStore();
  const key = await store.investigations.key(await hashApiKey(header.slice(7)));
  if (!key) return null;
  const user = await store.users.find(key.userId);
  if (
    !user ||
    user.deletionStartedAt !== null ||
    adminProfile(user.role) !== "admin" ||
    (user.banned && (!user.banExpires || user.banExpires.getTime() > Date.now()))
  )
    return null;
  return {
    actorId: user.id,
    keyId: key.id,
    channel: mcp ? "mcp" : "api",
    requestId,
    allowed: visibleReports(capabilities, key.scopes),
  };
}

const pageOffset = z
  .string()
  .regex(/^[0-9]{1,7}$/)
  .default("0")
  .transform(Number);
const sizeLimit = bodyLimit({
  maxSize: 8192,
  onError: (c) => c.json({ error: "request too large" }, 413),
});

async function readReport(who: Actor, name: Report, query: ReportQuery) {
  const store = getStore().investigations;
  const entry = { ...who, operation: name };
  if (!who.allowed.includes(name)) {
    await store.audit({ ...entry, outcome: "denied" });
    return null;
  }
  try {
    const result =
      name === "jobs"
        ? await listJobMetadata(query.cursor, query.q)
        : await store.read(
            name,
            query.q,
            pageOffset.parse(query.cursor),
            who.allowed.includes("ledger"),
          );
    const page = reportPage.parse(result);
    await store.audit({ ...entry, outcome: "ok" });
    return page;
  } catch {
    await store.audit({ ...entry, outcome: "failed" });
    throw new Error("Report unavailable");
  }
}

async function handleMcp(c: AppContext, who: Actor) {
  const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
  const { StreamableHTTPTransport } = await import("@hono/mcp");
  const server = new McpServer({ name: "sextant-admin", version: "1.0.0" });
  for (const name of who.allowed) {
    server.registerTool(
      `admin_${name}`,
      {
        description: `Read ${reports[name].title}. Amounts use minor units. Timestamps use epoch milliseconds.`,
        inputSchema: reportQuery,
        outputSchema: reportPage,
        annotations: { readOnlyHint: true },
      },
      async (query) => {
        // An SSE response can outlive the HTTP handler and its PostgreSQL pool.
        try {
          const page = await withDataContext(async () => {
            const current = await actor(c);
            if (!current || current.keyId !== who.keyId) return null;
            return readReport(current, name, query);
          });
          if (page)
            return {
              content: [{ type: "text", text: JSON.stringify(page) }],
              structuredContent: page,
            };
        } catch {
          // The SDK forwards thrown messages to the caller. Keep driver diagnostics private.
        }
        return { isError: true, content: [{ type: "text", text: "Report unavailable" }] };
      },
    );
  }
  const transport = new StreamableHTTPTransport({
    enableJsonResponse: c.req.header("accept") !== "text/event-stream",
  });
  await server.connect(transport);
  const response = await transport.handleRequest(c);
  return response ?? c.body(null, 202);
}

export function registerInvestigations(app: ApiApp) {
  app.use("/api/admin/*", async (c, next) => {
    const path = c.req.path;
    const origin = c.req.header("origin");
    const keyOnly = path === "/api/admin/mcp";
    const report = path === "/api/admin/reports" || path.startsWith("/api/admin/reports/");
    if (c.req.header("authorization") !== undefined && !report && !keyOnly)
      return c.json({ error: "Human session required" }, 403);
    if (
      (origin !== undefined || (path.startsWith("/api/admin/keys") && c.req.method !== "GET")) &&
      origin !== getEnv().PUBLIC_SITE_URL
    )
      return c.json({ error: "Invalid origin" }, 403);
    await next();
  });
  app.get("/api/admin/reports", async (c) => {
    const who = await actor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    return c.json(reportList.parse({ reports: who.allowed }));
  });
  app.get("/api/admin/reports/:name", async (c) => {
    const who = await actor(c);
    if (!who) return c.json({ error: "Forbidden" }, 403);
    const name = reportName.safeParse(c.req.param("name"));
    if (!name.success) return c.json({ error: "Unavailable" }, 404);
    const query = reportQuery.safeParse(c.req.query());
    if (
      !query.success ||
      (name.data !== "jobs" && !pageOffset.safeParse(query.data.cursor).success)
    )
      return c.json({ error: "Invalid filter or cursor" }, 400);
    const page = await readReport(who, name.data, query.data);
    return page ? c.json(page) : c.json({ error: "Unavailable" }, 404);
  });
  app.post("/api/admin/mcp", sizeLimit, async (c) => {
    const who = await actor(c);
    if (!who || who.channel !== "mcp") return c.json({ error: "Admin key required" }, 401);
    return handleMcp(c, who);
  });
  app.get("/api/admin/keys", async (c) => {
    const who = await actor(c);
    if (!who || who.channel !== "session") return c.json({ error: "Forbidden" }, 403);
    const offset = pageOffset.safeParse(c.req.query("cursor"));
    if (!offset.success) return c.json({ error: "Invalid cursor" }, 400);
    return c.json(
      keyList.parse(await getStore().investigations.listKeys(who.actorId, offset.data)),
    );
  });
  app.post("/api/admin/keys", sizeLimit, async (c) => {
    const who = await actor(c);
    if (!who || who.channel !== "session") return c.json({ error: "Forbidden" }, 403);
    const input = keyRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Enter a name, duration and read scopes" }, 400);
    const { name, days, scopes } = input.data;
    const allowed = visibleReports(capabilities, scopes);
    if (allowed.length !== scopes.length) return c.json({ error: "Invalid scopes" }, 400);
    const id = crypto.randomUUID();
    const secret = generateApiKey("sk_admin_");
    await getStore().investigations.createKey(
      {
        id,
        name,
        hash: await hashApiKey(secret),
        scopes: allowed,
        expiresAt: Date.now() + days * 86400000,
      },
      { ...who, keyId: id, operation: "key.create", outcome: "ok" },
    );
    return c.json(keyCreated.parse({ id, secret }), 201);
  });
  app.post("/api/admin/keys/revoke", sizeLimit, async (c) => {
    const who = await actor(c);
    if (!who || who.channel !== "session") return c.json({ error: "Forbidden" }, 403);
    const input = revokeKey.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: "Invalid key identifier" }, 400);
    const id = input.data.id;
    await getStore().investigations.revokeKey(id, {
      ...who,
      keyId: id,
      operation: "key.revoke",
      outcome: "ok",
    });
    return c.json({ ok: true });
  });
}
