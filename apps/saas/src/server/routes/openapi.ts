import { capabilities } from "@sextant/site-config";
import { operatorReports, visibleAdminKeyScopes, visibleReports } from "../../lib/admin-contract";
import { configuredOrigin } from "../../lib/public-seo";
import { resolveAdminActor } from "../admin-engine";
import { getEnv } from "../env";
import type { ApiApp } from "../http-context";
import { buildAdminOpenApi, buildPublicOpenApi } from "../openapi";

export function registerOpenApiRoutes(app: ApiApp): void {
  app.get("/api/openapi.json", (c) => {
    const env = getEnv();
    if (env.NO_INDEX !== "true") {
      c.header("Cache-Control", "public, max-age=60");
    }
    const origin = configuredOrigin(env.PUBLIC_SITE_URL) ?? new URL(c.req.url).origin;
    const spec = buildPublicOpenApi({
      origin,
      capabilities,
    });
    return c.json(spec, 200);
  });

  app.get("/api/admin/openapi.json", async (c) => {
    const actor = await resolveAdminActor(c);
    if (!actor) {
      return c.json({ error: "Forbidden" }, 403);
    }

    const env = getEnv();
    const origin = configuredOrigin(env.PUBLIC_SITE_URL) ?? new URL(c.req.url).origin;
    const isFullSession = actor.channel === "session" && actor.isFullAdmin;
    const allowedReports =
      actor.channel === "session"
        ? operatorReports(actor.role, capabilities)
        : visibleReports(capabilities, actor.scopes ?? []);
    const allowedScopes = isFullSession
      ? visibleAdminKeyScopes(capabilities)
      : actor.channel === "session"
        ? visibleAdminKeyScopes(
            capabilities,
            allowedReports.map((report) => (report === "audit" ? "audit:read" : report)),
          )
        : visibleAdminKeyScopes(capabilities, actor.scopes ?? []);

    const spec = buildAdminOpenApi({
      origin,
      capabilities,
      isFullSession,
      allowedReports,
      allowedScopes,
      includeMcp: actor.channel !== "session",
    });
    c.header("Cache-Control", "no-store");
    return c.json(spec, 200);
  });
}
