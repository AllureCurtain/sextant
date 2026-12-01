import { expect, test } from "vitest";
import { robotsTxt } from "./index";
import { parseRobots, robotsAllowed } from "../../deploy/src/audit-robots";

const agents = ["ChatGPT-User", "Claude-User", "Perplexity-User"];
const managed = agents
  .concat("FirecrawlAgent")
  .map((agent) => `User-agent: ${agent}\nDisallow: /\n`)
  .join("\n");
const options = { sitemapUrl: "https://example.test/sitemap.xml", noIndex: false };

test("explicit retrieval policy merges managed groups while preserving private paths and other agents", () => {
  const origin = robotsTxt({
    ...options,
    allowAiRetrieval: true,
    disallowedPaths: ["/api/", "/dashboard"],
  });
  const robots = parseRobots(`${managed}\n${origin}`);
  for (const agent of agents) {
    for (const path of ["/", "/docs", "/llms-full.txt"])
      expect(robotsAllowed(robots, agent, path)).toBe(true);
    for (const path of ["/api/auth/get-session", "/dashboard?order=other"])
      expect(robotsAllowed(robots, agent, path)).toBe(false);
  }
  expect(robotsAllowed(robots, "Googlebot", "/dashboard")).toBe(false);
  expect(robotsAllowed(robots, "FirecrawlAgent", "/")).toBe(false);
  expect(robots.sitemaps).toEqual([options.sitemapUrl]);
});

test("absent, disabled and noindex policies do not override managed retrieval restrictions", () => {
  for (const origin of [
    robotsTxt(options),
    robotsTxt({ ...options, allowAiRetrieval: false }),
    robotsTxt({ ...options, noIndex: true, allowAiRetrieval: true }),
  ]) {
    expect(origin).not.toContain("User-agent: ChatGPT-User");
    const robots = parseRobots(`${managed}\n${origin}`);
    for (const agent of agents) expect(robotsAllowed(robots, agent, "/")).toBe(false);
  }
  const noIndex = robotsTxt({ ...options, noIndex: true, allowAiRetrieval: true });
  expect(noIndex).toBe("User-agent: *\nDisallow: /\n");
});
