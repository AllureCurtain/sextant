import { access, readdir, readFile } from "node:fs/promises";
import { extname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REQUIRED_FONTS = [
  "plus-jakarta-sans-latin-400.woff2",
  "plus-jakarta-sans-latin-400-italic.woff2",
  "plus-jakarta-sans-latin-700.woff2",
  "editorial-serif-latin-400.woff2",
  "editorial-serif-latin-400-italic.woff2",
  "mono-latin-400.woff2",
  "OFL.txt",
];

const REQUIRED_DESIGN_TOKENS = [
  "sextant-theme",
  "#fafaf9",
  "#09090b",
  "#f4f4f2",
  "#0d0d10",
  "#141418",
  "#c26d1f",
  "#e8a855",
  "#0c0c0e",
  "Plus Jakarta Sans",
  "Instrument Serif",
];

const BANNED_UI_PATTERNS = [
  { label: "transition-all", regex: /\btransition-all\b/ },
  { label: "legacy purple #574bd9", regex: /#574bd9/i },
  { label: "legacy purple #6d64f0", regex: /#6d64f0/i },
  { label: "legacy lavender #f0eff6", regex: /#f0eff6/i },
  { label: "external Google Fonts stylesheet", regex: /fonts\.googleapis\.com/i },
  {
    label: "bluish/purple Tailwind utility",
    regex: /\b(?:bg|text|border|from|via|to|ring)-(?:sky|cyan|indigo|violet|purple)-\d{2,3}\b/,
  },
];

async function walkFiles(dir, extensions) {
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "dist", ".astro", ".wrangler"].includes(entry.name)) continue;
      results.push(...(await walkFiles(full, extensions)));
    } else if (extensions.has(extname(entry.name))) {
      results.push(full);
    }
  }
  return results;
}

export async function checkDesignSystem(rootDir) {
  const failures = [];

  const designPath = resolve(rootDir, "DESIGN.md");
  let designText = "";
  try {
    designText = await readFile(designPath, "utf8");
  } catch {
    return ["Missing root DESIGN.md specification"];
  }

  for (const token of REQUIRED_DESIGN_TOKENS) {
    if (!designText.toLowerCase().includes(token.toLowerCase())) {
      failures.push(`DESIGN.md missing canonical token '${token}'`);
    }
  }

  for (const [label, relCss, requiredCssTokens] of [
    [
      "SaaS stylesheet",
      "apps/saas/src/styles.css",
      [
        "#fafaf9",
        "#09090b",
        "#f4f4f2",
        "#0d0d10",
        "#141418",
        "#c26d1f",
        "#e8a855",
        "#0c0c0e",
        "--color-auto",
        "--color-needs",
        "/fonts/plus-jakarta-sans-latin-400.woff2",
      ],
    ],
    [
      "Content stylesheet",
      "apps/content/src/styles/global.css",
      [
        "#fafaf9",
        "#09090b",
        "#c26d1f",
        "#e8a855",
        "#0c0c0e",
        "/fonts/plus-jakarta-sans-latin-400.woff2",
      ],
    ],
  ]) {
    const cssPath = resolve(rootDir, relCss);
    let cssText = "";
    try {
      cssText = await readFile(cssPath, "utf8");
    } catch {
      failures.push(`Missing ${label}: ${relCss}`);
      continue;
    }
    for (const tok of requiredCssTokens) {
      if (!cssText.toLowerCase().includes(tok.toLowerCase())) {
        failures.push(`${relCss} missing required design token '${tok}'`);
      }
    }
  }

  for (const fontDirRel of ["apps/saas/public/fonts", "apps/content/public/fonts"]) {
    for (const file of REQUIRED_FONTS) {
      const target = resolve(rootDir, fontDirRel, file);
      try {
        await access(target);
      } catch {
        failures.push(`Missing self-hosted font asset: ${fontDirRel}/${file}`);
      }
    }
  }

  const uiRoots = [
    resolve(rootDir, "apps/saas/src/components"),
    resolve(rootDir, "apps/saas/src/routes"),
    resolve(rootDir, "apps/content/src"),
  ];
  const uiFiles = [
    resolve(rootDir, "apps/saas/src/styles.css"),
    ...(
      await Promise.all(
        uiRoots.map((dir) => walkFiles(dir, new Set([".ts", ".tsx", ".astro", ".css"]))),
      )
    ).flat(),
  ];

  for (const filePath of uiFiles) {
    const rel = relative(rootDir, filePath).replaceAll("\\", "/");
    if (rel.endsWith("publications.ts") || rel.endsWith("keywords.ts")) continue;
    const content = await readFile(filePath, "utf8");
    for (const rule of BANNED_UI_PATTERNS) {
      if (rule.regex.test(content)) {
        failures.push(`${rel} contains banned ${rule.label}`);
      }
    }
  }

  return failures;
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const failures = await checkDesignSystem(root);
  if (failures.length > 0) {
    console.error("Design system token check failed:");
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
  console.log(
    "Design system check passed: DESIGN.md tokens, self-hosted WOFF2 fonts, and anti-regression rules verified across apps/saas and apps/content.",
  );
}
