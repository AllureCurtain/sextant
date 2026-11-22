import { afterEach, expect, test, vi } from "vitest";
import { handleAuthRequest, logAuthEvent, safeAuthFailure } from "./auth-diagnostics";
import { authLogger } from "./auth-log";

afterEach(() => vi.restoreAllMocks());

const metadata = {
  requestId: "f1663f4d-ad33-41aa-b059-03cbb4fe1bc4",
  environment: "staging",
  revision: "configured-revision",
};
const providers = { google: true, github: false };

test("callback failures expose one safe reference and discard arbitrary provider query data", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const response = await handleAuthRequest(
    new Request("https://example.com/api/auth/callback/google?state=private-state"),
    metadata,
    providers,
    async () =>
      new Response(null, {
        status: 302,
        headers: {
          Location:
            "https://example.com/login?error=access_denied&error_description=private-email&state=private-state",
          "Set-Cookie": "state=; Max-Age=0",
        },
      }),
  );
  const destination = new URL(response.headers.get("Location")!);
  expect(Object.fromEntries(destination.searchParams)).toEqual({
    error: "access_denied",
    reference: metadata.requestId,
    provider: "google",
  });
  expect(response.headers.get("Set-Cookie")).toBe("state=; Max-Age=0");
  const entries = log.mock.calls.map(([entry]) => JSON.parse(entry));
  expect(entries.at(-1)).toMatchObject({
    ...metadata,
    provider: "google",
    providerConfigured: true,
    stage: "authorization",
    outcome: "failure",
    code: "access_denied",
    status: 302,
  });
  expect(JSON.stringify(entries)).not.toContain("private-");
});

test("unknown errors and thrown provider payloads never enter logs or error responses", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(safeAuthFailure("private-provider-payload")).toBe("auth_failed");
  expect(safeAuthFailure("toString")).toBe("auth_failed");
  const response = await handleAuthRequest(
    new Request("https://example.com/api/auth/sign-in/social", {
      method: "POST",
      body: JSON.stringify({ provider: "google", email: "private-email", state: "private-state" }),
    }),
    metadata,
    providers,
    async (context) => {
      const logger = authLogger(context);
      logger("error", "Failed to validate authorization code", {
        token: "private-token",
        password: "private-password",
      });
      throw new Error("private-provider-payload");
    },
  );
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private-");
  const text = JSON.stringify(log.mock.calls);
  expect(text).toContain("invalid_code");
  expect(text).toContain(metadata.requestId);
  expect(text).not.toContain("private-");
});

test("successful authorization preserves provider redirects without logging URLs or request bodies", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const response = await handleAuthRequest(
    new Request("https://example.com/api/auth/sign-in/social", {
      method: "POST",
      body: JSON.stringify({ provider: "google", callbackURL: "private-callback" }),
    }),
    metadata,
    providers,
    async () => Response.redirect("https://accounts.google.com/authorize?state=private-state"),
  );
  expect(response.headers.get("Location")).toContain("state=private-state");
  expect(JSON.stringify(log.mock.calls)).not.toContain("private-");
  expect(JSON.parse(log.mock.calls.at(-1)![0])).toMatchObject({
    stage: "authorization",
    outcome: "success",
  });
});

test("event serialization excludes extra provider and user fields", () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  const entry = {
    event: "session_created" as const,
    stage: "session" as const,
    outcome: "success" as const,
    token: "private-token",
    userId: "private-user",
  };
  logAuthEvent({ ...metadata, provider: "google", stage: "callback" }, entry);
  expect(JSON.stringify(log.mock.calls)).not.toContain("private-");
});
