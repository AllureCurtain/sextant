import { describe, expect, it } from "vitest";
import { allPages, buildSitemap, NO_INDEX, questionPath, questionSlug } from "./geo";
import { inventory } from "./publication-source";
import { KEYWORDS } from "../data/keywords";

describe("geo helpers", () => {
  it("questionSlug produces url-safe slugs", () => {
    expect(questionSlug("What is Cloudflare Workers?")).toBe("what-is-cloudflare-workers");
    expect(questionSlug("Does it cost $5/mo?")).toBe("does-it-cost-5mo");
  });

  it("generates topic indexes and only reviewed standalone pages", () => {
    expect(allPages().every((page) => page.path.endsWith("/"))).toBe(true);
    const paths = new Set(allPages().map((p) => p.path));
    // 1 home + per keyword: 1 overview + 1 questions + faq.length question pages
    const expected =
      3 +
      inventory.published.length +
      KEYWORDS.reduce((n, k) => n + 2 + k.faq.filter((entry) => entry.standalone).length, 0);
    expect(paths.size).toBe(expected);
    expect(paths.has("/keywords/cloudflare-workers/")).toBe(true);
    expect(questionPath(KEYWORDS[0], KEYWORDS[0].faq[0].question)).toBe(
      "/keywords/cloudflare-workers/questions/#what-is-cloudflare-workers",
    );
    expect(paths.has("/keywords/cloudflare-workers/questions/what-is-cloudflare-workers/")).toBe(
      false,
    );
  });

  it("sitemap has a url per page", () => {
    const xml = buildSitemap();
    expect((xml.match(/<url>/g) ?? []).length).toBe(NO_INDEX ? 0 : allPages().length);
  });

  it("build is deterministic", () => {
    expect(buildSitemap()).toBe(buildSitemap());
  });
});
