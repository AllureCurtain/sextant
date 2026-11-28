import { describe, expect, it } from "vitest";
import { rssFeed } from "./feed";
import { publicationInventory } from "./publication";
const entries = publicationInventory(
  ["published", "draft", "withdrawn"].map((status) => ({
    id: status,
    slug: status,
    title: "A & B <guide>",
    description: "An answer & a follow-up",
    status,
    type: "tutorial",
    author: { name: "Editor & Co", type: "Organization" },
    published: "2026-11-20",
    updated: "2026-11-21",
    sources: [{ title: "Source", url: "https://example.org" }],
    body: "Body deliberately omitted from the feed",
  })),
).entries;
describe("public RSS", () => {
  it("includes canonical published links and escaped metadata, never private entries or bodies", () => {
    const feed = rssFeed("https://content.example.org", "A & B", "Guides", entries);
    expect(feed.match(/<item>/g)).toHaveLength(1);
    expect(feed).toContain(
      '<guid isPermaLink="true">https://content.example.org/guides/published/</guid>',
    );
    expect(feed).toContain("A &amp; B &lt;guide&gt;");
    expect(feed).toContain("Editor &amp; Co");
    expect(feed).not.toMatch(/guides\/(draft|withdrawn)/);
    expect(feed).not.toContain("Body deliberately");
  });
  it("has an empty valid channel in noindex and empty-content modes", () => {
    for (const feed of [
      rssFeed("https://example.com", "Guides", "Preview", entries, true),
      rssFeed("https://example.org", "Guides", "Empty", []),
    ]) {
      expect(feed).toContain("<channel>");
      expect(feed).not.toContain("<item>");
    }
  });
});
