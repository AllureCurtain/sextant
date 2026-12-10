import { createHash } from "node:crypto";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { SaxesParser } from "saxes";
import { fetchPublic, LIMITS, publicUrl, type AuditResponse } from "./audit-request.ts";
import { parseRobots, robotsAllowed, type Robots } from "./audit-robots.ts";

export const CRAWLERS = [
  {
    token: "Googlebot",
    purpose: "search",
    ua: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  },
  {
    token: "OAI-SearchBot",
    purpose: "ai-search",
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot",
  },
  { token: "Claude-SearchBot", purpose: "ai-search", ua: "Claude-SearchBot/1.0" },
  {
    token: "PerplexityBot",
    purpose: "ai-search",
    ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)",
  },
  {
    token: "ChatGPT-User",
    purpose: "user-retrieval",
    ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  },
  { token: "Claude-User", purpose: "user-retrieval", ua: "Claude-User/1.0" },
  {
    token: "Perplexity-User",
    purpose: "user-retrieval",
    ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
  },
  {
    token: "GPTBot",
    purpose: "training",
    ua: "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot",
  },
  { token: "ClaudeBot", purpose: "training", ua: "ClaudeBot/1.0" },
] as const;
const AUDITOR = "SextantDeploymentAudit/1.0";
type Node = DefaultTreeAdapterMap["node"];
export type Finding = { severity: "error" | "warning"; code: string; url: string };
type Fetcher = (url: string, userAgent: string) => Promise<AuditResponse>;

function nodes(root: Node): Node[] {
  const result: Node[] = [];
  const queue = [root];
  while (queue.length) {
    const node = queue.pop()!;
    result.push(node);
    if ("childNodes" in node) for (const child of node.childNodes) queue.push(child);
  }
  return result;
}
function attr(node: Node, name: string): string {
  return "attrs" in node ? (node.attrs.find((a) => a.name === name)?.value ?? "") : "";
}
function text(node: Node): string {
  const queue = [node];
  const result: string[] = [];
  while (queue.length) {
    const item = queue.pop()!;
    if (item.nodeName === "#text" && "value" in item) result.push(item.value);
    if (
      "childNodes" in item &&
      !["script", "style", "template", "noscript", "svg", "nav", "footer"].includes(
        item.nodeName,
      ) &&
      !(
        "attrs" in item &&
        (item.attrs.some((a) => a.name === "hidden") || attr(item, "aria-hidden") === "true")
      )
    )
      for (const child of item.childNodes) queue.push(child);
  }
  return result.join(" ").replace(/\s+/g, " ").trim();
}
export function blocksIndex(value: string, token: string): boolean {
  let scope = "";
  return value.split(",").some((part) => {
    const match = /^\s*([\w-]+)\s*:\s*(.*)$/.exec(part);
    if (
      match &&
      !["unavailable_after", "max-snippet", "max-image-preview", "max-video-preview"].includes(
        match[1]!.toLowerCase(),
      )
    ) {
      scope = match[1]!.toLowerCase();
      part = match[2]!;
    }
    return (
      (!scope || scope === token.toLowerCase()) &&
      /(^|[\s;])(noindex|none)([\s;]|$)/i.test(part.trim())
    );
  });
}

export function inspectHtml(response: AuditResponse, token = "Googlebot") {
  const document = nodes(parse(response.body));
  const elements = (name: string) => document.filter((node) => node.nodeName === name);
  const title = elements("title").map(text).join(" ");
  const challenge =
    response.headers["cf-mitigated"] === "challenge" ||
    /^(just a moment|attention required|access denied|verify you are human)/i.test(title.trim()) ||
    /(?:id=["']challenge-form|window\._cf_chl_opt\s*=)/i.test(response.body);
  const metas = elements("meta");
  const noindex =
    blocksIndex(response.headers["x-robots-tag"] ?? "", token) ||
    metas.some(
      (node) =>
        ["robots", token.toLowerCase()].includes(attr(node, "name").toLowerCase()) &&
        /(?:^|[\s,;])(noindex|none)(?:[\s,;]|$)/i.test(attr(node, "content")),
    );
  const pageOrigin = new URL(response.url).origin;
  const canonical = elements("link")
    .filter((node) => attr(node, "rel").toLowerCase().split(/\s+/).includes("canonical"))
    .map((node) => attr(node, "href"));
  let canonicalMatches = false;
  try {
    canonicalMatches =
      canonical.length === 1 && publicUrl(canonical[0]!, pageOrigin).href === response.url;
  } catch {
    /* Report a mismatch without echoing fetched URLs. */
  }
  const scripts = elements("script").filter(
    (node) => attr(node, "type").toLowerCase() === "application/ld+json",
  );
  let jsonLdValid = true;
  for (const node of scripts) {
    try {
      JSON.parse(
        "childNodes" in node
          ? node.childNodes.map((child) => ("value" in child ? child.value : "")).join("")
          : "",
      );
    } catch {
      jsonLdValid = false;
    }
  }
  // Hostname-scoped HTML agent-endpoint discovery (#256)
  const agentEndpointNodes = metas.filter(
    (node) => attr(node, "name").toLowerCase() === "agent:endpoint",
  );
  const agentMethod = metas.find((node) => attr(node, "name").toLowerCase() === "agent:method")
    ? attr(
        metas.find((node) => attr(node, "name").toLowerCase() === "agent:method")!,
        "content",
      ).toUpperCase()
    : "";
  const agentInstructions = metas.find(
    (node) => attr(node, "name").toLowerCase() === "agent:instructions",
  )
    ? attr(
        metas.find((node) => attr(node, "name").toLowerCase() === "agent:instructions")!,
        "content",
      ).trim()
    : "";
  const agentDiscoveryPresent = agentEndpointNodes.length > 0;
  const agentDiscoveryValid = agentDiscoveryPresent
    ? !noindex &&
      agentEndpointNodes.length === 1 &&
      attr(agentEndpointNodes[0]!, "content") === `${pageOrigin}/.well-known/search?q={query}` &&
      (agentMethod === "GET" || agentMethod === "QUERY") &&
      Boolean(agentInstructions)
    : null;

  const content = elements("main")[0] ?? elements("body")[0];
  return {
    html: /\btext\/html\b|\bapplication\/xhtml\+xml\b/i.test(
      response.headers["content-type"] ?? "",
    ),
    challenge,
    noindex,
    canonicalMatches,
    titlePresent: Boolean(title.trim()),
    descriptionPresent: metas.some(
      (node) =>
        attr(node, "name").toLowerCase() === "description" && Boolean(attr(node, "content").trim()),
    ),
    h1Count: elements("h1").length,
    bodyCharacters: content ? text(content).length : 0,
    jsonLdCount: scripts.length,
    jsonLdValid,
    agentDiscovery: {
      present: agentDiscoveryPresent,
      valid: agentDiscoveryValid,
    },
    bodySha256: createHash("sha256").update(response.body).digest("hex"),
  };
}

export function parseSitemap(
  body: string,
  origin: string,
): { kind: string; urls: string[]; outOfScope: number } {
  const parser = new SaxesParser({ xmlns: true });
  const stack: string[] = [];
  const urls: string[] = [];
  let kind = "";
  let location = "";
  let outOfScope = 0;
  parser.on("doctype", () => {
    throw new Error("sitemap-doctype");
  });
  parser.on("opentag", (tag) => {
    if (stack.length === 0) {
      kind = tag.local;
      if (
        !["urlset", "sitemapindex"].includes(kind) ||
        tag.uri !== "http://www.sitemaps.org/schemas/sitemap/0.9"
      )
        throw new Error("invalid-sitemap-root");
    }
    stack.push(tag.local);
    if (stack.length > 8) throw new Error("sitemap-depth-limit");
    if (tag.local === "loc" && stack.length === 3) location = "";
  });
  const readText = (value: string) => {
    if (stack.length === 3 && stack[2] === "loc") location += value;
  };
  parser.on("text", readText);
  parser.on("cdata", readText);
  parser.on("closetag", () => {
    if (
      stack.length === 3 &&
      stack[2] === "loc" &&
      stack[1] === (kind === "urlset" ? "url" : "sitemap")
    ) {
      try {
        const target = publicUrl(location.trim());
        if (target.origin !== origin) throw new Error("out-of-scope-sitemap");
        urls.push(target.href);
      } catch {
        outOfScope++;
      }
      if (urls.length + outOfScope > 5000) throw new Error("sitemap-entry-limit");
    }
    stack.pop();
  });
  parser.write(body).close();
  if (!kind) throw new Error("invalid-sitemap");
  return { kind, urls, outOfScope };
}

export async function auditDeployment(inputs: string[], fetcher: Fetcher = fetchPublic) {
  const pages = [...new Set(inputs.map((value) => publicUrl(value).href))];
  const origins = [...new Set(pages.map((value) => new URL(value).origin))];
  if (!pages.length || pages.length > LIMITS.pages || origins.length > LIMITS.origins)
    throw new Error("target-limit");
  const startedAt = new Date().toISOString();
  const findings: Finding[] = [];
  const add = (url: string, code: string, severity: Finding["severity"] = "error") =>
    findings.push({ url, code, severity });
  let requests = 0;
  const get = async (url: string, userAgent = AUDITOR) => {
    requests++;
    try {
      return await fetcher(url, userAgent);
    } catch {
      return null;
    }
  };
  const sites = [];
  for (const origin of origins) {
    const selected = pages.filter((url) => new URL(url).origin === origin);
    const robotsUrl = `${origin}/robots.txt`;
    const robotsResponse = await get(robotsUrl);
    const robotsUsable =
      robotsResponse?.status === 200 &&
      !/text\/html/i.test(robotsResponse.headers["content-type"] ?? "") &&
      !/<(?:!doctype|html)/i.test(robotsResponse.body);
    let robots: Robots | null = null;
    try {
      if (robotsUsable) robots = parseRobots(robotsResponse.body);
    } catch {
      /* Unknown policy remains explicit. */
    }
    if (!robots)
      add(
        robotsUrl,
        robotsResponse?.status === 404 ? "robots-absent" : "robots-unavailable",
        robotsResponse?.status === 404 ? "warning" : "error",
      );
    const policy = CRAWLERS.map(({ token, purpose }) => ({
      token,
      purpose,
      allowed: robots ? robotsAllowed(robots, token, "/") : null,
    }));
    const googleExtended = {
      token: "Google-Extended",
      purpose: "gemini-grounding-and-training",
      allowed: robots ? robotsAllowed(robots, "Google-Extended", "/") : null,
      httpProbe: "not-applicable",
    };
    const sitemapCandidates = robots?.sitemaps.length ? robots.sitemaps : [`${origin}/sitemap.xml`];
    const pending: string[] = [];
    for (const value of sitemapCandidates) {
      try {
        pending.push(publicUrl(value, origin).href);
      } catch {
        add(robotsUrl, "out-of-scope-sitemap", "warning");
      }
    }
    const seen = new Set<string>();
    const listed = new Set<string>();
    const sitemaps = [];
    while (pending.length && seen.size < 3) {
      const url = pending.shift()!;
      if (seen.has(url)) continue;
      seen.add(url);
      const response = await get(url);
      if (response?.status !== 200) {
        add(url, "sitemap-unavailable");
        sitemaps.push({ url, status: response?.status ?? null, valid: false });
        continue;
      }
      try {
        const parsed = parseSitemap(response.body, origin);
        if (parsed.kind === "sitemapindex") pending.push(...parsed.urls);
        else parsed.urls.forEach((entry) => listed.add(entry));
        if (parsed.outOfScope) add(url, "out-of-scope-sitemap-entries", "warning");
        sitemaps.push({
          url,
          status: response.status,
          valid: true,
          kind: parsed.kind,
          entries: parsed.urls.length,
        });
      } catch {
        add(url, "invalid-or-oversized-sitemap");
        sitemaps.push({ url, status: response.status, valid: false });
      }
    }
    const sitemapTruncated = pending.some((url) => !seen.has(url));
    if (sitemapTruncated) add(origin + "/", "sitemap-sample-incomplete", "warning");
    if (!listed.size) add(origin + "/", "no-sitemap-pages");
    const pageResults = [];
    for (const url of selected) {
      const response = await get(url);
      if (response?.status !== 200) {
        add(url, "page-unavailable");
        pageResults.push({ url, status: response?.status ?? null });
        continue;
      }
      const html = inspectHtml(response);
      if (!html.html || html.challenge || html.bodyCharacters < 100)
        add(url, "unreadable-or-challenged-page");
      if (html.noindex) add(url, "page-noindex");
      if (!html.canonicalMatches) add(url, "canonical-mismatch");
      if (!html.titlePresent || !html.descriptionPresent || html.h1Count !== 1)
        add(url, "incomplete-page-metadata", "warning");
      if (!html.jsonLdValid) add(url, "invalid-jsonld", "warning");
      if (html.agentDiscovery.present && html.agentDiscovery.valid === false)
        add(url, "invalid-agent-discovery", "warning");
      const inSitemap = listed.has(response.url);
      if (!inSitemap && !sitemapTruncated) add(url, "page-missing-from-sitemap");
      const searchAllowed = robots
        ? robotsAllowed(robots, "Googlebot", new URL(response.url).pathname)
        : null;
      if (searchAllowed === false) add(url, "robots-blocks-search");
      pageResults.push({
        url,
        finalUrl: response.url,
        status: response.status,
        redirects: response.redirects,
        inSitemap,
        searchAllowed,
        ...html,
      });
    }
    const probes = [];
    for (const { token, purpose, ua } of CRAWLERS) {
      const response = await get(`${origin}/`, ua);
      const html = response ? inspectHtml(response, token) : null;
      const accessible =
        response?.status === 200 &&
        Boolean(html?.html) &&
        !html?.challenge &&
        (html?.bodyCharacters ?? 0) >= 100;
      const allowed = policy.find((row) => row.token === token)!.allowed;
      if (purpose !== "training" && (!accessible || html?.noindex || allowed === false))
        add(origin + "/", `synthetic-${token}-needs-review`, "warning");
      probes.push({
        token,
        purpose,
        identity: "synthetic-unverified",
        status: response?.status ?? null,
        accessible,
        noindex: html?.noindex ?? null,
        robotsAllowed: allowed,
      });
    }
    sites.push({
      origin,
      robots: {
        status: robotsResponse?.status ?? null,
        usable: Boolean(robots),
        policy,
        googleExtended,
      },
      sitemaps,
      pages: pageResults,
      probes,
    });
  }
  return {
    version: 1,
    startedAt,
    finishedAt: new Date().toISOString(),
    requests,
    limits: LIMITS,
    outcomes: {
      verifiedCrawlerAccess: "not-measured",
      searchIndexing: "not-measured",
      aiCitations: "not-measured",
    },
    status: findings.some((finding) => finding.severity === "error")
      ? "failed"
      : findings.length
        ? "review"
        : "passed",
    findings,
    sites,
  };
}
