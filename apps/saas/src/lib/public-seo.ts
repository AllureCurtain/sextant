import {
  absoluteMarkdownLinks,
  productJsonLd,
  softwareSourceCodeJsonLd,
  robotsTxt,
} from "@sextant/seo";
import { siteConfig, capabilities, pageCapability } from "@sextant/site-config";
import { isTemplateSite } from "./site-mode";

export const publicPages = [
  ["/", `${siteConfig.brand.name} — ${siteConfig.brand.tagline}`, siteConfig.seo.saasDescription],
  [
    "/pricing",
    isTemplateSite ? "Demo pricing and credits" : "Pricing",
    isTemplateSite
      ? `Explore sample plans and credits in ${siteConfig.brand.name}'s hosted demo. The MIT-licensed template is free; hosting and optional providers have separate costs.`
      : "Compare available plans, included limits and billing options.",
  ],
  ["/blog", "Blog", "English announcements and engineering notes from the template."],
  ["/waitlist", "Waitlist", "Register interest with the site owner without creating an account."],
  ["/roadmap", "Roadmap", "Explore a labeled example of a public product roadmap."],
  ["/about", "About", "Learn about the template and its independent applications."],
  ["/contact", "Contact", "Find the published support and community contact details."],
  ["/showcase", "Showcase", "Explore labeled template examples and product ideas."],
  ["/changelog", "Changelog", "Browse editable example release notes for a product changelog."],
  ["/commits", "Commits", "Explore the template's recorded development history."],
  ["/tools", "Free tools", "Try browser-based tools for your next product."],
  ["/tools/logo-icon", "Logo icon tool", "Create a simple icon for your product."],
  ["/tools/og-image", "Social image tool", "Prepare an image for sharing your product."],
  [
    "/tools/video-intro",
    "Video intro tool",
    "Compose and export animated 1280×720 product title cards in your browser as WebM video or PNG.",
  ],
  ["/docs", "Documentation", "Set up and customize the template."],
  [
    "/docs/authentication",
    "Authentication documentation",
    "Configure authentication and account recovery.",
  ],
  ["/docs/billing", "Billing documentation", "Configure Stripe checkout and integer credits."],
  ["/docs/database", "Database documentation", "Configure D1 or PostgreSQL storage."],
  [
    "/docs/deployment",
    "Deployment documentation",
    "Deploy the independent applications on Cloudflare Workers.",
  ],
  [
    "/docs/storage",
    "Storage documentation",
    "Configure private file storage and related services.",
  ],
  [
    "/docs/api",
    "API Reference",
    "Interactive OpenAPI 3.1.0 reference for programmatic User APIs and agent discovery.",
  ],
  ["/privacy", "Privacy", "Review the template privacy notice and replace it for your product."],
  ["/terms", "Terms", "Review the template terms and replace them for your product."],
  ["/cookies", "Cookies", "Review how the template uses cookies and optional services."],
] as const;
export type SeoContext = { origin: string | null; noIndex: boolean };
export function configuredOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/" ||
      /[\s\\]/.test(value)
    )
      return null;
    if (
      url.protocol !== "https:" &&
      !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
export type SeoArticle = {
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  image?: string;
  imageAlt?: string;
};
export function pageHead(
  pathname: string,
  context: SeoContext,
  article?: SeoArticle,
  blogEnabled = true,
  blogPage = 1,
) {
  const path = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const pageNumber =
    path === "/blog" && Number.isSafeInteger(blogPage) && blogPage > 1 ? blogPage : 1;
  const page = publicPages.find((item) => item[0] === path);
  const module = pageCapability(path);
  const visible =
    (!module || capabilities[module]) &&
    Boolean((page && (path !== "/blog" || blogEnabled)) || (article && blogEnabled));
  const title =
    article && blogEnabled
      ? `${article.title} — ${siteConfig.brand.name}`
      : page && visible
        ? path === "/"
          ? page[1]
          : `${page[1]}${pageNumber > 1 ? ` — Page ${pageNumber}` : ""} — ${siteConfig.brand.name}`
        : siteConfig.brand.name;
  const description =
    article && blogEnabled
      ? article.excerpt
      : visible && page
        ? page[2]
        : siteConfig.seo.saasDescription;
  const canonical =
    context.origin && visible
      ? `${context.origin}${path}${pageNumber > 1 ? `?page=${pageNumber}` : ""}`
      : null;
  const image = article?.image ?? siteConfig.seo.saasImage;
  const imageUrl = image && context.origin ? new URL(image, context.origin).href : undefined;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      {
        name: "robots",
        content:
          context.noIndex || !context.origin || !visible ? "noindex, nofollow" : "index, follow",
      },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: article ? "article" : "website" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:card", content: imageUrl ? "summary_large_image" : "summary" },
      ...(canonical ? [{ property: "og:url", content: canonical }] : []),
      ...(imageUrl
        ? [
            { property: "og:image", content: imageUrl },
            { name: "twitter:image", content: imageUrl },
          ]
        : []),
      ...(article?.imageAlt ? [{ property: "og:image:alt", content: article.imageAlt }] : []),
      ...(article ? [{ property: "article:published_time", content: article.date }] : []),
    ],
    scripts:
      path === "/" && context.origin
        ? [
            {
              type: "application/ld+json",
              children: JSON.stringify(
                isTemplateSite
                  ? softwareSourceCodeJsonLd({
                      name: siteConfig.brand.name,
                      description: siteConfig.seo.saasDescription,
                      url: context.origin,
                      codeRepository: siteConfig.contact.github,
                      license: "https://opensource.org/license/mit/",
                      programmingLanguage: "TypeScript",
                      runtimePlatform: "Cloudflare Workers",
                    })
                  : productJsonLd({
                      name: siteConfig.brand.name,
                      description: siteConfig.seo.saasDescription,
                      url: context.origin,
                    }),
              ).replace(/</g, "\\u003c"),
            },
          ]
        : [],
    links: canonical ? [{ rel: "canonical", href: canonical }] : [],
  };
}
export function publicSitemapPages(posts: SeoArticle[], blogEnabled: boolean) {
  return [
    ...publicPages
      .filter(([path]) => {
        const module = pageCapability(path);
        return (!module || capabilities[module]) && (blogEnabled || path !== "/blog");
      })
      .map(([path, title, description]) => ({ path, title, description })),
    ...(blogEnabled
      ? posts.map((post) => ({
          path: `/blog/${post.slug}`,
          title: post.title,
          description: post.excerpt,
        }))
      : []),
  ];
}
/**
 * `llms.txt`/`llms-full.txt` pages in the `@sextant/seo` SeoPage shape: the same
 * capability-gated public routes as the sitemap, with absolute URLs (the
 * llms.txt convention) and blog bodies inlined for the full variant. Pages
 * without authored bodies keep title and description only.
 */
export function publicLlmsPages(
  posts: Array<SeoArticle & { content?: string }>,
  blogEnabled: boolean,
  origin: string,
) {
  return publicSitemapPages(posts, blogEnabled).map((page) => {
    const post = blogEnabled ? posts.find((item) => `/blog/${item.slug}` === page.path) : undefined;
    return {
      path: `${origin}${page.path}`,
      title: page.title,
      description: page.description,
      ...(post?.content ? { body: absoluteMarkdownLinks(post.content.trim(), origin) } : {}),
    };
  });
}
export function robotsText(context: SeoContext) {
  return robotsTxt({
    sitemapUrl: `${context.origin}/sitemap.xml`,
    noIndex: context.noIndex || !context.origin,
    allowAiRetrieval: siteConfig.seo.allowAiRetrieval,
    disallowedPaths: [
      "/api/",
      "/dashboard",
      "/settings",
      "/admin",
      "/playground",
      "/login",
      "/signup",
      "/forgot-password",
      "/reset-password",
    ],
  });
}
