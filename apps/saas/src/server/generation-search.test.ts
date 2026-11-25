import { expect, test, vi } from "vitest";
import { generationRequestSchema } from "./api";
import { searchResultSchema } from "../lib/ai-search";
import {
  searchAvailable,
  searchConfiguration,
  runWebSearch,
  SearchPaymentRequired,
} from "./generation-search";
import type { Env } from "./env";
const item = {
  url: "https://example.test/source",
  title: "Reference",
  description: "A source snippet",
};
function fixture(response: Response) {
  const websearch = vi.fn().mockResolvedValue(response);
  return {
    websearch,
    env: {
      APP_ENV: "staging",
      PUBLIC_SITE_URL: "https://example.test",
      AI_SEARCH_GATEWAY_ID: "default",
      AI: { websearch },
    } as unknown as Env,
  };
}
test("search requires an explicit gateway and validates the optional alias", () => {
  expect(searchConfiguration({})).toBeNull();
  expect(
    searchConfiguration({ AI_SEARCH_GATEWAY_ID: "default", AI_SEARCH_BYOK_ALIAS: "key alias" }),
  ).toBeNull();
  expect(
    searchConfiguration({ AI_SEARCH_GATEWAY_ID: "default", AI_SEARCH_BYOK_ALIAS: "private-key" }),
  ).toEqual({ gatewayId: "default", byokAlias: "private-key" });
  const { env } = fixture(Response.json({ items: [] }));
  delete env.AI_SEARCH_GATEWAY_ID;
  expect(searchAvailable(env)).toBe(false);
});
test.each(["ceramic", "exa", "linkup"] as const)(
  "search preserves %s provider selection and removes provider metadata",
  async (provider) => {
    const { env, websearch } = fixture(
      Response.json({ items: [item], metadata: { requestId: "private", query: "private" } }),
    );
    env.AI_SEARCH_BYOK_ALIAS = "owner-key";
    const result = JSON.parse(await runWebSearch(env, "Cloudflare Workers", provider));
    expect(result).toEqual({ provider, items: [item] });
    expect(websearch).toHaveBeenCalledWith({
      gatewayId: "default",
      byokAlias: "owner-key",
      query: "Cloudflare Workers",
      provider,
      limit: 5,
    });
  },
);
test("no-results is a valid saved response and dangerous links fail closed", async () => {
  const { env } = fixture(Response.json({ items: [] }));
  expect(JSON.parse(await runWebSearch(env, "query", "ceramic"))).toEqual({
    provider: "ceramic",
    items: [],
  });
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,x",
    "//example.test",
    "https://name:password@example.test/",
  ])
    expect(
      searchResultSchema.safeParse({ provider: "exa", items: [{ ...item, url }] }).success,
    ).toBe(false);
});
test("failed, oversized, malformed and stalled responses remain bounded", async () => {
  for (const response of [
    new Response("error", { status: 502 }),
    new Response("x".repeat(65537)),
    Response.json({ items: [{ ...item, title: "" }] }),
    Response.json({ items: Array.from({ length: 6 }, () => item) }),
  ]) {
    const { env } = fixture(response);
    await expect(runWebSearch(env, "query", "exa")).rejects.toThrow();
  }
  const { env, websearch } = fixture(Response.json({ items: [] }));
  websearch.mockImplementation(() => new Promise(() => {}));
  await expect(runWebSearch(env, "query", "exa", 5)).rejects.toThrow("timed out");
});

test("a stalled response body is cancelled at the search deadline", async () => {
  const cancel = vi.fn();
  const { env } = fixture(
    new Response(new ReadableStream({ pull: () => new Promise(() => {}), cancel })),
  );
  await expect(runWebSearch(env, "query", "exa", 5)).rejects.toThrow("timed out");
  expect(cancel).toHaveBeenCalledOnce();
});

test("search input validates provider and query bounds before charging", () => {
  expect(
    generationRequestSchema.safeParse({ kind: "search", text: "Cloudflare", searchProvider: "exa" })
      .success,
  ).toBe(true);
  for (const bad of [
    { kind: "search", text: "x".repeat(1025) },
    { kind: "search", text: "Cloudflare", searchProvider: "invalid" },
    { kind: "chat", text: "Cloudflare", searchProvider: "exa" },
  ])
    expect(generationRequestSchema.safeParse(bad).success).toBe(false);
});

test("missing gateway funding has a safe typed error without provider payloads", async () => {
  const { env } = fixture(new Response("private provider account details", { status: 402 }));
  await expect(runWebSearch(env, "query", "ceramic")).rejects.toBeInstanceOf(SearchPaymentRequired);
});
