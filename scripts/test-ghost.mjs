import { cp, mkdtemp, mkdir, readFile, symlink, writeFile, rm, access } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const root = process.cwd();
await mkdir(resolve(root, ".sextant.local"), { recursive: true });
const temp = await mkdtemp(resolve(root, ".sextant.local/ghost-lifecycle-"));
const app = resolve(root, "apps/content");
const key = "a".repeat(26);
const post = {
  id: "0123456789abcdef01234567",
  slug: "ghost-first",
  title: "Ghost fixture",
  html: '<h2 id="answer">Ghost lifecycle answer</h2><p>Published answer.</p>',
  excerpt: "Controlled CMS publication",
  published_at: "2026-11-20T10:00:00.000Z",
  updated_at: "2026-11-20T10:00:00.000Z",
  url: "https://cms.example.org/ghost-first/",
  visibility: "public",
  primary_author: { name: "Test editor" },
  feature_image: "https://cms.example.org/cover.png",
  feature_image_alt: "A source-controlled cover",
};
let posts = [post],
  fail = false,
  total;
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (fail) {
    res.writeHead(503);
    res.end("Unavailable");
    return;
  }
  assert.equal(url.pathname, "/ghost/api/content/posts/");
  assert.equal(url.searchParams.get("key"), key);
  res.setHeader("Content-Type", "application/json");
  res.end(
    JSON.stringify({
      posts,
      meta: { pagination: { page: 1, pages: 1, total: total ?? posts.length, next: null } },
    }),
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const exists = async (path) =>
  access(path).then(
    () => true,
    () => false,
  );
try {
  for (const name of [
    "src",
    "public",
    "scripts",
    "package.json",
    "astro.config.mjs",
    "tsconfig.json",
    "wrangler.toml",
  ])
    await cp(resolve(app, name), resolve(temp, name), { recursive: true });
  await symlink(resolve(app, "node_modules"), resolve(temp, "node_modules"), "dir");
  let lastPublished;
  async function build({ allowEmpty = false, expectedFailure = false } = {}) {
    const child = spawn("pnpm", ["build"], {
      cwd: temp,
      env: {
        ...process.env,
        CONTENT_SOURCE: "ghost",
        GHOST_URL: "https://cms.example.org",
        GHOST_CONTENT_API_KEY: key,
        GHOST_ALLOW_EMPTY: String(allowEmpty),
        SEXTANT_CONTENT_TEST: "true",
        GHOST_TEST_BASE_URL: `http://127.0.0.1:${server.address().port}`,
        PUBLIC_SITE_URL: "https://content.example.org",
        PUBLIC_SAAS_SITE_URL: "https://app.example.org",
        PUBLIC_NO_INDEX: "false",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (b) => (output += b));
    child.stderr.on("data", (b) => (output += b));
    const code = await new Promise((done, reject) => {
      child.once("error", reject);
      child.once("exit", done);
    });
    if (expectedFailure) {
      assert.notEqual(code, 0);
      assert(!output.includes(key));
      return;
    }
    if (code !== 0) throw new Error(output.replaceAll(key, "[key]"));
    const dist = resolve(temp, "dist/client");
    const out = {
      dist,
      rss: await readFile(resolve(dist, "rss.xml"), "utf8"),
      llms: await readFile(resolve(dist, "llms-full.txt"), "utf8"),
      sitemap: await readFile(resolve(dist, "sitemap.xml"), "utf8"),
      redirects: await readFile(resolve(dist, "_redirects"), "utf8"),
      manifest: JSON.parse(await readFile(resolve(dist, "content-manifest.json"), "utf8")),
    };
    // Model the workflow's success-only artifact promotion, outside the build directory.
    lastPublished = JSON.stringify(out.manifest);
    return out;
  }
  let out = await build();
  assert(await exists(resolve(out.dist, "guides/ghost-first/index.html")));
  assert(out.sitemap.includes("/guides/ghost-first"));
  assert(out.llms.includes("Ghost lifecycle answer"));
  assert(out.rss.includes("/guides/ghost-first/"));
  const html = await readFile(resolve(out.dist, "guides/ghost-first/index.html"), "utf8");
  assert(html.includes('href="#ghost-answer"'));
  assert(html.includes('alt="A source-controlled cover"'));
  assert(html.includes('property="og:image" content="https://cms.example.org/cover.png"'));
  assert(html.includes('name="twitter:image" content="https://cms.example.org/cover.png"'));
  const published = lastPublished;
  fail = true;
  await build({ expectedFailure: true });
  assert.equal(lastPublished, published);
  fail = false;
  total = 2;
  await build({ expectedFailure: true });
  assert.equal(lastPublished, published);
  total = undefined;
  posts = [];
  await build({ expectedFailure: true });
  assert.equal(lastPublished, published);
  posts = [post];
  post.slug = "ghost-renamed";
  post.url = "https://cms.example.org/ghost-renamed/";
  post.updated_at = "2026-11-21T10:00:00.000Z";
  post.html = "<p>Updated Ghost answer.</p>";
  await writeFile(
    resolve(temp, "src/data/ghost-overrides.ts"),
    `export const ghostOverrides = { "${post.id}": { aliases: ["ghost-first"] } };\n`,
  );
  out = await build();
  assert(!(await exists(resolve(out.dist, "guides/ghost-first/index.html"))));
  assert(out.redirects.includes("/guides/ghost-first /guides/ghost-renamed/ 301"));
  assert(out.llms.includes("Updated Ghost answer"));
  assert(out.sitemap.includes("2026-11-21"));
  posts = [];
  out = await build({ allowEmpty: true });
  assert(!(await exists(resolve(out.dist, "guides/ghost-renamed/index.html"))));
  assert(!out.redirects.includes("ghost-first"));
  assert(!out.llms.includes("Updated Ghost answer"));
  assert(!out.sitemap.includes("ghost-renamed"));
  assert(!out.rss.includes("<item>"));
  console.log(
    "Ghost build lifecycle passed: publish, outage, incomplete/empty rejection, edit/rename and intentional withdrawal. Successful builds include Pagefind and publication validation; failed builds are not promoted.",
  );
} finally {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await rm(temp, { recursive: true, force: true });
}
