import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_CONFIG_FILES,
  LEGACY_DOMAIN,
  extractChangelogSection,
  parseReleaseArgs,
  validateReleaseWorkspace,
} from "./check-release.mjs";

const VALID_SHA = "c3119db20cc3103f94fe581090946d6987fd3ad2";
const OTHER_SHA = "1111111111111111111111111111111111111111";

const SAMPLE_CHANGELOG = `# Changelog

## [Unreleased]

### Added

- Upcoming work.

## [0.2.0] - 2026-12-17

### Added

- Automated release workflow.

### Fixed

- Release parity validation.

## [0.1.0] - 2026-12-03

### Added

- Initial release.

[Unreleased]: https://github.com/AllureCurtain/sextant/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/AllureCurtain/sextant/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/AllureCurtain/sextant/releases/tag/v0.1.0
`;

async function createFixtureWorkspace(overrides: Record<string, string | null> = {}) {
  const tempRoot = await mkdtemp(join(tmpdir(), "sextant-release-check-"));
  const files: Record<string, string | null> = {
    "CHANGELOG.md": SAMPLE_CHANGELOG,
    "packages/create-sextant/package.json": JSON.stringify(
      { name: "create-sextant", version: "0.2.0", templateRevision: VALID_SHA },
      null,
      2,
    ),
    "packages/create-sextant/index.mjs": `#!/usr/bin/env node\nconst revision = "${VALID_SHA}";\n`,
    ...Object.fromEntries(ACTIVE_CONFIG_FILES.map((rel) => [rel, "clean config content\n"])),
    ...overrides,
  };

  for (const [relPath, content] of Object.entries(files)) {
    if (content === null) continue;
    const fullPath = join(tempRoot, relPath);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, content, "utf8");
  }

  return tempRoot;
}

describe("release parity check", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("checks the public version and pin only on request", async () => {
    const root = await createFixtureWorkspace();
    const registry = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ version: "0.1.0" }))
      .mockResolvedValueOnce(Response.json({ version: "0.2.0", templateRevision: OTHER_SHA }))
      .mockResolvedValueOnce(Response.json({ version: "0.2.0", templateRevision: VALID_SHA }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", registry);
    try {
      const wrongTag = await validateReleaseWorkspace(root, {
        tag: "v0.1.0",
        verifyLauncher: true,
      });
      expect(wrongTag.failures).toContain("Tag v0.1.0 does not match create-sextant 0.2.0");
      expect(registry).not.toHaveBeenCalled();
      const check = () => validateReleaseWorkspace(root, parseReleaseArgs(["--verify-public"]));
      expect((await check()).failures[0]).toContain("@latest is 0.1.0");
      expect((await check()).failures[0]).toContain(OTHER_SHA);
      expect((await check()).failures).toEqual([]);
      expect((await check()).failures[0]).toContain("HTTP 503");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("passes on the live repository workspace", async () => {
    const repoRoot = resolve(import.meta.dirname, "..");
    // Live CI allows CHANGELOG.md to cut a new tag before the follow-up create-sextant pin PR.
    const result = await validateReleaseWorkspace(repoRoot);
    expect(result.failures).toEqual([]);
    expect(result.latestVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(result.launcherVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(result.pinnedRevision).toMatch(/^[0-9a-f]{40}$/);
  });

  it("extracts release notes cleanly without adjacent releases or footer link refs", () => {
    const section = extractChangelogSection(SAMPLE_CHANGELOG, "v0.2.0");
    expect(section).not.toBeNull();
    expect(section?.version).toBe("0.2.0");
    expect(section?.date).toBe("2026-12-17");
    expect(section?.body).toContain("Automated release workflow.");
    expect(section?.body).toContain("Release parity validation.");
    expect(section?.body).not.toContain("Initial release.");
    expect(section?.body).not.toContain("[Unreleased]:");
  });

  it("validates --tag and returns formatted release notes", async () => {
    const tempRoot = await createFixtureWorkspace();
    try {
      const ok = await validateReleaseWorkspace(tempRoot, { tag: "v0.2.0" });
      expect(ok.failures).toEqual([]);
      expect(ok.notes).toContain("## [0.2.0] - 2026-12-17");
      expect(ok.notes).toContain("Automated release workflow.");

      const missing = await validateReleaseWorkspace(tempRoot, { tag: "v0.9.0" });
      expect(
        missing.failures.some((msg) => msg.includes("does not contain a release section")),
      ).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("flags missing Unreleased heading, invalid release heading, and empty release section", async () => {
    const badChangelog = `# Changelog

## [bad-heading]

## [0.2.0] - 2026-12-17

## [0.1.0] - 2026-12-03

- Non-empty.
`;
    const tempRoot = await createFixtureWorkspace({ "CHANGELOG.md": badChangelog });
    try {
      const result = await validateReleaseWorkspace(tempRoot, { tag: "v0.2.0" });
      expect(result.failures.some((msg) => msg.includes("## [Unreleased]"))).toBe(true);
      expect(result.failures.some((msg) => msg.includes("invalid release heading"))).toBe(true);
      expect(result.failures.some((msg) => msg.includes("is empty"))).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("flags invalid create-sextant semver and invalid pinned revision SHA", async () => {
    const tempRoot = await createFixtureWorkspace({
      "packages/create-sextant/package.json": JSON.stringify({
        name: "create-sextant",
        version: "not-a-semver",
        templateRevision: "ABCDEF1234",
      }),
      "packages/create-sextant/index.mjs": 'const revision = "ABCDEF1234";\n',
    });
    try {
      const result = await validateReleaseWorkspace(tempRoot);
      expect(result.failures.some((msg) => msg.includes("invalid semver version"))).toBe(true);
      expect(result.failures.some((msg) => msg.includes("invalid revision"))).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("detects stale legacy domain leaks in active storefront and wrangler configs", async () => {
    const tempRoot = await createFixtureWorkspace({
      "apps/saas/wrangler.jsonc": `{"vars":{"PUBLIC_SITE_URL":"demo.${LEGACY_DOMAIN}"}}`,
      "README.md": `Preview host: ${LEGACY_DOMAIN}`,
    });
    try {
      const result = await validateReleaseWorkspace(tempRoot);
      expect(
        result.failures.some(
          (msg) => msg.includes("apps/saas/wrangler.jsonc") && msg.includes(LEGACY_DOMAIN),
        ),
      ).toBe(true);
      expect(
        result.failures.some((msg) => msg.includes("README.md") && msg.includes(LEGACY_DOMAIN)),
      ).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("enforces --verify-launcher version parity and --expected-revision SHA match", async () => {
    const mismatchedRoot = await createFixtureWorkspace({
      "packages/create-sextant/package.json": JSON.stringify({
        name: "create-sextant",
        version: "0.1.0",
        templateRevision: VALID_SHA,
      }),
    });
    const matchedRoot = await createFixtureWorkspace();
    try {
      const mismatch = await validateReleaseWorkspace(mismatchedRoot, {
        verifyLauncher: true,
        expectedRevision: OTHER_SHA,
      });
      expect(
        mismatch.failures.some((msg) => msg.includes("does not match latest CHANGELOG.md release")),
      ).toBe(true);
      expect(
        mismatch.failures.some((msg) => msg.includes("does not match expected revision")),
      ).toBe(true);

      const matched = await validateReleaseWorkspace(matchedRoot, {
        verifyLauncher: true,
        expectedRevision: VALID_SHA,
      });
      expect(matched.failures).toEqual([]);
    } finally {
      await rm(mismatchedRoot, { recursive: true, force: true });
      await rm(matchedRoot, { recursive: true, force: true });
    }
  });

  it("parses CLI arguments and rejects invalid option combinations", () => {
    expect(
      parseReleaseArgs([
        "--tag",
        "v0.2.0",
        "--extract-notes",
        "--verify-launcher",
        "--expected-revision",
        VALID_SHA,
      ]),
    ).toEqual({
      tag: "v0.2.0",
      extractNotes: true,
      verifyLauncher: true,
      verifyPublic: false,
      expectedRevision: VALID_SHA,
      root: null,
      help: false,
    });

    expect(() => parseReleaseArgs(["--extract-notes"])).toThrow("--extract-notes requires --tag");
    expect(() => parseReleaseArgs(["--tag"])).toThrow("Missing value for --tag");
    expect(() => parseReleaseArgs(["--unknown"])).toThrow("Unknown argument");
  });
});
