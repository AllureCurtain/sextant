import { afterEach, describe, expect, it, vi } from "vitest";
import { startBrowserAnalytics } from "./browser";

function browser() {
  const scripts: HTMLScriptElement[] = [];
  const track = vi.fn();
  vi.stubGlobal("window", {
    umami: { track },
    location: { href: "https://example.test/", pathname: "/" },
  });
  vi.stubGlobal("document", {
    referrer: "https://referrer.test/private?email=person",
    createElement: () => ({ dataset: {} }),
    head: { appendChild: (script: HTMLScriptElement) => scripts.push(script) },
  });
  return { scripts, track };
}
const config = {
  provider: "umami",
  websiteId: "00000000-0000-4000-8000-000000000001",
  scriptUrl: "https://stats.example.test/script.js",
} as const;
afterEach(() => vi.unstubAllGlobals());

describe("browser analytics lifecycle", () => {
  it("is inert on the server and when explicitly disabled", () => {
    expect(() => startBrowserAnalytics(config).pageview("https://example.test/")).not.toThrow();
    const { scripts } = browser();
    startBrowserAnalytics({ provider: "none" }).pageview("https://example.test/");
    expect(scripts).toHaveLength(0);
  });
  it("bounds delayed visits and keeps a single controller across remounts", () => {
    const { scripts, track } = browser();
    const controller = startBrowserAnalytics(config);
    expect(startBrowserAnalytics(config)).toBe(controller);
    for (let index = 0; index < 40; index++)
      controller.pageview(`https://example.test/page-${index}?token=secret`);
    controller.pageview("https://example.test/page-39#private");
    expect(scripts).toHaveLength(1);
    expect(track).not.toHaveBeenCalled();
    scripts[0].onload?.call(scripts[0], new Event("load"));
    expect(track).toHaveBeenCalledTimes(32);
    expect(track.mock.calls[0][0]).toMatchObject({
      url: "/page-8",
      referrer: "https://example.test/page-7",
    });
    expect(JSON.stringify(track.mock.calls)).not.toMatch(/token|secret|private|email/);
    controller.pageview("https://example.test/page-0");
    expect(track).toHaveBeenCalledTimes(33);
  });
  it("discards a failed load without retry loops or breaking navigation", () => {
    const { scripts, track } = browser();
    const controller = startBrowserAnalytics(config);
    controller.pageview("https://example.test/first");
    scripts[0].onerror?.call(scripts[0], new Event("error"));
    controller.pageview("https://example.test/next");
    expect(startBrowserAnalytics(config)).toBe(controller);
    expect(scripts).toHaveLength(1);
    expect(track).not.toHaveBeenCalled();
  });
});
