import { marked } from "marked";
import { siteConfig } from "@sextant/site-config";
import { parseBlogSources, blogPage, type BlogSource } from "./blog-content";

export type BlogPost = Omit<BlogSource, "content"> & { html: string };
const files = import.meta.glob("../content/blog/*.md", {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;
const posts: BlogPost[] = parseBlogSources(files).map(({ content, ...data }) => ({
  ...data,
  html: marked.parse(content, { async: false }),
}));
export function listPosts(): BlogPost[] {
  return posts;
}
export function getPost(slug: string): BlogPost | undefined {
  return posts.find((post) => post.slug === slug);
}
export function getBlogPage(page: number) {
  return blogPage(posts, page, siteConfig.blog?.pageSize ?? 6);
}
export function formatPostDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
