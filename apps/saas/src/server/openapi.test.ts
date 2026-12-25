import { defineCapabilities, presetCapabilities, type Capabilities } from "@sextant/site-config";
import { describe, expect, it } from "vitest";
import { reportNames, visibleAdminKeyScopes } from "../lib/admin-contract";
import { buildAdminOpenApi, buildPublicOpenApi, toOpenApiSchema } from "./openapi";
import { adminCreditAdjustSchema } from "./api";

const ALL_CAPABILITIES: Capabilities = presetCapabilities("full");

function hasNestedDollarSchema(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(hasNestedDollarSchema);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("$schema" in record) return true;
    return Object.values(record).some(hasNestedDollarSchema);
  }
  return false;
}

describe("OpenAPI 3.1.0 generator", () => {
  it("builds a valid public OpenAPI 3.1.0 document with zero /api/admin/ paths and no nested $schema keys", () => {
    const doc = buildPublicOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
    });

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.servers).toEqual([{ url: "https://example.com" }]);
    expect(doc.components.securitySchemes).toHaveProperty("cookieAuth");
    expect(doc.components.securitySchemes).toHaveProperty("bearerUserKey");
    expect(doc.components.securitySchemes).toHaveProperty("opsToken");

    const paths = Object.keys(doc.paths);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths.some((p) => p.startsWith("/api/admin/"))).toBe(false);

    // Path parameters use OpenAPI {param} syntax instead of Hono :param syntax.
    expect(paths.some((p) => p.includes(":"))).toBe(false);
    expect(paths.some((p) => p.includes("?"))).toBe(false);
    expect(doc.paths["/api/orders/{id}"]?.get).toBeDefined();
    expect(doc.paths["/api/account/avatar/image"]?.get).toBeDefined();

    // Verify no $schema noise anywhere inside generated request/response schemas.
    expect(hasNestedDollarSchema(doc.paths)).toBe(false);

    // Spot-check Zod v4 native JSON schema conversion.
    const creditAdjustJson = toOpenApiSchema(adminCreditAdjustSchema);
    expect(creditAdjustJson.type).toBe("object");
    expect(creditAdjustJson.$schema).toBeUndefined();
    expect(creditAdjustJson.properties).toHaveProperty("delta");
  });

  it("filters out disabled capabilities from public paths", () => {
    const minimalCaps = defineCapabilities({
      billing: false,
      credits: false,
      apiKeys: false,
      files: false,
      ai: false,
      cache: false,
      newsletter: false,
    });

    const doc = buildPublicOpenApi({
      origin: "https://example.com",
      capabilities: minimalCaps,
    });

    const paths = Object.keys(doc.paths);
    // Disabled capability paths must be completely absent.
    expect(
      paths.some(
        (p) =>
          p.startsWith("/api/checkout") ||
          p.startsWith("/api/products") ||
          p.startsWith("/api/orders") ||
          p.startsWith("/api/webhooks/"),
      ),
    ).toBe(false);
    expect(paths.some((p) => p.startsWith("/api/credits") || p.startsWith("/api/usage"))).toBe(
      false,
    );
    expect(paths.some((p) => p.startsWith("/api/keys"))).toBe(false);
    expect(
      paths.some((p) => p.startsWith("/api/files") || p.startsWith("/api/account/avatar")),
    ).toBe(false);
    expect(paths.some((p) => p.startsWith("/api/ai"))).toBe(false);
    expect(paths.some((p) => p.startsWith("/api/cache"))).toBe(false);
    expect(paths.some((p) => p.startsWith("/api/newsletter"))).toBe(false);

    // Core non-capability endpoints remain present.
    expect(doc.paths["/api/health"]?.get).toBeDefined();
    expect(doc.paths["/api/ready"]?.get).toBeDefined();
    expect(doc.paths["/api/openapi.json"]?.get).toBeDefined();
    expect(doc.paths["/api/session"]?.get).toBeDefined();
  });

  it("includes HUMAN_ONLY endpoints for full human admin sessions", () => {
    const doc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
      isFullSession: true,
      allowedReports: [...reportNames],
      allowedScopes: visibleAdminKeyScopes(ALL_CAPABILITIES),
    });

    expect(doc.openapi).toBe("3.1.0");
    expect(doc.components.securitySchemes).toHaveProperty("cookieAuth");
    expect(doc.components.securitySchemes).toHaveProperty("bearerAdminKey");

    const paths = Object.keys(doc.paths);
    expect(paths.every((p) => p.startsWith("/api/admin/"))).toBe(true);
    expect(doc.paths["/api/admin/keys"]?.get).toBeDefined();
    expect(doc.paths["/api/admin/keys"]?.post).toBeDefined();
    expect(doc.paths["/api/admin/approvals/{id}/approve"]?.post).toBeDefined();
    expect(doc.paths["/api/admin/approvals/{id}/reject"]?.post).toBeDefined();
    expect(doc.paths["/api/admin/credits/adjust"]?.post).toBeDefined();
    expect(hasNestedDollarSchema(doc.paths)).toBe(false);
  });

  it("strictly scopes admin OpenAPI output for machine keys with limited scopes", () => {
    const doc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
      isFullSession: false,
      allowedReports: ["orders"],
      allowedScopes: ["orders", "overview"],
    });

    const paths = Object.keys(doc.paths).sort();
    expect(paths).toEqual([
      "/api/admin/openapi.json",
      "/api/admin/overview",
      "/api/admin/reports",
      "/api/admin/reports/{name}",
      "/api/admin/schema",
    ]);

    // Human-only and ungranted scope endpoints must not appear.
    expect(doc.paths["/api/admin/keys"]).toBeUndefined();
    expect(doc.paths["/api/admin/credits/adjust"]).toBeUndefined();
    expect(doc.paths["/api/admin/approvals/{id}/approve"]).toBeUndefined();

    // Report path parameter enum must be narrowed strictly to ["orders"].
    const reportOp = doc.paths["/api/admin/reports/{name}"]?.get as {
      parameters?: Array<{ name: string; in: string; schema?: { enum?: string[] } }>;
    };
    const nameParam = reportOp.parameters?.find((p) => p.name === "name" && p.in === "path");
    expect(nameParam?.schema?.enum).toEqual(["orders"]);
  });

  it("marks removed legacy synchronous AI endpoints as deprecated 410 Gone", () => {
    const doc = buildPublicOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
    });

    const removedPaths = [
      "/api/ai/summarize",
      "/api/ai/translate",
      "/api/ai/chat",
      "/api/ai/image",
      "/api/ai/edit-image",
    ];

    for (const path of removedPaths) {
      const op = doc.paths[path]?.post as
        { deprecated?: boolean; responses?: Record<string, unknown> } | undefined;
      expect(op, `Missing operation for ${path}`).toBeDefined();
      expect(op?.deprecated).toBe(true);
      expect(op?.responses).toHaveProperty("410");
      expect(op?.responses).not.toHaveProperty("200");
    }
  });

  it("emits bearer-only security schemes on /api/mcp and /api/admin/mcp", () => {
    const publicDoc = buildPublicOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
    });
    const userMcpOp = publicDoc.paths["/api/mcp"]?.post as {
      security?: Record<string, string[]>[];
    };
    expect(userMcpOp.security).toEqual([{ bearerUserKey: [] }]);

    const adminDoc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
      isFullSession: true,
      allowedReports: [...reportNames],
      allowedScopes: visibleAdminKeyScopes(ALL_CAPABILITIES),
      includeMcp: true,
    });
    const adminMcpOp = adminDoc.paths["/api/admin/mcp"]?.post as {
      security?: Record<string, string[]>[];
    };
    expect(adminMcpOp.security).toEqual([{ bearerAdminKey: [] }]);
  });

  it("matches runtime human-session auth and { entries } response schemas for payment alerts and newsletter lists", () => {
    const fullAdminDoc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
      isFullSession: true,
      allowedReports: [...reportNames],
      allowedScopes: visibleAdminKeyScopes(ALL_CAPABILITIES),
    });

    for (const path of ["/api/admin/payment-alerts", "/api/admin/newsletter"]) {
      const op = fullAdminDoc.paths[path]?.get as {
        security?: Record<string, string[]>[];
        "x-human-only"?: boolean;
        responses?: {
          "200"?: {
            content?: {
              "application/json"?: {
                schema?: { properties?: Record<string, unknown> };
              };
            };
          };
        };
      };
      expect(op, `Missing operation for ${path}`).toBeDefined();
      expect(op.security).toEqual([{ cookieAuth: [] }]);
      expect(op["x-human-only"]).toBe(true);
      const props = op.responses?.["200"]?.content?.["application/json"]?.schema?.properties;
      expect(props).toHaveProperty("entries");
    }

    const scopedKeyDoc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: ALL_CAPABILITIES,
      isFullSession: false,
      allowedReports: ["alerts", "newsletter"],
      allowedScopes: ["alerts", "newsletter"],
    });
    expect(scopedKeyDoc.paths["/api/admin/payment-alerts"]).toBeUndefined();
    expect(scopedKeyDoc.paths["/api/admin/newsletter"]).toBeUndefined();
  });
});
