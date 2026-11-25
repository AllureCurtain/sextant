import { publicContactLinks, siteConfig } from "@sextant/site-config";

export function SocialLinks() {
  const links = publicContactLinks(siteConfig);
  if (!links.length) return null;
  return (
    <nav aria-label="Social links" className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {links.map((link) => (
        <a
          key={link.url}
          href={link.url}
          rel="me"
          className="text-sm text-ink-3 transition-colors hover:text-ink-1"
        >
          {link.label}
        </a>
      ))}
    </nav>
  );
}
