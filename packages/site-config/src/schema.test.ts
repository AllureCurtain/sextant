import { expect, test } from "vitest";
import { defineSiteConfig, siteConfig } from "./index";

test("a new public identity can omit contacts and widgets without changing service configuration", () => {
  const next = structuredClone(siteConfig);
  next.brand.name = "Northstar & Co";
  next.contact = { email: null, securityEmail: null, github: null, discord: null };
  next.navigation.public = [{ label: "Plans", to: "/pricing" }];
  next.widgets.chat = false;
  expect(defineSiteConfig(next).brand.name).toBe("Northstar & Co");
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
