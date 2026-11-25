import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import { siteConfig } from "@sextant/site-config";
import { themeBootstrap } from "./theme";

test.each([
  { mode: "system", osDark: true, saved: null, enabled: true, blocked: false, dark: true },
  { mode: "system", osDark: false, saved: null, enabled: true, blocked: false, dark: false },
  { mode: "light", osDark: true, saved: null, enabled: true, blocked: false, dark: false },
  { mode: "dark", osDark: false, saved: null, enabled: true, blocked: false, dark: true },
  { mode: "dark", osDark: true, saved: "light", enabled: true, blocked: false, dark: false },
  { mode: "light", osDark: false, saved: "dark", enabled: true, blocked: false, dark: true },
  { mode: "light", osDark: true, saved: "dark", enabled: false, blocked: false, dark: false },
  { mode: "system", osDark: true, saved: "light", enabled: false, blocked: false, dark: true },
  { mode: "system", osDark: true, saved: "invalid", enabled: true, blocked: false, dark: true },
  { mode: "system", osDark: true, saved: null, enabled: true, blocked: true, dark: true },
] as const)("theme before hydration: %j", ({ mode, osDark, saved, enabled, blocked, dark }) => {
  const config = structuredClone(siteConfig);
  config.appearance = { defaultTheme: mode };
  config.widgets.themeToggle = enabled;
  const classes = new Set<string>();
  runInNewContext(themeBootstrap(config), {
    window: { matchMedia: () => ({ matches: osDark }) },
    localStorage: {
      getItem: () => {
        if (blocked) throw new Error("blocked");
        return saved;
      },
    },
    document: {
      documentElement: {
        classList: {
          toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
        },
      },
    },
  });
  expect(classes.has("dark")).toBe(dark);
});
