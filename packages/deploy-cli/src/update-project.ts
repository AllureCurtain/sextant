import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { allowedTemplatePath, readTemplate } from "./create-project.ts";

export interface UpdateOptions {
  source: string;
  target: string;
  ref: string;
  output?: string;
  dryRun: boolean;
}
interface Manifest {
  version: 1;
  id: string;
  name: string;
  templateRevision: string;
}
interface Change {
  path: string;
  review: string | null;
}
export interface UpdatePlan {
  version: 1;
  projectId: string;
  projectName: string;
  productHead: string;
  from: string;
  to: string;
  source: string;
  target: string;
  changes: Change[];
  excludedFiles: number;
}

function git(cwd: string, args: string[]): string {
  try {
    return execFileSync("git", args, {
      cwd,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch {
    throw new Error(
      `Git ${args[0]} failed. Check the local repository, revision and permissions; provider output was omitted.`,
    );
  }
}
function root(path: string): string {
  const absolute = resolve(path);
  if (lstatSync(absolute).isSymbolicLink() || !lstatSync(absolute).isDirectory()) {
    throw new Error("Project and template roots must be regular directories, not symlinks.");
  }
  const canonical = realpathSync(absolute);
  if (realpathSync(git(canonical, ["rev-parse", "--show-toplevel"]).trim()) !== canonical) {
    throw new Error("Use a Git checkout root, not a directory inside another repository.");
  }
  return canonical;
}

export function protectedUpdateReason(path: string): string | null {
  if (
    [
      "packages/site-config/src/site.ts",
      "packages/site-config/src/capabilities.ts",
      "apps/saas/src/config/commerce.ts",
      "apps/saas/src/config/ai-assistant.ts",
      "apps/saas/src/server/routes/custom.ts",
      "package.json",
    ].includes(path) ||
    /^deploy\/.*\.json$/.test(path)
  )
    return "Project identity and public configuration";
  if (/^(?:apps|packages)\/[^/]+\/wrangler(?:\.[^/]+)?$/.test(path))
    return "Cloudflare resources, bindings and environment configuration";
  if (path.startsWith(".github/")) return "Repository workflows, permissions and deployment gates";
  if (/^apps\/saas\/drizzle(?:-postgres)?\//.test(path))
    return "Database migration history; review and apply locally first";
  if (
    ["README.md", "AGENTS.md", "GETTING-STARTED.md", "apps/saas/src/data/commits.json"].includes(
      path,
    )
  )
    return "Generated project-specific content";
  return null;
}

function outputPath(value: string, target: string): string {
  const absolute = resolve(value);
  if (lstatSync(absolute, { throwIfNoEntry: false })) {
    throw new Error(
      "Update output already exists, possibly from an interrupted run. Choose a new directory; nothing was overwritten.",
    );
  }
  let parent = dirname(absolute);
  while (!existsSync(parent)) parent = dirname(parent);
  const canonical = resolve(realpathSync(parent), relative(parent, absolute));
  // relative() returns an absolute path on a different Windows volume.
  if (canonical === target || canonical.startsWith(target + sep)) {
    throw new Error("Write the review bundle outside the product checkout.");
  }
  return canonical;
}

export function prepareUpdate(options: UpdateOptions, log = console.log): UpdatePlan {
  const source = root(options.source);
  const target = root(options.target);
  if (source === target) throw new Error("Use a separate local template checkout as --source.");
  const manifestPath = resolve(target, "sextant.project.json");
  if (
    !existsSync(manifestPath) ||
    !lstatSync(manifestPath).isFile() ||
    lstatSync(manifestPath).isSymbolicLink()
  ) {
    throw new Error("The product needs its regular public sextant.project.json creation manifest.");
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
  if (
    manifest.version !== 1 ||
    !/^[a-f0-9]{32}$/.test(manifest.id) ||
    !/^[a-z0-9][a-z0-9-]{0,49}$/.test(manifest.name) ||
    !/^[a-f0-9]{40,64}$/.test(manifest.templateRevision)
  ) {
    throw new Error(
      "Invalid project manifest. Restore its recorded creation/update revision; never guess a baseline.",
    );
  }
  git(target, ["ls-files", "--error-unmatch", "--", "sextant.project.json"]);
  if (git(target, ["status", "--porcelain", "--untracked-files=normal"]).trim()) {
    throw new Error(
      "Commit or safely stash product changes before preparing an update. Ignored secrets/local state are left alone.",
    );
  }
  if (
    git(target, ["ls-files", "--stage", "-z"])
      .split("\0")
      .some((entry) => /^(120000|160000) /.test(entry))
  ) {
    throw new Error("Product symlinks and submodules require a manual update review.");
  }
  const productHead = git(target, ["rev-parse", "--verify", "HEAD"]).trim();
  // Read tracked files without evaluating code from either selected revision.
  const base = readTemplate(source, manifest.templateRevision);
  const next = readTemplate(source, options.ref);
  try {
    git(source, ["merge-base", "--is-ancestor", base.revision, next.revision]);
  } catch {
    throw new Error(
      "The selected revision must descend from the project's recorded template revision.",
    );
  }
  const changed = git(source, [
    "diff",
    "--name-only",
    "--no-ext-diff",
    "--no-textconv",
    "--no-renames",
    "-z",
    base.revision,
    next.revision,
    "--",
  ])
    .split("\0")
    .filter(Boolean);
  const paths = changed.filter(allowedTemplatePath);
  const plan: UpdatePlan = {
    version: 1,
    projectId: manifest.id,
    projectName: manifest.name,
    productHead,
    from: base.revision,
    to: next.revision,
    source,
    target,
    changes: paths.map((path) => ({ path, review: protectedUpdateReason(path) })),
    excludedFiles: changed.length - paths.length,
  };
  if (!options.dryRun && !options.output)
    throw new Error("Provide --output for a new review directory, or use --dry-run.");
  const output = options.output ? outputPath(options.output, target) : undefined;
  log(
    `Project: ${manifest.name}\nProduct HEAD: ${productHead}\nTemplate: ${plan.from} → ${plan.to}\nSource changes: ${plan.changes.filter((change) => !change.review).length}; protected reviews: ${plan.changes.filter((change) => change.review).length}; excluded private/generated paths: ${plan.excludedFiles}`,
  );
  if (options.dryRun) {
    log("Dry run: no files, Git objects, refs or network resources changed.");
    return plan;
  }

  const patch = (selected: Change[]) =>
    selected.length
      ? git(source, [
          "-c",
          "core.quotePath=true",
          "diff",
          "--binary",
          "--full-index",
          "--no-color",
          "--src-prefix=a/",
          "--dst-prefix=b/",
          "--no-ext-diff",
          "--no-textconv",
          "--no-renames",
          base.revision,
          next.revision,
          "--",
          ...selected.map(({ path }) => `:(literal)${path}`),
        ])
      : "";
  const artifacts = {
    "source.patch": patch(plan.changes.filter((change) => !change.review)),
    "protected.patch": patch(plan.changes.filter((change) => change.review)),
    "REVIEW.md": report(plan),
  };
  mkdirSync(dirname(output!), { recursive: true });
  mkdirSync(output!); // Exclusive reservation: never adopt an existing/partial bundle.
  try {
    for (const [name, contents] of Object.entries(artifacts))
      writeFileSync(resolve(output!, name), contents, { flag: "wx" });
    // Completion marker is written last. Without it the bundle must not be applied.
    writeFileSync(
      resolve(output!, "update.json"),
      JSON.stringify(
        {
          ...plan,
          sha256: Object.fromEntries(
            Object.entries(artifacts).map(([name, contents]) => [
              name,
              createHash("sha256").update(contents).digest("hex"),
            ]),
          ),
        },
        null,
        2,
      ) + "\n",
      { flag: "wx" },
    );
  } catch {
    throw new Error(
      `Incomplete update bundle preserved at ${output}. Do not apply it; choose a new output directory. The product was not modified.`,
    );
  }
  log(
    `Review bundle: ${output}\nRead REVIEW.md before applying anything. The product and its revision manifest were not changed.`,
  );
  return plan;
}

export function verifyUpdateBundle(output: string): UpdatePlan {
  const directory = resolve(output);
  const read = (name: string) => {
    const path = resolve(directory, name);
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (!entry?.isFile() || entry.isSymbolicLink())
      throw new Error("Incomplete or unsafe update bundle; a regular artifact is missing.");
    return readFileSync(path, "utf8");
  };
  const manifest = JSON.parse(read("update.json")) as UpdatePlan & {
    sha256: Record<string, string>;
  };
  if (
    manifest.version !== 1 ||
    !/^[a-f0-9]{40,64}$/.test(manifest.from) ||
    !/^[a-f0-9]{40,64}$/.test(manifest.to)
  ) {
    throw new Error("Unsupported update bundle metadata.");
  }
  for (const name of ["source.patch", "protected.patch", "REVIEW.md"]) {
    const hash = createHash("sha256").update(read(name)).digest("hex");
    if (hash !== manifest.sha256?.[name])
      throw new Error(`Update bundle checksum mismatch: ${name}. Regenerate before applying.`);
  }
  return manifest;
}

function report(plan: UpdatePlan): string {
  return `# Template update review\n\nProject: ${plan.projectName}\n\n- Product HEAD: \`${plan.productHead}\`\n- Template base: \`${plan.from}\`\n- Selected template: \`${plan.to}\`\n- Excluded private/generated paths: ${plan.excludedFiles}\n\nThis bundle contains upstream source differences only. It does not contain product\nfiles or secrets and has not changed the product, its history or cloud resources.\nAn empty source.patch means there are no ordinary changes to apply. Protected\nchanges still need decisions. No update is complete merely because a patch applies.\n\n## Changes\n\n${plan.changes.map((change) => `- ${JSON.stringify(change.path)} — ${change.review ?? "Source patch; review the diff and any local conflicts"}`).join("\n") || "No eligible file changes."}\n\n## Application checklist\n\n1. Run project:update --verify --output PATH to check the completion marker and\n   SHA-256 hashes. Read\n   both patches. Never blindly apply protected.patch: it contains upstream\n   branding/resources/workflow/migration changes, not product-ready values.\n2. Confirm the product is still clean at the recorded Product HEAD. If it moved,\n   regenerate the bundle. Create a new task worktree inside the product repository\n   from its latest main; keep the primary checkout unchanged.\n3. Import the selected template Git objects from the same local template checkout\n   (fetch objects only; do not merge unrelated histories). Apply source.patch\n   with git apply --3way in the new worktree. Do not use a reverse/force patch,\n   checkout upstream configuration, or git reset --hard to bypass conflicts.\n4. Resolve conflicts and review protected changes individually. Preserve product\n   names, domains, resource IDs, secrets, CI deployment gates and existing database\n   history. Add the included new migrations only after reviewing them. If an old\n   applied migration changed upstream, design a forward migration instead.\n5. Install the pinned dependencies and run local migrations and the relevant\n   format/lint/typecheck/unit/build/browser checks. No remote migration or deploy\n   happens in this workflow. Review any new scripts before running them.\n6. After every source and protected-file decision is reviewed and acceptance\n   passes, change only templateRevision in sextant.project.json to\n   \`${plan.to}\`. Preserve its id and name. Record intentional skipped changes\n   in your product's update PR: advancing the baseline treats them as reviewed.\n7. Commit the reviewed code, docs, migration decisions and manifest together;\n   create a focused product PR. Merge through normal review. An abandoned update\n   leaves the original checkout and manifest unchanged.\n\nSee docs/TEMPLATE-UPDATES.md in the template checkout for exact commands,\nconflict recovery, secret handling and the acceptance record.\n`;
}
