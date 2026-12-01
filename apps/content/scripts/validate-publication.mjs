import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import { parse } from "parse5";

const root = resolve("dist/client");
const manifest = JSON.parse(await readFile(resolve(root, "content-manifest.json"), "utf8"));
const failures = [];
const pages = new Map();
async function walk(dir) {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = resolve(dir, item.name);
    if (item.isDirectory()) await walk(path);
    else if (path.endsWith(".html")) {
      const nodes = [];
      const visit = (node) => {
        nodes.push(node);
        (node.childNodes ?? []).forEach(visit);
      };
      visit(parse(await readFile(path, "utf8")));
      pages.set(path, nodes);
    }
  }
}
await walk(root);
const attr = (node, name) => node?.attrs?.find((item) => item.name === name)?.value;
async function fileFor(path) {
  const plain = resolve(root, `.${path}`);
  if (plain !== root && !plain.startsWith(root + sep)) return null;
  for (const candidate of [plain, resolve(plain, "index.html"), `${plain}.html`]) {
    try {
      if ((await stat(candidate)).isFile()) return candidate;
    } catch {
      /* Try the next static output convention. */
    }
  }
  return null;
}
const paths = new Set();
for (const entry of manifest.pages) {
  if (paths.has(entry.path)) failures.push(`Duplicate public path: ${entry.path}`);
  paths.add(entry.path);
  if (!/^\/(?:[a-z0-9-]+\/)*$/.test(entry.path))
    failures.push(`Noncanonical directory path: ${entry.path}`);
  const file = await fileFor(entry.path);
  if (!file || !pages.has(file)) {
    failures.push(`Missing page: ${entry.path}`);
    continue;
  }
  const nodes = pages.get(file);
  const canonical = nodes.filter((node) => attr(node, "rel") === "canonical");
  if (canonical.length !== 1 || attr(canonical[0], "href") !== manifest.origin + entry.path)
    failures.push(`Invalid canonical: ${entry.path}`);
  if (!nodes.some((node) => node.tagName === "h1")) failures.push(`Missing heading: ${entry.path}`);
  if (!nodes.some((node) => attr(node, "name") === "description" && attr(node, "content")))
    failures.push(`Missing description: ${entry.path}`);
  const noIndex = nodes.some(
    (node) => attr(node, "name") === "robots" && attr(node, "content")?.includes("noindex"),
  );
  if (noIndex !== manifest.noIndex) failures.push(`Index policy differs: ${entry.path}`);
  for (const node of nodes.filter((node) => attr(node, "type") === "application/ld+json")) {
    try {
      JSON.parse((node.childNodes ?? []).map((child) => child.value ?? "").join(""));
    } catch {
      failures.push(`Invalid JSON-LD: ${entry.path}`);
    }
  }
}
const redirectPaths = new Set();
for (const { from, to } of manifest.redirects) {
  const source = from.replace(/\/$/, "");
  const target = new URL(to, manifest.origin);
  if (
    !/^\/(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(source) ||
    !to.startsWith("/") ||
    to.startsWith("//") ||
    target.origin !== manifest.origin ||
    target.search ||
    redirectPaths.has(source) ||
    paths.has(source + "/") ||
    !paths.has(target.pathname) ||
    source + "/" === target.pathname
  )
    failures.push(`Invalid redirect: ${from} -> ${to}`);
  const targetFile = await fileFor(target.pathname);
  if (
    target.hash &&
    !pages
      .get(targetFile)
      ?.some((node) => attr(node, "id") === decodeURIComponent(target.hash.slice(1)))
  )
    failures.push(`Missing redirect anchor: ${from} -> ${to}`);
  redirectPaths.add(source);
}
for (const [file, nodes] of pages) {
  const outputPath = relative(root, file).split(sep).join("/");
  const base = new URL("/" + outputPath.replace(/index\.html$/, ""), manifest.origin);
  const ids = nodes.map((node) => attr(node, "id")).filter(Boolean);
  if (new Set(ids).size !== ids.length) failures.push(`Duplicate HTML id: ${relative(root, file)}`);
  const ogImage = nodes.find((node) => attr(node, "property") === "og:image");
  const twitterImage = nodes.find((node) => attr(node, "name") === "twitter:image");
  if (attr(ogImage, "content") !== attr(twitterImage, "content"))
    failures.push(`Social images differ: ${relative(root, file)}`);
  for (const node of nodes.filter((node) => node.tagName === "img" || node === ogImage)) {
    const src = attr(node, node.tagName === "img" ? "src" : "content");
    if (!src) continue;
    const image = new URL(src, manifest.origin);
    if (image.origin === manifest.origin && !(await fileFor(image.pathname)))
      failures.push(`Missing local image: ${image.pathname}`);
  }
  const canonical = nodes.find((node) => attr(node, "rel") === "canonical");
  if (
    (!outputPath.endsWith("/index.html") && outputPath !== "index.html") ||
    attr(canonical, "href") !== base.href
  )
    failures.push(`Canonical differs from hosted directory URL: ${relative(root, file)}`);
  for (const node of nodes.filter((node) => node.tagName === "a")) {
    const href = attr(node, "href");
    if (!href) continue;
    let url;
    try {
      url = new URL(href, base);
    } catch {
      failures.push(`Invalid link in ${relative(root, file)}`);
      continue;
    }
    if (url.origin !== manifest.origin) continue;
    const redirect = manifest.redirects.find(
      (entry) => entry.from.replace(/\/$/, "") === url.pathname.replace(/\/$/, ""),
    );
    const destination = await fileFor(
      redirect ? new URL(redirect.to, manifest.origin).pathname : url.pathname,
    );
    if (!destination) failures.push(`Broken link: ${relative(root, file)} -> ${url.pathname}`);
    else if (pages.has(destination) && (redirect || !url.pathname.endsWith("/")))
      failures.push(`Link requires a redirect: ${relative(root, file)} -> ${url.pathname}`);
    else if (
      url.hash &&
      pages.has(destination) &&
      !pages
        .get(destination)
        .some((item) => attr(item, "id") === decodeURIComponent(url.hash.slice(1)))
    )
      failures.push(`Missing anchor: ${relative(root, file)} -> ${url.pathname}${url.hash}`);
  }
}
const sitemap = await readFile(resolve(root, "sitemap.xml"), "utf8");
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const expected = manifest.noIndex
  ? []
  : manifest.pages.map((entry) => manifest.origin + entry.path);
if (JSON.stringify(listed.sort()) !== JSON.stringify(expected.sort()))
  failures.push("Sitemap differs from publication inventory");
const llms = await readFile(resolve(root, "llms.txt"), "utf8");
const llmsPaths = [...llms.matchAll(/^- \[.*\]\(([^)]+)\):/gm)].map((match) => match[1]);
// llms.txt is consumed out of page context; links must be absolute like the sitemap/RSS.
if (llmsPaths.some((href) => !/^https?:\/\//.test(href)))
  failures.push("LLMs links must be absolute URLs");
if (
  JSON.stringify(llmsPaths.sort()) !==
  JSON.stringify((manifest.noIndex ? [] : [...paths].map((path) => manifest.origin + path)).sort())
)
  failures.push("LLMs links differ from publication inventory");
const rss = await readFile(resolve(root, "rss.xml"), "utf8");
const feedLinks = [...rss.matchAll(/<guid isPermaLink="true">([^<]+)<\/guid>/g)].map(
  (match) => match[1],
);
const expectedFeed = manifest.noIndex
  ? []
  : manifest.pages
      .filter((entry) => /^\/guides\/[^/]+\/$/.test(entry.path))
      .map((entry) => manifest.origin + entry.path);
if (JSON.stringify(feedLinks.sort()) !== JSON.stringify(expectedFeed.sort()))
  failures.push("RSS differs from publication inventory");
if (failures.length) throw new Error([...new Set(failures)].join("\n"));
// Cloudflare Workers static assets understands this file. Withdrawn aliases disappear.
await writeFile(
  resolve(root, "_redirects"),
  manifest.redirects
    .map(({ from, to }) => {
      const plain = from.replace(/\/$/, "");
      return `${plain} ${to} 301\n${plain}/ ${to} 301`;
    })
    .join("\n") + "\n",
);
console.log(
  `Publication validation passed: ${manifest.pages.length} public pages, ${manifest.redirects.length} redirects; noIndex=${manifest.noIndex}`,
);
