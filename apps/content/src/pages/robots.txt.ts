import type { APIRoute } from "astro";
import { robotsTxt } from "@sextant/seo";
import { siteConfig } from "@sextant/site-config";
import { canonical, NO_INDEX } from "../lib/geo";

const body = robotsTxt({
  sitemapUrl: canonical("/sitemap.xml"),
  noIndex: NO_INDEX,
  allowAiRetrieval: siteConfig.seo.allowAiRetrieval,
});

export const GET: APIRoute = () =>
  new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
