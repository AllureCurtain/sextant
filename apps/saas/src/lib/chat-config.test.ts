import { expect, it } from "vitest";
import { chatVisible, resolveChatConfig } from "./chat-config";
const websiteId = "00000000-0000-4000-8000-000000000001";
it("is off by default, retains legacy Crisp and honors explicit disable/selection", () => {
  expect(resolveChatConfig({})).toEqual({ provider: "none" });
  expect(resolveChatConfig({ CRISP_WEBSITE_ID: websiteId })).toMatchObject({
    provider: "crisp",
    websiteId,
  });
  expect(resolveChatConfig({ CHAT_PROVIDER: "none", CRISP_WEBSITE_ID: websiteId })).toEqual({
    provider: "none",
  });
  expect(resolveChatConfig({ CHAT_PROVIDER: "chatwoot", CRISP_WEBSITE_ID: websiteId })).toEqual({
    provider: "none",
  });
  expect(resolveChatConfig({ CHAT_PROVIDER: "unknown", CRISP_WEBSITE_ID: websiteId })).toEqual({
    provider: "none",
  });
});
it("validates origin, token and path configuration without leaking invalid values", () => {
  const valid = {
    CHAT_PROVIDER: "chatwoot",
    CHATWOOT_BASE_URL: "https://chat.example.org",
    CHATWOOT_WEBSITE_TOKEN: "test_inbox_token",
  };
  expect(resolveChatConfig(valid)).toMatchObject({ provider: "chatwoot", position: "right" });
  for (const base of [
    "http://chat.example.org",
    "https://user:pass@chat.example.org",
    "https://chat.example.org/path",
    "https://chat.example.org?secret=1",
    "javascript:alert(1)",
  ])
    expect(resolveChatConfig({ ...valid, CHATWOOT_BASE_URL: base })).toEqual({ provider: "none" });
  expect(resolveChatConfig({ ...valid, CHATWOOT_WEBSITE_TOKEN: "bad" })).toEqual({
    provider: "none",
  });
  expect(resolveChatConfig({ ...valid, CHAT_INCLUDE_PATHS: "/good,https://bad.test" })).toEqual({
    provider: "none",
  });
});
it("matches path boundaries and gives exclusions precedence", () => {
  const config = resolveChatConfig({
    CRISP_WEBSITE_ID: websiteId,
    CHAT_POSITION: "left",
    CHAT_INCLUDE_PATHS: "/docs,/pricing",
    CHAT_EXCLUDE_PATHS: "/docs/private",
  });
  expect(chatVisible(config, "/docs")).toBe(true);
  expect(chatVisible(config, "/docs/start")).toBe(true);
  expect(chatVisible(config, "/docs-other")).toBe(false);
  expect(chatVisible(config, "/docs/private/a")).toBe(false);
  expect(chatVisible(config, "/")).toBe(false);
});
