/** Content HTML uses directory URLs; files and off-site destinations keep their shape. */
export function contentPath(href: string): string {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const boundary = href.search(/[?#]/);
  const path = boundary < 0 ? href : href.slice(0, boundary);
  const suffix = boundary < 0 ? "" : href.slice(boundary);
  if (path.endsWith("/") || /\.[^/]+$/.test(path)) return href;
  return `${path}/${suffix}`;
}
