import { expect, it } from "vitest";
import { contentPath } from "./paths";

it("normalizes content directories without losing query or fragment components", () => {
  expect(contentPath("/guides/a?source=link#answer")).toBe("/guides/a/?source=link#answer");
  expect(contentPath("/guides/a/#answer?literal")).toBe("/guides/a/#answer?literal");
  for (const path of [
    "/",
    "/guides/a/",
    "/sitemap.xml",
    "/llms.txt?download=1",
    "/image.png",
    "#answer",
    "https://app.example.org/signup",
    "//other.org/path",
  ])
    expect(contentPath(path)).toBe(path);
});
