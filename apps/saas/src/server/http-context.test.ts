import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findUser: vi.fn(),
  findKeyByHash: vi.fn(),
  touchKey: vi.fn(),
}));

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
}));
vi.mock("./auth", () => ({
  getAuth: () => ({ api: { getSession: mocks.getSession } }),
}));
vi.mock("./data", () => ({
  getStore: () => ({
    users: { find: mocks.findUser },
    keys: { findByHash: mocks.findKeyByHash, touch: mocks.touchKey },
  }),
}));

import { actorHasScope, generateApiKey, hashApiKey, requireActor } from "./http-context";

beforeEach(() => {
  vi.resetAllMocks();
});

test("requireActor authenticates valid Bearer API keys and rejects invalid Bearer headers without falling back", async () => {
  const rawKey = generateApiKey();
  const expectedHash = await hashApiKey(rawKey);
  mocks.findKeyByHash.mockImplementation(async (hash: string) =>
    hash === expectedHash ? { id: "key_1", userId: "user_42", revokedAt: null } : null,
  );
  mocks.findUser.mockResolvedValue({
    id: "user_42",
    role: "user",
    banned: false,
    banExpires: null,
    deletionStartedAt: null,
  });

  const okReq = new Request("https://app.example.test/api/ai/tasks", {
    headers: { Authorization: `Bearer ${rawKey}` },
  });
  expect(await requireActor(okReq, { allowApiKey: true })).toEqual({
    userId: "user_42",
    authType: "api_key",
    keyId: "key_1",
    scopes: null,
  });
  expect(mocks.touchKey).toHaveBeenCalledWith("key_1");

  const badReq = new Request("https://app.example.test/api/ai/tasks", {
    headers: { Authorization: "Bearer sk_live_invalid" },
  });
  expect(await requireActor(badReq, { allowApiKey: true })).toBeNull();
  expect(mocks.getSession).not.toHaveBeenCalled();
});

test("requireActor parses stored key scopes and enforces actorHasScope", async () => {
  const rawKey = generateApiKey();
  const expectedHash = await hashApiKey(rawKey);
  mocks.findKeyByHash.mockImplementation(async (hash: string) =>
    hash === expectedHash
      ? { id: "key_2", userId: "user_42", revokedAt: null, scopes: '["read","files"]' }
      : null,
  );
  mocks.findUser.mockResolvedValue({
    id: "user_42",
    role: "user",
    banned: false,
    banExpires: null,
    deletionStartedAt: null,
  });

  const actor = await requireActor(
    new Request("https://app.example.test/api/files", {
      headers: { Authorization: `Bearer ${rawKey}` },
    }),
    { allowApiKey: true },
  );
  expect(actor).toEqual({
    userId: "user_42",
    authType: "api_key",
    keyId: "key_2",
    scopes: ["read", "files"],
  });
  expect(actorHasScope(actor!, "read")).toBe(true);
  expect(actorHasScope(actor!, ["ai", "files"])).toBe(true);
  expect(actorHasScope(actor!, "credits")).toBe(false);
});
