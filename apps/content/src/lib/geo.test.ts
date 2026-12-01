import { describe, expect, it } from "vitest";
import {
  absoluteLlmsPages,
  absoluteMarkdownLinks,
  allPages,
  buildSitemap,
  NO_INDEX,
  questionPath,
  questionSlug,
} from "./geo";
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

  it("llms exports use absolute URLs so links survive out-of-context retrieval", () => {
    const site = "https://guides.example.com";
    const pages = [
      {
        path: "/guides/choose-sextant/",
        title: "Guide",
        description: "Summary",
        body: "See [the deployment guide](/guides/deploy-astro-and-saas-independently/) and [external](https://example.org/x).",
      },
      { path: "/keywords/", title: "Topics", description: "Browse" },
    ];
    const absolute = absoluteLlmsPages(pages, site);
    for (const page of absolute) {
      expect(page.path.startsWith(site)).toBe(true);
      expect(page.path).not.toMatch(/^\/(?!\/)/);
    }
    expect(absolute[0].body).toContain(
      `[the deployment guide](${site}/guides/deploy-astro-and-saas-independently/)`,
    );
    // Already-absolute links, fragments and protocol relatives are untouched.
    expect(absolute[0].body).toContain("[external](https://example.org/x)");
    expect(absolute[1].body).toBeUndefined();
    expect(
      absoluteMarkdownLinks("[anchor](#section) [proto](//cdn.example.com/x) [file](/a.pdf)", site),
    ).toBe(`[anchor](#section) [proto](//cdn.example.com/x) [file](${site}/a.pdf)`);
  });
});
