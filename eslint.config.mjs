import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import eslintConfigPrettier from "eslint-config-prettier";

const typeCheckedFiles = [
  "apps/saas/src/**/*.{ts,tsx}",
  "apps/content/src/**/*.ts",
  "packages/*/src/**/*.ts",
];

export default tseslint.config(
  {
    ignores: [
      "**/.worktrees/**",
      "**/.sextant.local/**",
      "**/node_modules/**",
      "**/dist/**",
      "**/.astro/**",
      "**/.wrangler/**",
      "**/.output/**",
      "**/coverage/**",
      "**/routeTree.gen.ts",
      "**/*.gen.ts",
      "**/playwright-report/**",
      "**/test-results/**",
      "docs/**",
      "**/*.config.{js,mjs,ts}",
      "**/*.d.ts",
      "**/*.d.mts",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,cts,mjs,cjs,js}"],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      "no-var": "error",
      eqeqeq: ["error", "smart"],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": [
        "error",
        { prefer: "type-imports", fixStyle: "inline-type-imports" },
      ],
    },
  },
  {
    files: typeCheckedFiles,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": "error",
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      "@typescript-eslint/no-base-to-string": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/unbound-method": ["error", { ignoreStatic: true }],
    },
  },
  {
    files: ["**/*.{astro}"],
    rules: {
      // Astro files are linted via `astro check`; keep ESLint off the markup.
      "no-undef": "off",
    },
  },
  eslintConfigPrettier,
);
