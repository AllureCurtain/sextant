import { expect, test } from "vitest";
import { blogPage, parseBlogSource, parseBlogSources } from "./blog-content";
const source = (extra = "", date = "2026-11-25") =>
  `---\ntitle: "Fixture"\ndate: "${date}"\nexcerpt: "A short summary"\nauthor: "Author"\ntags: ["one", two]\n${extra}---\n# Body`;
test("existing metadata and optional cover/category remain validated", () => {
  expect(
    parseBlogSource(
      source('category: Engineering\nimage: /cover.png\nimageAlt: "A boat"\n'),
      "hello.md",
    ),
  ).toMatchObject({
    slug: "hello",
    locale: "en",
    tags: ["one", "two"],
    image: "/cover.png",
    category: "Engineering",
  });
  for (const raw of [
    "No metadata",
    source("title: Duplicate\n"),
    source("unknown: field\n"),
    source("", "2026-02-30"),
    source("slug: ../bad\n"),
    source("image: javascript:alert(1)\n"),
  ])
    expect(() => parseBlogSource(raw, "hello.md")).toThrow();
});
test("duplicate slugs fail and equal dates order by slug", () => {
  expect(parseBlogSources({ "b.md": source(), "a.md": source() }).map((p) => p.slug)).toEqual([
    "a",
    "b",
  ]);
  expect(() =>
    parseBlogSources({ "b.md": source("slug: same\n"), "a.md": source("slug: same\n") }),
  ).toThrow("Duplicate blog slug");
});
test("localized suffix files override matching slug for active locale while retaining English fallback", () => {
  const catalog = {
    "hello.md": source(),
    "hello.es.md": `---\ntitle: "Hola"\ndate: "2026-11-25"\nexcerpt: "Resumen"\nauthor: "Author"\ntags: ["uno"]\n---\n# Cuerpo`,
    "other.md": source("", "2026-11-24"),
  };
  const enPosts = parseBlogSources(catalog, "en");
  expect(enPosts.map((p) => [p.slug, p.title])).toEqual([
    ["hello", "Fixture"],
    ["other", "Fixture"],
  ]);
  const esPosts = parseBlogSources(catalog, "es");
  expect(esPosts.map((p) => [p.slug, p.title])).toEqual([
    ["hello", "Hola"],
    ["other", "Fixture"],
  ]);
});
test("blog pages clamp invalid requests and keep stable bounds", () => {
  const posts = [1, 2, 3, 4, 5];
  expect(blogPage(posts, 2, 2)).toEqual({ posts: [3, 4], currentPage: 2, totalPages: 3 });
  expect(blogPage(posts, 999, 2)).toEqual({ posts: [5], currentPage: 3, totalPages: 3 });
  expect(blogPage(posts, NaN, 2).currentPage).toBe(1);
  expect(blogPage([], 1, 2)).toEqual({ posts: [], currentPage: 1, totalPages: 1 });
  expect(() => blogPage(posts, 1, 0)).toThrow();
});
