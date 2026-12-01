import { cp, mkdtemp, mkdir, readFile, symlink, writeFile, rm, access } from "node:fs/promises";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = process.cwd();
await mkdir(resolve(root, ".sextant.local"), { recursive: true });
const temp = await mkdtemp(resolve(root, ".sextant.local/content-lifecycle-"));
const app = resolve(root, "apps/content");
const fixture = {
  id: "lifecycle-test",
  slug: "lifecycle-first",
  title: "Lifecycle fixture",
  description: "A controlled publication fixture",
  type: "tutorial",
  status: "draft",
  author: { name: "Test editor", type: "Person" },
  published: "2026-11-20",
  updated: "2026-11-20",
  sources: [{ title: "Reference", url: "https://example.org/reference" }],
  body: "Unique lifecycle answer",
  related: [],
  aliases: [],
};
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
  async function build(entry, noIndex = false) {
    await writeFile(
      resolve(temp, "src/data/publications.ts"),
      `export const publications = ${JSON.stringify([entry])};\n`,
    );
    const run = spawnSync("pnpm", ["build"], {
      cwd: temp,
      env: {
        ...process.env,
        PUBLIC_SITE_URL: "https://content.example.org",
        PUBLIC_SAAS_SITE_URL: "https://app.example.org",
        PUBLIC_NO_INDEX: String(noIndex),
      },
      encoding: "utf8",
    });
    if (run.status !== 0) throw new Error(run.stdout + run.stderr);
    const dist = resolve(temp, "dist/client");
    return {
      dist,
      manifest: JSON.parse(await readFile(resolve(dist, "content-manifest.json"), "utf8")),
      rss: await readFile(resolve(dist, "rss.xml"), "utf8"),
      llms: await readFile(resolve(dist, "llms-full.txt"), "utf8"),
      sitemap: await readFile(resolve(dist, "sitemap.xml"), "utf8"),
      redirects: await readFile(resolve(dist, "_redirects"), "utf8"),
    };
  }
  let out = await build(fixture);
  assert.equal(await exists(resolve(out.dist, "guides/lifecycle-first/index.html")), false);
  assert(!out.llms.includes(fixture.body));
  assert(!out.rss.includes("<item>"));
  fixture.status = "published";
  out = await build(fixture);
  assert(await exists(resolve(out.dist, "guides/lifecycle-first/index.html")));
  assert(out.llms.includes(fixture.body));
  assert(out.sitemap.includes("/guides/lifecycle-first"));
  assert(out.rss.includes("/guides/lifecycle-first/"));
  // Corrupt independent output surfaces, not just the generator's own return values.
  async function rejectsOutput(file, mutate, message) {
    const target = resolve(out.dist, file);
    const original = await readFile(target, "utf8");
    try {
      await writeFile(target, mutate(original));
      const result = spawnSync("node", ["scripts/validate-publication.mjs"], {
        cwd: temp,
        encoding: "utf8",
      });
      assert.notEqual(result.status, 0);
      assert((result.stdout + result.stderr).includes(message), result.stdout + result.stderr);
    } finally {
      await writeFile(target, original);
    }
  }
  await rejectsOutput(
    "content-manifest.json",
    (raw) => {
      const manifest = JSON.parse(raw);
      manifest.pages.find((page) => page.path === "/guides/lifecycle-first/").path =
        "/guides/lifecycle-first";
      return JSON.stringify(manifest);
    },
    "Noncanonical directory path",
  );
  await rejectsOutput(
    "guides/lifecycle-first/index.html",
    (html) =>
      html.replace(
        'href="https://content.example.org/guides/lifecycle-first/"',
        'href="https://content.example.org/guides/lifecycle-first"',
      ),
    "Canonical differs from hosted directory URL",
  );
  await rejectsOutput(
    "guides/lifecycle-first/index.html",
    (html) => html.replace('href="/guides/"', 'href="/guides"'),
    "Link requires a redirect",
  );
  await rejectsOutput(
    "content-manifest.json",
    (raw) => {
      const manifest = JSON.parse(raw);
      manifest.redirects = [{ from: "/guides/old", to: "/guides/lifecycle-first" }];
      return JSON.stringify(manifest);
    },
    "Invalid redirect",
  );
  await rejectsOutput(
    "llms.txt",
    (raw) =>
      raw.replace(
        "(https://content.example.org/guides/lifecycle-first/)",
        "(https://content.example.org/guides/lifecycle-first)",
      ),
    "LLMs links differ",
  );
  await rejectsOutput(
    "rss.xml",
    (raw) => raw.replace("/guides/lifecycle-first/</guid>", "/guides/draft-leak/</guid>"),
    "RSS differs",
  );
  await rejectsOutput(
    "content-manifest.json",
    (raw) => {
      const manifest = JSON.parse(raw);
      manifest.redirects = [{ from: "/old-answer", to: "/guides/lifecycle-first/#missing" }];
      return JSON.stringify(manifest);
    },
    "Missing redirect anchor",
  );
  fixture.body = "Substantively updated lifecycle answer";
  fixture.updated = "2026-11-21";
  fixture.slug = "lifecycle-renamed";
  fixture.aliases = ["lifecycle-first"];
  out = await build(fixture);
  assert.equal(await exists(resolve(out.dist, "guides/lifecycle-first/index.html")), false);
  assert(out.redirects.includes("/guides/lifecycle-first /guides/lifecycle-renamed/ 301"));
  assert(out.llms.includes(fixture.body));
  assert(out.sitemap.includes("<lastmod>2026-11-21</lastmod>"));
  out = await build(fixture, true);
  assert(!out.sitemap.includes("<loc>"));
  assert(!out.llms.includes(fixture.body));
  assert(!out.rss.includes("<item>"));
  const html = await readFile(resolve(out.dist, "guides/lifecycle-renamed/index.html"), "utf8");
  assert(html.includes('content="noindex, nofollow"'));
  fixture.status = "withdrawn";
  out = await build(fixture);
  assert.equal(await exists(resolve(out.dist, "guides/lifecycle-renamed/index.html")), false);
  assert(!out.redirects.includes("lifecycle"));
  assert(!out.llms.includes(fixture.body));
  assert(!out.rss.includes("<item>"));
  assert(!out.manifest.pages.some((p) => p.path.includes("lifecycle")));
  console.log(
    "Content lifecycle passed: draft, publish, edit/rename, noindex, withdraw; isolated builds and Pagefind completed.",
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
