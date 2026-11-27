import { siteConfig } from "@sextant/site-config";

/** Authored content. Keep id and slug stable when changing the title or body. */
export const publications = [
  {
    id: "publish-useful-content",
    slug: "publish-useful-content",
    title: "Publish a useful product guide with Sextant",
    description:
      "A practical publishing checklist: answer a real question, cite evidence, choose a stable URL, and verify discovery before release.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-27",
    updated: "2026-11-27",
    sources: [
      {
        title: "Google: AI features and your website",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
      {
        title: "Astro: content collections",
        url: "https://docs.astro.build/en/guides/content-collections/",
      },
    ],
    related: ["two-app-content-ownership"],
    aliases: [],
    cta: { label: "Explore the product tools", target: "/tools" },
    body: `## Start with a task the reader can finish

A useful guide should leave the reader able to do something concrete. For a release-notes product, show how to turn a list of changes into a draft, verify claims against the original changes, and decide what to publish. Do not invent customer results or imply that a generated draft has already been reviewed.

## Create a draft with evidence

Add an entry to \`apps/content/src/data/publications.ts\`. Choose a permanent \`id\` for attribution and a readable \`slug\` for the URL. Set \`status\` to \`draft\`. Provide a named author, dates that reflect actual publication and editing, a short description, sources and the body. Drafts are validated but never emitted as public pages.

Write the answer in ordinary visible text. Include the inputs, steps, limitations and an example result the reader can inspect. Sources help readers verify claims; a source URL alone does not prove the claim. Review both the source and the wording before publication.

## Publish and inspect the result

Set \`status\` to \`published\` and run \`pnpm build:content\`. Open the guide and check its title, author, dates, source links and product entry. Check \`/sitemap.xml\`, \`/llms.txt\` and site search. Use \`PUBLIC_SITE_URL\` for the real content origin; placeholder and local builds are deliberately not indexable.

## Maintain the same answer over time

Keep the slug for ordinary edits and change \`updated\` only after a substantive edit. If a URL must change, retain the old slug in \`aliases\`; build output includes a redirect. Set \`status\` to \`withdrawn\` and rebuild to remove a guide and its aliases. Review related links as part of withdrawal; broken references fail validation.

## Measure discovery separately

Google's guidance for its AI search experiences uses the same technical and content foundations as ordinary Search. A valid sitemap, structured data or llms file does not establish that a page is indexed or cited. Record indexing observations with the platform, date and exact URL, and improve content based on real reader needs.`,
  },
  {
    id: "two-app-content-ownership",
    slug: "content-site-and-product-blog",
    title: "Choose where a product article belongs",
    description:
      "Keep acquisition guides on the content site and product announcements in the SaaS blog, with one primary URL per article.",
    type: "use-case",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-27",
    updated: "2026-11-27",
    sources: [
      {
        title: "Google: consolidate duplicate URLs",
        url: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
      },
    ],
    related: ["publish-useful-content"],
    aliases: ["choosing-a-content-home"],
    cta: { label: "Open the application", target: "/" },
    body: `## Assign one owner and one URL

Sextant has two independently deployed applications. New tutorials, comparisons and use cases belong in the Astro content site. Product announcements can remain in the SaaS Markdown blog. This is an ownership rule, not an automatic migration: existing blog URLs continue to work.

## Link to the product at the right step

A tutorial should explain the task before asking the reader to sign up. Its configured action can open the application, tools, pricing or signup. The generated link includes only a fixed content source, guide medium and the article's stable identifier. It never forwards the reader's incoming query string or a personal identifier.

## Avoid two copies of the same article

Choose the primary URL before publishing. Do not copy a full article into both applications and expect canonical markup alone to resolve ownership. If moving an existing article, explicitly plan the redirect at its original host and verify old links. A content-site alias cannot redirect a different SaaS hostname.

## Review the publishing boundary

Public guide pages contain no authentication or billing imports. A content deployment cannot modify a user's account. The product retains its own access checks, billing reconciliation and privacy rules. Verify both deployments separately when a guide points to a new product feature.`,
  },
];
