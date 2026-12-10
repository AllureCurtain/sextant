import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BLOG_LOCALES, parseBlogSources } from "../src/lib/blog-content.ts";

const directory = new URL("../src/content/blog/", import.meta.url);
const files = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => name.endsWith(".md"))
    .map((name) => [name, readFileSync(fileURLToPath(new URL(name, directory)), "utf8")]),
);

const counts = BLOG_LOCALES.map((loc) => {
  const resolved = parseBlogSources(files, loc);
  const native = resolved.filter((post) => post.locale === loc).length;
  return `${loc}:${native}/${resolved.length}`;
});

console.log(
  `Validated ${Object.keys(files).length} blog Markdown files (${counts.join(", ")} native/resolved).`,
);
