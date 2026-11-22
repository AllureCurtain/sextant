import { Hono } from "hono";
import { expect, test } from "vitest";
import { requestLogEntry } from "./request-log";

test.each([
  ["/api/health?source=sample-query", "/api/health", 200],
  ["/api/auth/sample-path?source=sample-query", "/api/auth/*", 200],
  ["/api/orders/sample-id", "/api/orders/:id", 200],
  ["/api/unknown/sample-path", "unmatched", 404],
] as const)("logs only safe metadata for %s", async (url, path, status) => {
  const app = new Hono();
  let entry: ReturnType<typeof requestLogEntry> | undefined;
  app.use("*", async (context, next) => {
    await next();
    entry = requestLogEntry(context, "request-id", "revision");
  });
  app.get("/api/health", (context) => context.text("ok"));
  app.use("/api/*", (_, next) => next());
  app.on(["GET", "POST"], "/api/auth/*", (context) => context.text("ok"));
  app.get("/api/orders/:id", (context) => context.text("ok"));
  await app.request(url);
  expect(entry).toEqual({ requestId: "request-id", path, status, revision: "revision" });
});
