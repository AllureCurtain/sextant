import { siteConfig } from "@sextant/site-config";
import { rssFeed } from "../lib/feed";
import { inventory } from "../lib/publication-source";
import { SITE, NO_INDEX } from "../lib/geo";
export function GET() {
  return new Response(
    rssFeed(
      SITE,
      siteConfig.content?.title ?? siteConfig.brand.name,
      siteConfig.seo.contentDescription,
      inventory.published,
      NO_INDEX,
    ),
    {
      headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
    },
  );
}
