import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { local, revision, rootEnv, writeJson } from "./local-paths.mjs";
import { stagingDatabase } from "./database-config.mjs";

// Opt-in hosted acceptance: two fixture accounts and at most two inference jobs.
// No test account passwords, cookies, provider output or source text enter reports.
const environment = { ...rootEnv(), ...process.env };
const directory = resolve(local, "ai-acceptance", `${Date.now()}-${randomUUID()}`);
const checks = [];
let phase = "configuration";
let passed = false;
let deployedRevision;
let responseStatuses;
let failureKind;
try {
  assert(
    [
      "--structured",
      "--image",
      "--speech",
      "--caption",
      "--edit",
      "--search",
      "--translate",
    ].filter((flag) => process.argv.includes(flag)).length <= 1,
    "Choose one acceptance mode",
  );
  const modelIndex = process.argv.indexOf("--model");
  const imageModel = modelIndex >= 0 ? process.argv[modelIndex + 1] : undefined;
  if (modelIndex >= 0) {
    assert(process.argv.includes("--edit") || process.argv.includes("--image"));
    assert(["schnell", "klein-4b", "klein-9b"].includes(imageModel));
    assert(!process.argv.includes("--edit") || imageModel !== "schnell");
  }
  const providerIndex = process.argv.indexOf("--provider");
  const searchProvider = providerIndex >= 0 ? process.argv[providerIndex + 1] : "ceramic";
  if (providerIndex >= 0) assert(process.argv.includes("--search"));
  assert(["ceramic", "exa", "linkup"].includes(searchProvider));
  const origin = new URL(environment.STAGING_SAAS_SITE_URL);
  assert.equal(origin.protocol, "https:");
  assert.match(origin.hostname, /^sextant-staging(?:-postgres)?-saas\.[a-z0-9-]+\.workers\.dev$/);
  assert.equal(origin.pathname, "/");
  assert(!origin.username && !origin.password && !origin.search && !origin.hash);
  const request = (path, account, body, key) =>
    fetch(new URL(path, origin), {
      method: body === undefined ? "GET" : "POST",
      redirect: "error",
      headers: {
        Origin: origin.origin,
        ...(account ? { Cookie: account.cookie } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(key ? { "Idempotency-Key": key } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  const health = await request("/api/health");
  const metadata = await health.json();
  assert.equal(health.status, 200);
  assert.equal(metadata.environment, "staging");
  assert.equal(metadata.revision, revision());
  deployedRevision = metadata.revision;
  assert.equal(health.headers.get("x-robots-tag"), "noindex, nofollow");
  const config = await (await request("/api/config")).json();
  assert.equal(config.resend, false);
  if (process.argv.includes("--search")) assert.equal(config.aiSearch, true);
  const stagingConfig = JSON.parse(
    readFileSync(resolve(local, stagingDatabase(environment).directory, "saas.json"), "utf8"),
  );
  assert.equal(stagingConfig.vars.EMAIL_PROVIDER, "test");
  assert.equal(stagingConfig.vars.REQUIRE_EMAIL_VERIFICATION, "false");
  assert.equal(stagingConfig.vars.PUBLIC_SITE_URL, origin.origin);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  async function register() {
    const credentials = {
      name: "AI Acceptance",
      email: `ai-${randomUUID()}@example.test`,
      password: randomBytes(24).toString("base64url"),
    };
    const response = await request("/api/auth/sign-up/email", null, credentials);
    assert.equal(response.status, 200);
    return {
      cookie: response.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; "),
    };
  }
  const credits = async (account) =>
    (await (await request("/api/entitlement", account)).json()).credits;
  phase = "registration";
  const owner = await register(),
    other = await register();
  assert.equal(await credits(owner), 10);
  const kinds = process.argv.includes("--search")
    ? ["search"]
    : process.argv.includes("--translate")
      ? ["translate"]
      : process.argv.includes("--edit")
        ? ["edit-image"]
        : process.argv.includes("--speech")
          ? ["speech"]
          : process.argv.includes("--caption")
            ? ["caption"]
            : process.argv.includes("--structured")
              ? ["taglines", "decision"]
              : process.argv.includes("--image")
                ? ["summarize", "image"]
                : ["summarize"];
  for (const kind of kinds) {
    phase = `${kind}-submission`;
    const before = await credits(owner);
    const key = randomUUID();
    let fileId;
    if (kind === "caption" || kind === "edit-image") {
      const form = new FormData();
      form.set(
        "file",
        new Blob([readFileSync(new URL("../tests/fixtures/caption.png", import.meta.url))], {
          type: "image/png",
        }),
        "caption.png",
      );
      const upload = await fetch(new URL("/api/files/upload", origin), {
        method: "POST",
        headers: { Origin: origin.origin, Cookie: owner.cookie },
        body: form,
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      assert.equal(upload.status, 201);
      fileId = (await upload.json()).id;
      assert.equal((await request(`/api/files/${fileId}/download`, other)).status, 404);
    }
    const input = {
      kind,
      ...(kind === "search" ? { searchProvider } : {}),
      ...(kind === "translate" ? { sourceLang: "en", targetLang: "fr" } : {}),
      ...(kind === "caption" ? { fileId, captionStyle: "brief" } : {}),
      ...(kind === "edit-image"
        ? { fileId, editStyle: "watercolor", imageModel: imageModel ?? "klein-4b" }
        : {}),
      ...(kind === "image" && imageModel ? { imageModel } : {}),
      text:
        kind === "search"
          ? "Cloudflare Workers documentation"
          : kind === "edit-image"
            ? "Keep the teal boat and red sail from image 0."
            : kind === "caption"
              ? "Describe the visible content."
              : kind === "image"
                ? "A small teal sailboat on calm water, simple illustration"
                : kind === "taglines"
                  ? "Sextant helps small teams launch independent websites with shared authentication, billing and content tools."
                  : kind === "decision"
                    ? "Checkout has failed for every customer for the past hour. Nobody can place orders. Please help restore service."
                    : "Sextant now stores background generation tasks. Repeated requests share one task. Failed tasks return their reserved credit.",
    };
    const responses = await Promise.all(
      Array.from({ length: 2 }, () => request("/api/ai/tasks", owner, input, key)),
    );
    responseStatuses = responses.map((r) => r.status);
    assert(responses.every((r) => r.status === 202));
    phase = `${kind}-deduplication`;
    const tasks = await Promise.all(responses.map((r) => r.json()));
    assert.equal(tasks[0].id, tasks[1].id);
    const id = tasks[0].id;
    phase = `${kind}-isolation`;
    assert.equal((await request(`/api/ai/tasks/${id}`, other)).status, 404);
    phase = `${kind}-conflict`;
    assert.equal(
      (await request("/api/ai/tasks", owner, { ...input, text: "Different source" }, key)).status,
      409,
    );
    phase = `${kind}-inference`;
    const began = Date.now();
    let task;
    for (let attempt = 0; attempt < 90; attempt++) {
      const response = await request(`/api/ai/tasks/${id}`, owner);
      assert.equal(response.status, 200);
      task = await response.json();
      if (["succeeded", "failed"].includes(task.status)) break;
      await new Promise((done) => setTimeout(done, 2000));
    }
    if (kind === "search" && task?.status === "failed") {
      assert.equal(await credits(owner), before);
      const { entries } = await (await request("/api/credits/ledger", owner)).json();
      assert.equal(
        entries.filter((e) => e.id === `settle:${id}` && e.kind === "release").length,
        1,
      );
      checks.push({
        kind,
        provider: searchProvider,
        failedTaskRefunded: true,
        persistedResult: false,
      });
    }
    assert.equal(task?.status, "succeeded");
    assert.equal(typeof task.result, "string");
    assert(task.result.length > 0);
    if (kind === "search") {
      const result = JSON.parse(task.result);
      assert.equal(result.provider, searchProvider);
      assert(Array.isArray(result.items) && result.items.length <= 5);
      for (const item of result.items) {
        const url = new URL(item.url);
        assert(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
        assert(typeof item.title === "string" && item.title.length > 0);
      }
    }
    if (kind === "taglines") {
      const result = JSON.parse(task.result);
      assert.equal(result.taglines.length, 5);
      assert(
        result.taglines.every(
          (line) => typeof line === "string" && line.trim() && line.length <= 160,
        ),
      );
      assert.equal(new Set(result.taglines.map((line) => line.toLowerCase())).size, 5);
    }
    if (kind === "translate") {
      const result = JSON.parse(task.result);
      assert.equal(result.sourceLang, "en");
      assert.equal(result.targetLang, "fr");
      assert(result.text.length > 0 && result.text.length <= 32000);
    }
    if (kind === "decision") {
      const result = JSON.parse(task.result);
      assert.equal(result.model, "clef");
      assert.equal(result.answers.urgent.type, "noul");
      assert.equal(result.answers.team.type, "choice");
      assert.equal(result.answers.severity.type, "score");
      assert(result.answers.urgent.noul >= 0 && result.answers.urgent.noul <= 1);
    }
    if (kind === "image" || kind === "speech" || kind === "edit-image") {
      assert.match(task.result, /^\/api\/files\/[0-9a-f-]+\/download$/);
      const file = await request(task.result, owner);
      assert.equal(file.status, 200);
      assert.equal(
        file.headers.get("content-type"),
        kind === "speech" ? "audio/mpeg" : "image/jpeg",
      );
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (kind === "speech") {
        assert(bytes.length > 100 && bytes.length <= 4 * 1024 * 1024);
        assert(
          (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
            (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
        );
      } else assert.deepEqual([...bytes.slice(0, 3)], [255, 216, 255]);

      assert.equal((await request(task.result, other)).status, 404);
    }
    const retry = await request("/api/ai/tasks", owner, input, key);
    assert.equal((await retry.json()).id, id);
    assert.equal(await credits(owner), before - 1);
    const { entries } = await (await request("/api/credits/ledger", owner)).json();
    assert.equal(entries.filter((e) => e.id === `reserve:${id}`).length, 1);
    assert.equal(entries.filter((e) => e.id === `settle:${id}` && e.kind === "commit").length, 1);
    const listing = await (await request("/api/ai/tasks", owner)).json();
    assert(listing.some((row) => row.id === id && row.result === task.result));
    checks.push({
      kind,
      ...(kind === "edit-image" ? { model: imageModel ?? "klein-4b" } : {}),
      repeatedRequests: 3,
      reservedCredits: 1,
      settledCredits: 1,
      crossUserDenied: true,
      persistedResult: true,
      elapsedMs: Date.now() - began,
    });
  }
  passed = true;
} catch (cause) {
  failureKind =
    cause instanceof assert.AssertionError
      ? "assertion"
      : cause instanceof TypeError
        ? "network-or-type"
        : "unclassified";
  console.error(`Hosted AI acceptance failed at ${phase}; private details omitted.`);
  process.exitCode = 1;
} finally {
  const report = {
    passed,
    revision: revision(),
    deployedRevision,
    phase,
    responseStatuses,
    failureKind,
    completedAt: new Date().toISOString(),
    checks,
  };
  writeJson(resolve(directory, "result.json"), report);
  console.log(JSON.stringify(report, null, 2));
}
