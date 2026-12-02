import { describe, expect, it, vi } from "vitest";
import { guideSearch } from "./agent-search";
const origin = "https://guides.example.com";
const guide = "/guides/independent-deployment/";
const url = origin + "/.well-known/search?q=deploy";
function fixture() {
  const search = vi.fn().mockResolvedValue({
    chunks: [
      { item: { key: origin + guide }, text: "Release the content app independently." },
      { item: { key: origin + "/guides/withdrawn/" }, text: "withdrawn body" },
      { item: { key: "https://other.example.com" + guide }, text: "external body" },
    ],
  });
  return {
    GUIDES_SEARCH: { search },
    GUIDES_QUERY_LIMIT: { limit: vi.fn().mockResolvedValue({ success: true }) },
    assets: {
      fetch: vi
        .fn()
        .mockResolvedValue(Response.json({ origin, noIndex: false, pages: [{ path: guide }] })),
    },
  };
}

describe("published guide retrieval", () => {
  it("returns current guide sources and filters stale and off-origin chunks", async () => {
    const response = await guideSearch(new Request(url), origin, fixture(), fixture().assets.fetch);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(
      `Source: <${origin}${guide}>\n\nRelease the content app independently.`,
    );
  });
  it("avoids search for a disabled host, empty question, or exhausted budget", async () => {
    const bindings = fixture();
    expect((await guideSearch(new Request(url), undefined, bindings)).status).toBe(404);
    expect(
      (
        await guideSearch(
          new Request(origin + "/.well-known/search"),
          origin,
          bindings,
          bindings.assets.fetch,
        )
      ).status,
    ).toBe(400);
    bindings.GUIDES_QUERY_LIMIT.limit.mockResolvedValue({ success: false });
    expect(
      (await guideSearch(new Request(url), origin, bindings, bindings.assets.fetch)).status,
    ).toBe(429);
    expect(bindings.GUIDES_SEARCH.search).not.toHaveBeenCalled();
  });
  it("accepts a QUERY request with a bounded plain-text body", async () => {
    const bindings = fixture();
    const response = await guideSearch(
      new Request(url, {
        method: "QUERY",
        body: "database",
        headers: { "Content-Length": "8", "Content-Type": "text/plain" },
      }),
      origin,
      bindings,
      bindings.assets.fetch,
    );
    expect(response.status).toBe(200);
    expect(bindings.GUIDES_SEARCH.search).toHaveBeenCalledWith(
      expect.objectContaining({ query: "database" }),
    );
  });
});
