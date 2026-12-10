import { describe, expect, test, vi } from "vitest";
import {
  fetchPublic,
  isPublicAddress,
  LIMITS,
  publicUrl,
  resolvePublic,
  type AuditResponse,
  type Transport,
} from "./audit-request.ts";
import { parseRobots, robotsAllowed } from "./audit-robots.ts";
import { auditDeployment, blocksIndex, inspectHtml, parseSitemap } from "./deployed-audit.ts";

const origin = "https://example.com";
const xml = (urls: string[], kind = "urlset") =>
  `<${kind} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((url) => `<${kind === "urlset" ? "url" : "sitemap"}><loc>${url}</loc></${kind === "urlset" ? "url" : "sitemap"}>`).join("")}</${kind}>`;
const html = (url = origin + "/") =>
  `<!doctype html><html><head><title>Useful guide</title><meta name="description" content="A verified guide"><link rel="canonical" href="${url}"><script type="application/ld+json">{"@type":"Article"}</script></head><body><main><h1>Useful guide</h1><p>${"Readable article with actual steps and evidence. ".repeat(8)}</p></main></body></html>`;
function response(
  body = html(),
  url = origin + "/",
  status = 200,
  headers: Record<string, string> = {},
): AuditResponse {
  return { url, status, redirects: 0, body, headers: { "content-type": "text/html", ...headers } };
}
describe("bounded public transport", () => {
  test.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.1.1",
    "0.0.0.0",
    "198.19.0.1",
    "224.0.0.1",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
    "2002:7f00:1::1",
    "64:ff9b::a00:1",
  ])("rejects private/reserved %s", (address) => expect(isPublicAddress(address)).toBe(false));
  test.each(["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111"])("accepts public %s", (address) =>
    expect(isPublicAddress(address)).toBe(true),
  );
  test.each([
    "http://example.com",
    "https://localhost",
    "https://a.local/",
    "https://u:p@example.com/",
    "https://example.com/?token=secret",
    "https://example.com/#fragment",
    "https://example.com:8443/",
    "https://2130706433/",
    "https://0x7f000001/",
    "https://[::1]/",
  ])("rejects unsafe URL %s", (url) => expect(() => publicUrl(url)).toThrow());
  test("rejects mixed public/private DNS answers before connecting", async () => {
    const resolver = vi.fn().mockResolvedValue([
      { address: "1.1.1.1", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ]);
    await expect(resolvePublic("example.com", resolver)).rejects.toThrow("non-public-dns");
    resolver.mockResolvedValue([{ address: "1.1.1.1", family: 4 }]);
    await expect(resolvePublic("example.com", resolver)).resolves.toEqual({
      address: "1.1.1.1",
      family: 4,
    });
  });
  test("follows relative redirects from their current directory and pins origin", async () => {
    const seen: string[] = [];
    const transport: Transport = async (url) => {
      seen.push(url.href);
      return seen.length === 1
        ? response("", url.href, 301, { location: "next/" })
        : response(html(url.href), url.href);
    };
    expect((await fetchPublic(origin + "/guide/old", "test", transport)).url).toBe(
      origin + "/guide/next/",
    );
    expect(seen).toHaveLength(2);
    for (const location of [
      "https://other.example/",
      "http://example.com/",
      "https://127.0.0.1/",
      "//169.254.169.254/",
      "/?credential=private",
    ]) {
      const redirect = vi.fn().mockResolvedValue(response("", origin + "/", 302, { location }));
      await expect(fetchPublic(origin + "/", "test", redirect)).rejects.toThrow();
      expect(redirect).toHaveBeenCalledTimes(1);
    }
  });
  test("bounds redirect loops, body size and total wait", async () => {
    const redirect = vi.fn().mockResolvedValue(response("", origin + "/", 302, { location: "/" }));
    await expect(fetchPublic(origin + "/", "test", redirect)).rejects.toThrow("redirect-limit");
    expect(redirect).toHaveBeenCalledTimes(4);
    await expect(
      fetchPublic(origin + "/", "test", async () => response("x".repeat(LIMITS.bytes + 1))),
    ).rejects.toThrow("response-too-large");
    await expect(fetchPublic(origin + "/", "test", () => new Promise(() => {}), 5)).rejects.toThrow(
      "request-timeout",
    );
  });
});
describe("actual indexing evidence", () => {
  test("handles Unicode paths and bounds oversized robots without regex backtracking", () => {
    const robots = parseRobots("User-agent: *\nDisallow: /😀\nDisallow: /a*a*a*a*a*a*a*a*z$");
    expect(robotsAllowed(robots, "Googlebot", "/%F0%9F%98%80")).toBe(false);
    expect(robotsAllowed(robots, "Googlebot", "/" + "a".repeat(2000))).toBe(true);
    expect(() => parseRobots("#\n".repeat(5001))).toThrow("robots-parse-limit");
  });
  test("merges equally specific robots groups and applies longest match with allow tie", () => {
    const robots = parseRobots(
      `User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow: /private\nAllow: /private/public\nUser-agent: Googlebot\nDisallow: /private/public\nAllow: /public/*/ok$\nDisallow: /public/\nSitemap: ${origin}/sitemap.xml`,
    );
    expect(robotsAllowed(robots, "Googlebot", "/")).toBe(true);
    expect(robotsAllowed(robots, "Googlebot", "/private/a")).toBe(false);
    expect(robotsAllowed(robots, "Googlebot", "/private/public/a")).toBe(true);
    expect(robotsAllowed(robots, "Googlebot", "/public/a/ok")).toBe(true);
    expect(robotsAllowed(robots, "Googlebot", "/public/a/ok/no")).toBe(false);
    expect(robotsAllowed(robots, "Other", "/")).toBe(false);
    expect(robots.sitemaps).toEqual([origin + "/sitemap.xml"]);
  });
  test("handles comments, empty disallow, consecutive agents and percent normalization", () => {
    const robots = parseRobots(
      "User-agent: One\nUser-agent: Two\nDisallow:\nDisallow: /%70rivate # comment\nAllow: /private/public\nUser-agent: *\nDisallow: /other",
    );
    expect(robotsAllowed(robots, "Two", "/private/x")).toBe(false);
    expect(robotsAllowed(robots, "One", "/other")).toBe(true);
    expect(robotsAllowed(robots, "Else", "/other")).toBe(false);
  });
  test("respects scoped X-Robots-Tag and robot-specific meta directives", () => {
    expect(blocksIndex("googlebot: noindex, nofollow", "GPTBot")).toBe(false);
    expect(blocksIndex("googlebot: noindex, nofollow", "Googlebot")).toBe(true);
    expect(blocksIndex("max-snippet: 50, noindex", "Googlebot")).toBe(true);
    expect(
      inspectHtml(
        response(html().replace("</head>", '<meta name="googlebot" content="noindex"></head>')),
      ).noindex,
    ).toBe(true);
  });
  test("checks real metadata and does not mistake scripts for meaningful body", () => {
    expect(inspectHtml(response())).toMatchObject({
      html: true,
      challenge: false,
      noindex: false,
      canonicalMatches: true,
      jsonLdValid: true,
      h1Count: 1,
      agentDiscovery: { present: false, valid: null },
    });
    expect(
      inspectHtml(response("<html><body><script>" + "x".repeat(1000) + "</script></body></html>"))
        .bodyCharacters,
    ).toBe(0);
    expect(inspectHtml(response(html().replace('{"@type":"Article"}', "broken"))).jsonLdValid).toBe(
      false,
    );
    expect(
      inspectHtml(response(html().replace(origin + "/", "https://else.example/"))).canonicalMatches,
    ).toBe(false);
  });
  test("validates hostname-scoped HTML agent:endpoint discovery metadata (#256)", () => {
    const validMeta =
      `<meta name="agent:endpoint" content="${origin}/.well-known/search?q={query}">` +
      '<meta name="agent:method" content="GET">' +
      '<meta name="agent:instructions" content="Search the published guides for sourced Markdown excerpts.">';
    expect(
      inspectHtml(response(html().replace("</head>", `${validMeta}</head>`))).agentDiscovery,
    ).toEqual({ present: true, valid: true });

    const crossOriginMeta =
      '<meta name="agent:endpoint" content="https://other.example/.well-known/search?q={query}">' +
      '<meta name="agent:method" content="GET">' +
      '<meta name="agent:instructions" content="Search guides.">';
    expect(
      inspectHtml(response(html().replace("</head>", `${crossOriginMeta}</head>`))).agentDiscovery,
    ).toEqual({ present: true, valid: false });
  });
  test.each([
    "<html><title>Just a moment...</title><body>challenge</body></html>",
    "<html><title>Access denied</title><body>blocked</body></html>",
  ])("rejects HTTP 200 interstitials", (body) =>
    expect(inspectHtml(response(body)).challenge).toBe(true),
  );
  test("parses namespaced sitemap indexes, rejects malformed XML and disallows entities", () => {
    expect(parseSitemap(xml([origin + "/a/"]), origin)).toEqual({
      kind: "urlset",
      urls: [origin + "/a/"],
      outOfScope: 0,
    });
    expect(parseSitemap(xml([origin + "/sitemap-1.xml"], "sitemapindex"), origin).kind).toBe(
      "sitemapindex",
    );
    expect(parseSitemap(xml(["https://other.example/a"]), origin).outOfScope).toBe(1);
    for (const bad of [
      "<html>Not a sitemap</html>",
      "<urlset>",
      xml([origin + "/a/"]).replace("</urlset>", "</wrong>"),
      '<!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/passwd">]>' + xml([]),
    ])
      expect(() => parseSitemap(bad, origin)).toThrow();
  });
});
test("audits explicit pages, bounded sitemap indexes and crawler purposes without leaking responses", async () => {
  const calls: string[] = [];
  const report = await auditDeployment([origin + "/", origin + "/guide/"], async (url, ua) => {
    calls.push(url);
    if (url.endsWith("/robots.txt"))
      return response(
        `User-agent: *\nAllow: /\nUser-agent: GPTBot\nDisallow: /\nSitemap: ${origin}/sitemap.xml`,
        url,
        200,
        { "content-type": "text/plain" },
      );
    if (url.endsWith("/sitemap.xml"))
      return response(xml([origin + "/pages.xml"], "sitemapindex"), url);
    if (url.endsWith("/pages.xml")) return response(xml([origin + "/", origin + "/guide/"]), url);
    if (ua.includes("GPTBot")) return response("private-secret-marker", url, 403);
    if (ua.includes("PerplexityBot")) throw new Error("token=private-secret-marker");
    return response(html(url), url);
  });
  expect(report.status).toBe("review");
  expect(report.requests).toBe(14);
  expect(report.findings).toEqual([
    { severity: "warning", code: "synthetic-PerplexityBot-needs-review", url: origin + "/" },
  ]);
  expect(report.sites[0]!.probes.find((row) => row.token === "GPTBot")).toMatchObject({
    status: 403,
    robotsAllowed: false,
    identity: "synthetic-unverified",
  });
  expect(JSON.stringify(report)).not.toContain("private-secret-marker");
  expect(report.outcomes.searchIndexing).toBe("not-measured");
});
test("retains partial failures and never probes out-of-origin sitemap entries", async () => {
  const visited: string[] = [];
  const report = await auditDeployment([origin + "/"], async (url) => {
    visited.push(url);
    if (url.endsWith("/robots.txt"))
      return response(
        `Sitemap: https://internal.local/map.xml\nSitemap: ${origin}/sitemap.xml`,
        url,
        200,
        { "content-type": "text/plain" },
      );
    if (url.endsWith("/sitemap.xml"))
      return response(
        xml(
          Array.from({ length: 10 }, (_, i) => `${origin}/${i}.xml`),
          "sitemapindex",
        ),
        url,
      );
    if (url.endsWith(".xml")) return response(xml([origin + "/"]), url);
    return response("<title>Just a moment</title>", url);
  });
  expect(report.status).toBe("failed");
  expect(report.sites[0]!.sitemaps).toHaveLength(3);
  expect(visited.every((url) => url.startsWith(origin))).toBe(true);
  expect(report.findings.map((row) => row.code)).toContain("sitemap-sample-incomplete");
});
test("rejects excess input before any network request", async () => {
  const fetcher = vi.fn();
  await expect(
    auditDeployment(
      Array.from({ length: 7 }, (_, i) => `${origin}/${i}`),
      fetcher,
    ),
  ).rejects.toThrow("target-limit");
  expect(fetcher).not.toHaveBeenCalled();
});
