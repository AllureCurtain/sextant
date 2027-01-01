import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LEGACY_DOMAIN = "785777.xyz";

export const ACTIVE_CONFIG_FILES = [
  "README.md",
  "START.md",
  "packages/site-config/src/site.ts",
  "packages/create-sextant/README.md",
  "apps/saas/wrangler.jsonc",
  "apps/content/wrangler.toml",
  "packages/guides-search/wrangler.toml",
];

const SEMVER_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const TAG_PATTERN = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const SHA40_PATTERN = /^[0-9a-f]{40}$/;
const RELEASE_HEADING_PATTERN =
  /^## \[(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\] - (\d{4}-\d{2}-\d{2})$/;
const LINK_REF_PATTERN = /^\[[^\]]+\]:\s+https?:\/\//;

export function parseReleaseArgs(argv) {
  const options = {
    tag: null,
    extractNotes: false,
    verifyLauncher: false,
    verifyPublic: false,
    expectedRevision: null,
    root: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
      continue;
    }
    if (arg === "--extract-notes") {
      options.extractNotes = true;
      continue;
    }
    if (arg === "--verify-public") {
      options.verifyPublic = true;
      continue;
    }
    if (arg === "--verify-launcher") {
      options.verifyLauncher = true;
      continue;
    }
    if (arg === "--tag") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --tag (expected vX.Y.Z)");
      }
      options.tag = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--tag=")) {
      const value = arg.slice("--tag=".length);
      if (!value) {
        throw new Error("Missing value for --tag (expected vX.Y.Z)");
      }
      options.tag = value;
      continue;
    }
    if (arg === "--expected-revision") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --expected-revision (expected 40-char hex SHA)");
      }
      options.expectedRevision = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--expected-revision=")) {
      const value = arg.slice("--expected-revision=".length);
      if (!value) {
        throw new Error("Missing value for --expected-revision (expected 40-char hex SHA)");
      }
      options.expectedRevision = value;
      continue;
    }
    if (arg === "--root") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("Missing value for --root");
      }
      options.root = next;
      i += 1;
      continue;
    }
    if (arg.startsWith("--root=")) {
      const value = arg.slice("--root=".length);
      if (!value) {
        throw new Error("Missing value for --root");
      }
      options.root = value;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}`);
  }

  if (options.extractNotes && !options.tag) {
    throw new Error("--extract-notes requires --tag vX.Y.Z");
  }

  return options;
}

export function parseChangelog(changelogText) {
  const lines = changelogText.replaceAll("\r\n", "\n").split("\n");
  let hasUnreleased = false;
  const releases = [];
  const invalidHeadings = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line.startsWith("## [")) continue;

    if (line === "## [Unreleased]") {
      hasUnreleased = true;
      continue;
    }

    const match = RELEASE_HEADING_PATTERN.exec(line);
    if (!match) {
      invalidHeadings.push(line);
      continue;
    }

    const [, version, date] = match;
    const bodyLines = [];
    for (let j = i + 1; j < lines.length; j += 1) {
      const next = lines[j];
      const trimmed = next.trim();
      if (trimmed.startsWith("## [") || LINK_REF_PATTERN.test(trimmed)) {
        break;
      }
      bodyLines.push(next);
    }

    releases.push({
      version,
      date,
      heading: line,
      body: bodyLines.join("\n").trim(),
    });
  }

  return { hasUnreleased, releases, invalidHeadings };
}

export function extractChangelogSection(changelogText, tagOrVersion) {
  const normalized = tagOrVersion.startsWith("v") ? tagOrVersion.slice(1) : tagOrVersion;
  if (!SEMVER_PATTERN.test(normalized)) {
    return null;
  }

  const { releases } = parseChangelog(changelogText);
  return releases.find((entry) => entry.version === normalized) ?? null;
}

export async function validateReleaseWorkspace(rootDir, options = {}) {
  const failures = [];
  let latestVersion = null;
  let launcherVersion = null;
  let pinnedRevision = null;
  let notes = null;

  // 1. Validate CHANGELOG.md
  const changelogPath = resolve(rootDir, "CHANGELOG.md");
  let changelogText = null;
  try {
    changelogText = await readFile(changelogPath, "utf8");
  } catch {
    failures.push("Missing root CHANGELOG.md");
  }

  if (changelogText !== null) {
    const parsed = parseChangelog(changelogText);
    if (!parsed.hasUnreleased) {
      failures.push("CHANGELOG.md must contain a '## [Unreleased]' heading");
    }
    for (const heading of parsed.invalidHeadings) {
      failures.push(
        `CHANGELOG.md contains invalid release heading '${heading}' (expected '## [X.Y.Z] - YYYY-MM-DD')`,
      );
    }
    if (parsed.releases.length === 0) {
      failures.push(
        "CHANGELOG.md must contain at least one release heading ('## [X.Y.Z] - YYYY-MM-DD')",
      );
    } else {
      latestVersion = parsed.releases[0].version;
    }

    if (options.tag) {
      if (!TAG_PATTERN.test(options.tag)) {
        failures.push(`Invalid release tag '${options.tag}' (expected format 'vX.Y.Z')`);
      } else {
        const section = extractChangelogSection(changelogText, options.tag);
        if (!section) {
          failures.push(`CHANGELOG.md does not contain a release section for tag '${options.tag}'`);
        } else if (section.body.length === 0) {
          failures.push(`CHANGELOG.md section for tag '${options.tag}' is empty`);
        } else {
          notes = `${section.heading}\n\n${section.body}`;
        }
      }
    }
  }

  // 2. Validate packages/create-sextant/package.json
  const launcherPkgPath = resolve(rootDir, "packages/create-sextant/package.json");
  try {
    const pkgRaw = await readFile(launcherPkgPath, "utf8");
    const pkg = JSON.parse(pkgRaw);
    if (typeof pkg.version !== "string" || !SEMVER_PATTERN.test(pkg.version)) {
      failures.push(
        `packages/create-sextant/package.json has invalid semver version '${String(pkg.version)}'`,
      );
    } else {
      launcherVersion = pkg.version;
    }
    if (typeof pkg.templateRevision !== "string" || !SHA40_PATTERN.test(pkg.templateRevision)) {
      failures.push("create-sextant has invalid revision (expected 40-char lowercase hex SHA)");
    } else {
      pinnedRevision = pkg.templateRevision;
    }
  } catch {
    failures.push("Missing or invalid packages/create-sextant/package.json");
  }

  try {
    await readFile(resolve(rootDir, "packages/create-sextant/index.mjs"));
  } catch {
    failures.push("Missing packages/create-sextant/index.mjs");
  }

  // 3. Verify active runtime/storefront config files do not leak legacy domain
  for (const relPath of ACTIVE_CONFIG_FILES) {
    const fullPath = resolve(rootDir, relPath);
    try {
      const content = await readFile(fullPath, "utf8");
      if (content.toLowerCase().includes(LEGACY_DOMAIN)) {
        failures.push(`${relPath} contains legacy domain '${LEGACY_DOMAIN}'`);
      }
    } catch {
      failures.push(`Missing active configuration file: ${relPath}`);
    }
  }

  // 4. Release cuts precede the launcher pin, so enforce parity only on request.
  if (options.verifyLauncher || options.verifyPublic) {
    if (options.tag && launcherVersion && options.tag !== `v${launcherVersion}`) {
      failures.push(`Tag ${options.tag} does not match create-sextant ${launcherVersion}`);
    }
    if (latestVersion && launcherVersion && launcherVersion !== latestVersion) {
      failures.push(
        `packages/create-sextant/package.json version (${launcherVersion}) does not match latest CHANGELOG.md release (${latestVersion})`,
      );
    }
    if (options.expectedRevision) {
      if (!SHA40_PATTERN.test(options.expectedRevision)) {
        failures.push(
          `Invalid --expected-revision '${options.expectedRevision}' (expected 40-char lowercase hex SHA)`,
        );
      } else if (pinnedRevision && pinnedRevision !== options.expectedRevision) {
        failures.push(
          `create-sextant templateRevision (${pinnedRevision}) does not match expected revision (${options.expectedRevision})`,
        );
      }
    }
  }

  if (options.verifyPublic && failures.length === 0) {
    try {
      const response = await fetch("https://registry.npmjs.org/create-sextant/latest", {
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const published = await response.json();
      if (published.version !== launcherVersion || published.templateRevision !== pinnedRevision) {
        failures.push(
          `npm create-sextant@latest is ${published.version} (template ${published.templateRevision ?? "unreported"}), expected ${launcherVersion} (template ${pinnedRevision})`,
        );
      }
    } catch (error) {
      failures.push(`Cannot verify npm create-sextant@latest: ${error.message}`);
    }
  }

  return {
    failures,
    latestVersion,
    launcherVersion,
    pinnedRevision,
    notes,
  };
}

function printUsage() {
  console.log(
    [
      "Usage: node scripts/check-release.mjs [options]",
      "",
      "Options:",
      "  --tag vX.Y.Z                 Verify CHANGELOG.md contains non-empty notes for vX.Y.Z",
      "  --extract-notes              Print the extracted CHANGELOG.md section for --tag",
      "  --verify-launcher            Verify create-sextant version matches latest CHANGELOG.md release",
      "  --verify-public              Also compare npm latest version and template revision (online)",
      "  --expected-revision <sha>    Verify create-sextant pins the given 40-char lowercase hex SHA",
      "  --root <dir>                 Override repository root directory",
      "  -h, --help                   Show this help message",
    ].join("\n"),
  );
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  let args;
  try {
    args = parseReleaseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  if (args.help) {
    printUsage();
    process.exit(0);
  }

  const rootDir = args.root
    ? resolve(args.root)
    : resolve(fileURLToPath(new URL("..", import.meta.url)));

  const result = await validateReleaseWorkspace(rootDir, {
    tag: args.tag,
    verifyLauncher: args.verifyLauncher,
    verifyPublic: args.verifyPublic,
    expectedRevision: args.expectedRevision,
  });

  if (result.failures.length > 0) {
    console.error("Release parity check failed:");
    for (const failure of result.failures) {
      console.error(`  - ${failure}`);
    }
    process.exit(1);
  }

  if (args.extractNotes && result.notes) {
    console.log(result.notes);
    process.exit(0);
  }

  console.log(
    `Release check passed: latest CHANGELOG.md release ${result.latestVersion}, create-sextant ${result.launcherVersion} (revision ${result.pinnedRevision}), and ${ACTIVE_CONFIG_FILES.length} active config files verified.`,
  );
}
