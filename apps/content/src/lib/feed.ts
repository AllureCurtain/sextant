import { siteOrigin, type Publication } from "./publication";
import { newestGuides } from "./reading";
function xml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[char]!,
  );
}
export function rssFeed(
  origin: string,
  title: string,
  description: string,
  entries: Publication[],
  noIndex = false,
) {
  const site = siteOrigin(origin);
  const published = newestGuides(
    noIndex ? [] : entries.filter((entry) => entry.status === "published"),
  );
  const items = published
    .map((entry) => {
      const url = `${site}/guides/${entry.slug}/`;
      return `<item><title>${xml(entry.title)}</title><link>${xml(url)}</link><guid isPermaLink="true">${xml(url)}</guid><description>${xml(entry.description)}</description><pubDate>${new Date(entry.published).toUTCString()}</pubDate><dc:creator>${xml(entry.author.name)}</dc:creator></item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>${xml(title)}</title><link>${site}/</link><description>${xml(description)}</description><language>en</language><atom:link href="${site}/rss.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
}
