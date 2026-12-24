import { presetCapabilities } from "@sextant/site-config";
import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
}));

import { reportNames, visibleAdminKeyScopes } from "../lib/admin-contract";
import { API_ROUTES } from "./api";
import app from "./app";
import {
  API_ROUTE_SPECS,
  OPENAPI_ROUTE_KEYS,
  buildAdminOpenApi,
  buildPublicOpenApi,
} from "./openapi";

function normalizeContractPath(path: string): string {
  return path.split("?")[0]!;
}

function toOpenApiPath(path: string): string {
  return normalizeContractPath(path).replace(/:([A-Za-z0-9_]+)/g, "{$1}");
}

describe("API_ROUTES and Hono route registration parity", () => {
  const registeredConcreteRoutes = new Set(
    app.routes
      .filter((route) => route.method !== "ALL" && !route.path.includes("*"))
      .map((route) => `${route.method.toUpperCase()} ${route.path}`),
  );

  const contractRoutes = new Set(
    Object.values(API_ROUTES).map(
      (entry) => `${entry.method.toUpperCase()} ${normalizeContractPath(entry.path)}`,
    ),
  );

  it("mounts every documented API_ROUTES entry on the Hono app", () => {
    const missingFromApp = [...contractRoutes].filter(
      (signature) => !registeredConcreteRoutes.has(signature),
    );
    expect(missingFromApp).toEqual([]);
  });

  it("documents every concrete Hono API endpoint in API_ROUTES", () => {
    const undocumentedInApp = [...registeredConcreteRoutes].filter(
      (signature) => !contractRoutes.has(signature),
    );
    expect(undocumentedInApp).toEqual([]);
  });

  it("mounts Better Auth wildcard handlers under /api/auth/*", () => {
    const wildcardAuthMethods = app.routes
      .filter((route) => route.path === "/api/auth/*")
      .map((route) => route.method.toUpperCase())
      .sort();
    expect(wildcardAuthMethods).toEqual(["GET", "POST"]);
  });

  it("covers every API_ROUTES key in API_ROUTE_SPECS and OpenAPI 3.1.0 builders", () => {
    const apiRouteKeys = Object.keys(API_ROUTES).sort();
    expect([...OPENAPI_ROUTE_KEYS].sort()).toEqual(apiRouteKeys);

    const caps = presetCapabilities("full");
    const publicDoc = buildPublicOpenApi({ origin: "https://example.com", capabilities: caps });
    const adminDoc = buildAdminOpenApi({
      origin: "https://example.com",
      capabilities: caps,
      isFullSession: true,
      allowedReports: [...reportNames],
      allowedScopes: visibleAdminKeyScopes(caps),
    });

    for (const key of apiRouteKeys as (keyof typeof API_ROUTES)[]) {
      const route = API_ROUTES[key];
      const spec = API_ROUTE_SPECS[key];
      expect(spec).toBeDefined();

      const openApiPath = toOpenApiPath(route.path);
      const method = route.method.toLowerCase();
      const targetDoc = spec.plane === "admin" ? adminDoc : publicDoc;
      const op = targetDoc.paths[openApiPath]?.[method];
      expect(
        op,
        `Missing OpenAPI operation for ${key} (${route.method} ${openApiPath})`,
      ).toBeDefined();
      expect(op?.operationId).toBe(key);
      expect(op?.responses).toBeDefined();
    }
  });
});
