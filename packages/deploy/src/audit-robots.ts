type Rule = { allow: boolean; path: string };
type Group = { agents: string[]; rules: Rule[] };
export type Robots = { groups: Group[]; sitemaps: string[] };

export function parseRobots(body: string): Robots {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let group: Group | undefined;
  let sawRule = false;
  const lines = body.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (lines.length > 5000 || lines.some((line) => line.length > 4096))
    throw new Error("robots-parse-limit");
  for (const line of lines) {
    const match = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line.split("#")[0]);
    if (!match) continue;
    const [, rawKey, value] = match;
    const key = rawKey.toLowerCase();
    if (key === "sitemap") {
      if (sitemaps.length < 20) sitemaps.push(value);
      continue;
    }
    if (key === "user-agent") {
      if (!group || sawRule) {
        group = { agents: [], rules: [] };
        groups.push(group);
        sawRule = false;
      }
      group.agents.push(value.toLowerCase());
    } else if (group && (key === "allow" || key === "disallow")) {
      sawRule = true;
      if (value.startsWith("/")) group.rules.push({ allow: key === "allow", path: value });
    }
  }
  return { groups, sitemaps };
}

function normalize(value: string): string {
  return value
    .replace(/[\u0080-\u{10ffff}]/gu, (c) => encodeURIComponent(c))
    .replace(/%[\da-f]{2}/gi, (c) => {
      const decoded = String.fromCharCode(parseInt(c.slice(1), 16));
      return /[A-Za-z0-9._~-]/.test(decoded) ? decoded : c.toUpperCase();
    });
}

// Greedy wildcard matching avoids exponential regular-expression backtracking.
function matches(pattern: string, value: string): boolean {
  let p = 0;
  let v = 0;
  let star = -1;
  let retry = 0;
  while (v < value.length) {
    if (pattern[p] === value[v]) {
      p++;
      v++;
    } else if (pattern[p] === "*") {
      star = p++;
      retry = v;
    } else if (star >= 0) {
      p = star + 1;
      v = ++retry;
    } else return false;
  }
  while (pattern[p] === "*") p++;
  return p === pattern.length;
}

export function robotsAllowed(robots: Robots, token: string, path: string): boolean {
  const scored = robots.groups.map((group) => ({
    group,
    score: Math.max(
      -1,
      ...group.agents.map((agent) =>
        agent === "*" ? 0 : token.toLowerCase().includes(agent) && agent ? agent.length : -1,
      ),
    ),
  }));
  const best = Math.max(-1, ...scored.map(({ score }) => score));
  let length = -1;
  let allowed = true;
  for (const { group, score } of scored) {
    if (score < 0 || score !== best) continue;
    for (const rule of group.rules) {
      const pattern = normalize(rule.path);
      const anchored = pattern.endsWith("$");
      const text = anchored ? pattern.slice(0, -1) : pattern;
      const size = Buffer.byteLength(text.replaceAll("*", ""));
      if (
        matches(text + (anchored ? "" : "*"), normalize(path)) &&
        (size > length || (size === length && rule.allow))
      ) {
        length = size;
        allowed = rule.allow;
      }
    }
  }
  return allowed;
}
