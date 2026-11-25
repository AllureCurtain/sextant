import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseBlogSources } from "../src/lib/blog-content.ts";
const directory = new URL("../src/content/blog/", import.meta.url);
const files = Object.fromEntries(
  readdirSync(directory)
    .filter((name) => name.endsWith(".md"))
    .map((name) => [name, readFileSync(fileURLToPath(new URL(name, directory)), "utf8")]),
);
console.log(`Validated ${parseBlogSources(files).length} English blog posts.`);
