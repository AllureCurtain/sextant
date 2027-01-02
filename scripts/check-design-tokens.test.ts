import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { checkDesignSystem } from "./check-design-tokens.mjs";

describe("DESIGN.md cross-app token and anti-regression guard", () => {
  it("passes across the live monorepo stylesheets, routes, components, and self-hosted fonts", async () => {
    const repoRoot = resolve(import.meta.dirname, "..");
    const failures = await checkDesignSystem(repoRoot);
    expect(failures).toEqual([]);
  });

  it("flags banned transition-all, legacy purple hexes, external Google Fonts, and missing font assets", async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), "sextant-design-check-"));
    try {
      await mkdir(join(tempRoot, "apps/saas/src/components"), { recursive: true });
      await mkdir(join(tempRoot, "apps/saas/src/routes"), { recursive: true });
      await mkdir(join(tempRoot, "apps/saas/public/fonts"), { recursive: true });
      await mkdir(join(tempRoot, "apps/content/src/styles"), { recursive: true });
      await mkdir(join(tempRoot, "apps/content/public/fonts"), { recursive: true });

      await writeFile(
        join(tempRoot, "DESIGN.md"),
        [
          "sextant-theme #fafaf9 #09090b #f4f4f2 #0d0d10 #141418",
          "#c26d1f #e8a855 #0c0c0e Plus Jakarta Sans Instrument Serif",
        ].join(" "),
      );
      await writeFile(
        join(tempRoot, "apps/saas/src/styles.css"),
        [
          "#fafaf9 #09090b #f4f4f2 #0d0d10 #141418 #c26d1f #e8a855 #0c0c0e",
          "--color-auto --color-needs /fonts/plus-jakarta-sans-latin-400.woff2",
        ].join(" "),
      );
      await writeFile(
        join(tempRoot, "apps/content/src/styles/global.css"),
        "#fafaf9 #09090b #c26d1f #e8a855 #0c0c0e /fonts/plus-jakarta-sans-latin-400.woff2",
      );
      await writeFile(
        join(tempRoot, "apps/saas/src/components/bad.tsx"),
        '<div className="transition-all bg-indigo-500 text-[#574bd9]" />',
      );
      await writeFile(
        join(tempRoot, "apps/content/src/bad.astro"),
        '<link rel="stylesheet" href="https://fonts.googleapis.com/css2" />',
      );

      const failures = await checkDesignSystem(tempRoot);
      expect(failures.some((item) => item.includes("missing canonical token"))).toBe(false);
      expect(failures.some((item) => item.includes("missing required design token"))).toBe(false);
      expect(failures.some((item) => item.includes("transition-all"))).toBe(true);
      expect(failures.some((item) => item.includes("#574bd9"))).toBe(true);
      expect(failures.some((item) => item.includes("bluish/purple Tailwind utility"))).toBe(true);
      expect(failures.some((item) => item.includes("external Google Fonts"))).toBe(true);
      expect(failures.some((item) => item.includes("Missing self-hosted font asset"))).toBe(true);
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  });
});
