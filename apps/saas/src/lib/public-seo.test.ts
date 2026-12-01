import { expect, test } from "vitest";
import { parseRobots, robotsAllowed } from "../../../../packages/deploy/src/audit-robots";
import { llmsFullTxt, llmsTxt, sitemapXml } from "@sextant/seo";
import {
  configuredOrigin,
  pageHead,
  publicLlmsPages,
  publicPages,
  publicSitemapPages,
  robotsText,
} from "./public-seo";
const context = { origin: "https://example.test", noIndex: false };
test("canonical origins cannot inherit credentials, arbitrary paths or insecure hosted origins", () => {
  expect(configuredOrigin("https://example.test")).toBe(context.origin);
  expect(configuredOrigin("http://localhost:3000")).toBe("http://localhost:3000");
  for (const url of [
    "https://user:pass@example.test",
    "https://example.test/path",
    "http://example.test",
    "https://example.test?token=secret",
    "//example.test",
    "invalid",
  ])
    expect(configuredOrigin(url)).toBeNull();
});
test("public metadata uses article context while private/unknown paths stay unindexed", () => {
  const article = {
    slug: "hello",
    title: "A real title",
    excerpt: "An article summary",
    date: "2026-11-25",
    image: "/cover.svg",
    imageAlt: "Cover",
  };
  const head = pageHead("/blog/hello", context, article);
  expect(head.meta).toContainEqual({ name: "description", content: article.excerpt });
  expect(head.meta).toContainEqual({
    property: "og:image",
    content: "https://example.test/cover.svg",
  });
  expect(head.links).toEqual([{ rel: "canonical", href: "https://example.test/blog/hello" }]);
  for (const path of ["/dashboard", "/settings", "/admin", "/api/auth", "/unknown"])
    expect(pageHead(path, context).meta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    });
  expect(pageHead("/blog/hello", context, article, false).links).toEqual([]);
});
test("template pricing metadata names the hosted demo and homepage emits source schema", () => {
  const pricing = publicPages.find(([path]) => path === "/pricing");
  expect(pricing?.[1]).toBe("Demo pricing and credits");
  expect(pricing?.[2]).toContain("MIT-licensed template is free");
  const scripts = pageHead("/", context).scripts;
  const schema = JSON.parse(scripts[0].children) as { "@graph": Array<Record<string, unknown>> };
  expect(schema["@graph"].some((entity) => entity["@type"] === "SoftwareSourceCode")).toBe(true);
});
test("discovery excludes private routes, respects disabled blog and escapes XML", () => {
  const posts = [{ slug: "hello", title: "Hello & world", excerpt: "Summary", date: "2026-11-25" }];
  const enabled = publicSitemapPages(posts, true);
  expect(enabled.some((item) => item.path === "/blog/hello")).toBe(true);
  expect(
    enabled.some((item) => /dashboard|admin|settings|login|signup|api\//.test(item.path)),
  ).toBe(false);
  expect(publicSitemapPages(posts, false).some((item) => item.path.startsWith("/blog"))).toBe(
    false,
  );
  expect(
    sitemapXml(context.origin, [{ path: "/a?x=1&y=2", title: "Title", description: "Summary" }]),
  ).toContain("&amp;");
  expect(robotsText({ ...context, noIndex: true })).toBe("User-agent: *\nDisallow: /\n");
  expect(robotsText(context)).toContain("Sitemap: https://example.test/sitemap.xml");
});
test("llms pages use absolute public URLs, inline blog bodies and exclude private routes", () => {
  const posts = [
    {
      slug: "hello",
      title: "Hello world",
      excerpt: "Summary",
      date: "2026-11-25",
      content:
        "\nFirst paragraph.\n\n## Details\nRead [setup](/docs), [deployment](/docs/deployment#workers), [external](https://elsewhere.test/docs), [anchor](#details), and [cdn](//cdn.example.test/file).\n",
    },
  ];
  const pages = publicLlmsPages(posts, true, context.origin);
  expect(pages.length).toBeGreaterThan(1);
  for (const page of pages) expect(page.path).toMatch(/^https:\/\/example\.test\//);
  expect(pages.some((item) => /dashboard|admin|settings|login|signup|api\//.test(item.path))).toBe(
    false,
  );
  const post = pages.find((item) => item.path === "https://example.test/blog/hello");
  expect(post?.body).toContain("First paragraph.");
  expect(post?.body).toContain("[setup](https://example.test/docs)");
  expect(post?.body).toContain("[deployment](https://example.test/docs/deployment#workers)");
  expect(post?.body).toContain("[external](https://elsewhere.test/docs)");
  expect(post?.body).toContain("[anchor](#details)");
  expect(post?.body).toContain("[cdn](//cdn.example.test/file)");
  expect(posts[0].content).toContain("[setup](/docs)");
  const listing = pages.find((item) => item.path === "https://example.test/blog");
  expect(listing?.body).toBeUndefined();
  expect(
    publicLlmsPages(posts, false, context.origin).some((item) => item.path.includes("/blog")),
  ).toBe(false);
  const txt = llmsTxt("Test site", pages);
  expect(txt).toContain("- [Hello world](https://example.test/blog/hello): Summary");
  const full = llmsFullTxt("Test site", pages);
  expect(full).toContain("## Hello world");
  expect(full).toContain("First paragraph.");
});

test("SaaS retrieval agents keep every private and account route excluded", () => {
  const robots = parseRobots(robotsText(context));
  for (const agent of ["ChatGPT-User", "Claude-User", "Perplexity-User", "Googlebot"]) {
    expect(robotsAllowed(robots, agent, "/docs")).toBe(true);
    for (const path of [
      "/api/auth/get-session",
      "/dashboard",
      "/settings",
      "/admin",
      "/playground",
      "/login",
      "/signup",
      "/forgot-password",
      "/reset-password",
    ]) {
      expect(robotsAllowed(robots, agent, path)).toBe(false);
    }
  }
});
