import { expect, test } from "vitest";
import { defineSiteConfig, publicContactLinks, siteConfig } from "./index";

test("a new public identity can omit contacts and widgets without changing service configuration", () => {
  const next = structuredClone(siteConfig);
  next.brand.name = "Northstar & Co";
  next.contact = { email: null, securityEmail: null, github: null, discord: null };
  next.navigation.public = [{ label: "Plans", to: "/pricing" }];
  next.widgets.chat = false;
  expect(defineSiteConfig(next).brand.name).toBe("Northstar & Co");
});

test("public destinations omit missing contacts and preserve configured account/social order", () => {
  const next = structuredClone(siteConfig);
  next.contact = { email: null, securityEmail: null, github: null, discord: null };
  next.social = [];
  next.navigation.account = [];
  expect(publicContactLinks(defineSiteConfig(next))).toEqual([]);
  next.social = [
    { label: "Videos", url: "https://youtube.com/@fixture" },
    { label: "Updates", url: "https://bsky.app/profile/fixture.example.test" },
  ];
  next.navigation.account = [{ key: "billing", label: "Your plan" }];
  expect(defineSiteConfig(next).navigation.account[0].label).toBe("Your plan");
  expect(publicContactLinks(next).map((link) => link.label)).toEqual(["Videos", "Updates"]);
});

test("account and social configuration cannot add actions or unsafe/duplicate destinations", () => {
  const next = structuredClone(siteConfig);
  for (const url of [
    "javascript:alert(1)",
    "http://example.test",
    "https://user:pass@example.test",
    "https://example.test/\\bad",
  ]) {
    next.social = [{ label: "Community", url }];
    expect(() => defineSiteConfig(next)).toThrow("HTTPS");
  }
  next.social = [
    { label: "One", url: "https://example.test/community" },
    { label: "Two", url: "https://example.test/community" },
  ];
  expect(() => defineSiteConfig(next)).toThrow("duplicate social");
  next.social = [];
  next.navigation.account = [
    { key: "profile", label: "Profile" },
    { key: "profile", label: "Again" },
  ];
  expect(() => defineSiteConfig(next)).toThrow("account section");
  // Runtime validation also rejects values from untyped configuration sources.
  Object.assign(next.navigation.account[0], { key: "logout" });
  expect(() => defineSiteConfig(next)).toThrow("account section");
});

test.each(["//outside.example", "javascript:alert(1)", "/\\outside.example", "/bad path"])(
  "rejects unsafe navigation or asset path %s",
  (path) => {
    const next = structuredClone(siteConfig);
    next.navigation.public = [{ label: "Bad link", to: path }];
    expect(() => defineSiteConfig(next)).toThrow("local path");
    next.navigation.public = [];
    next.seo.saasImage = path;
    expect(() => defineSiteConfig(next)).toThrow("local path");
  },
);

test("rejects email header injection, unsafe contact URLs and duplicate navigation", () => {
  const next = structuredClone(siteConfig);
  next.brand.name = "Northstar\r\nBcc: other@example.test";
  expect(() => defineSiteConfig(next)).toThrow("brand.name");
  next.brand.name = "Northstar";
  next.contact.email = "hello@example.test\nBcc: other@example.test";
  expect(() => defineSiteConfig(next)).toThrow("contact.email");
  next.contact.email = null;
  next.contact.github = "javascript:alert(1)";
  expect(() => defineSiteConfig(next)).toThrow("HTTPS");
  next.contact.github = null;
  next.navigation.public = [
    { label: "A", to: "/docs" },
    { label: "B", to: "/docs" },
  ];
  expect(() => defineSiteConfig(next)).toThrow("duplicate");
});
