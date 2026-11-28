import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pnpmCommand } from "./pnpm-command.mjs";
import { assertPortsAvailable, waitForTestServer } from "./test-server.mjs";

const root = process.cwd();
const port = 8788;
await assertPortsAvailable([port]);
await mkdir(resolve(root, ".sextant.local"), { recursive: true });
const temp = await mkdtemp(resolve(root, ".sextant.local/content-urls-"));
const origin = `http://127.0.0.1:${port}`;
const canonicalOrigin = "https://content.example.org";
let worker;
async function run(args) {
  const command = pnpmCommand(args);
  const child = spawn(command.executable, command.args, {
    cwd: temp,
    env: {
      ...process.env,
      CONTENT_SOURCE: "local",
      PUBLIC_SITE_URL: canonicalOrigin,
      PUBLIC_NO_INDEX: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (data) => (output += data));
  child.stderr.on("data", (data) => (output += data));
  const code = await new Promise((done, reject) => {
    child.once("error", reject);
    child.once("exit", done);
  });
  assert.equal(code, 0, output);
}
async function get(path) {
  return fetch(origin + path, { redirect: "manual", signal: AbortSignal.timeout(5000) });
}
async function redirect(from, to, status) {
  const response = await get(from);
  assert.equal(response.status, status, from);
  assert.equal(new URL(response.headers.get("location"), origin).href, origin + to, from);
  await response.body?.cancel();
}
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
    await cp(resolve(root, "apps/content", name), resolve(temp, name), { recursive: true });
  await symlink(resolve(root, "apps/content/node_modules"), resolve(temp, "node_modules"), "dir");
  // Exercise Astro's native SVG component path without the optional SVGO package.
  await writeFile(
    resolve(temp, "src/data/license-fixture.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><defs><style>.license-fixture{fill:#123456}</style></defs><title>Native SVG fixture</title><path class="license-fixture" d="M0 0h12v12H0z"/></svg>',
  );
  const homepage = resolve(temp, "src/pages/index.astro");
  await writeFile(
    homepage,
    (await readFile(homepage, "utf8"))
      .replace("---", '---\nimport SvgFixture from "../data/license-fixture.svg";')
      .replace("</Base>", '<SvgFixture data-native-svg="accepted" />\n</Base>'),
  );
  await run(["build"]);
  const config = JSON.parse(await readFile(resolve(temp, "dist/client/wrangler.json"), "utf8"));
  assert.equal(config.assets.html_handling, "force-trailing-slash");
  const command = pnpmCommand([
    "exec",
    "wrangler",
    "dev",
    "--port",
    String(port),
    "--ip",
    "127.0.0.1",
    "--inspector-port",
    "0",
  ]);
  worker = spawn(command.executable, command.args, {
    cwd: temp,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const log = createWriteStream(resolve(temp, "worker.log"));
  worker.stdout.pipe(log);
  worker.stderr.pipe(log);
  await waitForTestServer(origin + "/content-manifest.json", { child: worker });
  const svgHtml = await (await get("/")).text();
  assert(svgHtml.includes('data-native-svg="accepted"'));
  assert(svgHtml.includes("Native SVG fixture"));
  assert(svgHtml.includes(".license-fixture"));
  assert(svgHtml.includes('viewBox="0 0 12 12"'));
  const manifest = await (await get("/content-manifest.json")).json();
  assert.equal(manifest.noIndex, false);
  for (const { path } of manifest.pages) {
    const response = await get(path + "?source=regression&value=a%2Fb");
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert(html.includes(`rel="canonical" href="${canonicalOrigin}${path}"`), path);
    if (path !== "/")
      await redirect(
        path.slice(0, -1) + "?source=regression&value=a%2Fb",
        path + "?source=regression&value=a%2Fb",
        307,
      );
  }
  for (const { from, to } of manifest.redirects) {
    const target = new URL(to, origin);
    target.search = "?source=alias&value=a%2Fb";
    for (const suffix of ["", "/"])
      await redirect(
        from + suffix + "?source=alias&value=a%2Fb",
        target.pathname + target.search + target.hash,
        301,
      );
    const destination = await get(target.pathname);
    assert.equal(destination.status, 200);
    const html = await destination.text();
    if (target.hash) assert(html.includes(`id="${target.hash.slice(1)}"`), to);
  }
  for (const path of [
    "/sitemap.xml",
    "/robots.txt",
    "/llms.txt",
    "/llms-full.txt",
    "/pagefind/pagefind.js",
  ])
    assert.equal((await get(path)).status, 200, path);
  assert.equal((await get("/guides/absent-guide/")).status, 404);
  console.log(
    `Content Worker URLs passed: ${manifest.pages.length} canonical pages, both URL shapes, preserved queries, ${manifest.redirects.length} aliases, discovery/search assets and missing-page 404.`,
  );
} finally {
  if (worker && worker.exitCode === null && worker.signalCode === null) {
    const exited = new Promise((done) => worker.once("exit", done));
    process.kill(process.platform === "win32" ? worker.pid : -worker.pid, "SIGTERM");
    await exited;
  }
  await rm(temp, { recursive: true, force: true });
}
