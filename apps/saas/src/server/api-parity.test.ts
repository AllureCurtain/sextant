import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
}));

import { API_ROUTES } from "./api";
import app from "./app";

function normalizeContractPath(path: string): string {
  return path.split("?")[0]!;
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
});
