import { siteConfig } from "@sextant/site-config";

/** Authored content. Keep id and slug stable when changing the title or body. */
export const publications = [
  {
    id: "publish-useful-content",
    image: "/images/guides/publishing.png",
    imageAlt: "A guide moves from writing to review and publication.",
    imageWidth: 1200,
    imageHeight: 630,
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
    image: "/images/guides/content-home.png",
    imageAlt:
      "Content guides and product updates have distinct homes, with one URL for each article.",
    imageWidth: 1200,
    imageHeight: 630,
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
  {
    id: "search-discovery-checklist",
    slug: "search-discovery-checklist",
    title: "Get your first useful pages ready for search",
    description:
      "A launch checklist for crawlable pages, Search Console and measuring discovery without confusing a successful build with search visibility.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    image: "/images/guides/search-discovery.png",
    imageAlt: "Search discovery moves through crawling, indexing and measurement.",
    imageWidth: 1200,
    imageHeight: 630,
    sources: [
      {
        title: "Google: SEO starter guide",
        url: "https://developers.google.com/search/docs/fundamentals/seo-starter-guide",
      },
      {
        title: "Google: AI features and your website",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
      {
        title: "Google: verify site ownership",
        url: "https://support.google.com/webmasters/answer/9008080",
      },
      {
        title: "OpenAI: crawler purposes and access controls",
        url: "https://developers.openai.com/api/docs/bots",
      },
      {
        title: "Perplexity: crawlers and WAF configuration",
        url: "https://docs.perplexity.ai/guides/bots",
      },
      {
        title: "Google: Google-Extended product controls",
        url: "https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers#google-extended",
      },
      {
        title: "Cloudflare: AI crawler and agent access policies",
        url: "https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/",
      },
    ],
    related: ["publish-useful-content", "two-app-content-ownership"],
    body: `## Start with a real question

Choose a task your intended customer already needs to complete. Write a guide that explains the inputs, steps, result and limitations. Keep important answers in visible text, with a clear author and sources readers can check. Replace template examples with material relevant to your product before treating them as an acquisition strategy.

## Check the public version

Open the deployed URL without signing in. Confirm a successful response and a readable page on a phone. Inspect the page source for its title, description and canonical URL. In Sextant, each application needs its own PUBLIC_SITE_URL; the content site's PUBLIC_SAAS_SITE_URL points to the product.

Local and placeholder builds are intentionally marked noindex. For a public launch, use your actual HTTPS origin and leave PUBLIC_NO_INDEX unset or false. Check /robots.txt and /sitemap.xml after deployment. The sitemap should contain final page URLs that open directly. A firewall or authentication screen can block a crawler even when the local build passes.

## Run a bounded deployment check

From your Sextant checkout, run \`pnpm audit:discovery https://product.example.com/ https://guides.example.com/ --output .sextant.local/discovery.json\`, replacing the example URLs with your deployed origins. Add an important article URL to the same command. It checks actual public HTML, canonical and indexing directives, robots, sitemap membership and common challenge pages. It also sends clearly labeled synthetic crawler requests to each homepage.

Read the findings, not just the exit code. A \`review\` result can mean that a synthetic AI-search request was blocked even though the ordinary page checks passed. A request from your laptop with a bot User-Agent does not prove how a verified provider crawler is treated. Use the corresponding security event and official provider identity information before changing firewall rules. The [operator guide](https://github.com/AllureCurtain/sextant/blob/main/docs/DISCOVERY-OPERATIONS.md) explains the request limits and interpretation.

## Separate search access from training choices

OpenAI publishes distinct controls for OAI-SearchBot, which supports search, and GPTBot, which supports model training. Perplexity describes PerplexityBot as a search crawler rather than a foundation-model training crawler. Check the deployed CDN policy as well as robots.txt, and avoid disabling protection for every hostname in a shared Cloudflare zone.

Google-Extended needs a separate decision: its current robots token controls future Gemini training and some Gemini grounding. Disallowing it does not affect Google Search inclusion, but it can limit that Gemini use. It has no separate HTTP User-Agent to probe. Review current provider documentation before treating every training restriction as independent of all AI answers.

## Verify ownership and submit the sitemap

Add the intended property in Google Search Console. Follow its ownership-verification instructions; a domain property normally uses a DNS record, while a URL-prefix property offers methods for that specific URL scope. Add the exact verification value provided by Google, then submit the sitemap for each independently hosted site.

Inspect a few important URLs. Distinguish a successful live test from a page already in Google's index. If the report explains an exclusion, fix that cause and inspect again. Sitemap submission is a discovery hint, not a guarantee that every page will be indexed or ranked.

## Measure before expanding

Record the launch date, property, exact URLs, indexing state, impressions, clicks and the reader action you care about. Review the queries that actually bring people to a page. Improve an answer when its promise and the reader's task do not match. Publishing more URLs is not a substitute for making the existing answers useful.

## Apply the same foundation to AI search

Google says its AI search features use the same technical and people-first content foundations as ordinary Search. It does not require a special AI text file or a new schema for inclusion. Sextant supplies llms exports as an optional machine-readable convenience; their existence is not evidence of a citation.

Search Console reports Google AI feature traffic within overall Web search performance. Separately record observed citations with a date, query, platform and destination URL. An occasional observed response is not a complete measure of visibility, and a lack of a captured citation does not prove that none occurred.`,
  },
  {
    id: "optional-ghost-publishing",
    slug: "optional-ghost-publishing",
    title: "Write in Ghost. Publish with your own frontend.",
    description:
      "Use Ghost as an optional writing workspace while Sextant handles the public guide pages, navigation and discovery files.",
    type: "use-case",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    image: "/images/guides/ghost-workflow.png",
    imageAlt: "Write in a CMS, build and validate the content, then publish to the public site.",
    imageWidth: 1200,
    imageHeight: 630,
    sources: [
      { title: "Ghost: Content API", url: "https://docs.ghost.org/content-api/" },
      {
        title: "Sextant: Ghost configuration and publishing",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/GHOST.md",
      },
    ],
    related: ["two-app-content-ownership", "publish-useful-content"],
    body: `## Decide where writing happens

Sextant works with local content out of the box. Choose Ghost when editors need a separate writing and publishing interface. The public site continues to use the same article layout, navigation and search; installing a CMS does not require changing the reader's experience.

Ghost is a separately operated service. Sextant imports its public posts, not its administration screens, memberships, billing or newsletter delivery. A support widget such as Chatwoot is another optional service with a different responsibility: conversations with visitors.

## Choose the content source

Set CONTENT_SOURCE to local, ghost or both in the content build environment. Ghost mode additionally needs GHOST_URL and GHOST_CONTENT_API_KEY from a custom Content API integration. Keep these build values out of browser-visible configuration, and never substitute an Admin API key.

The combined mode validates local and remote posts together. Duplicate URLs or identifiers fail the build. Start with a test post, inspect the imported title, dates, author, cover and sources, and confirm that the final canonical points to your public content site.

## Keep one public home for each article

Ghost's editor and your content frontend serve different audiences. Preview drafts in the authenticated Ghost Admin interface. Plan how the original Ghost frontend is exposed so the same full article is not unintentionally indexed on two hosts. Preserve access to the Content API and any required administration routes.

Review the default source link, which identifies where the imported post came from. Add references supporting the article's claims when appropriate. A CMS origin is provenance, not evidence for every statement in the article.

## Test publication and recovery

Build once after publishing a public test post, then repeat after an edit, slug change and withdrawal. Record the deployed URL and verify its presence or absence in search, the sitemap and RSS. A renamed post needs an explicit alias in ghost-overrides.ts to retain its old Sextant URL.

If Ghost is unavailable or returns an incomplete snapshot, publication fails before deployment. The running site stays on its last successful deployment. Keep the image host available: imported images remain on their original HTTPS host.

## Automate only after the manual flow works

The optional content-trigger Worker accepts signed Ghost events and starts a guarded GitHub rebuild. Configure it separately and verify the signed delivery, workflow result and deployed revision. A webhook accepted by the trigger is not yet a published article. The repository's Ghost guide contains the exact variables, permissions and recovery procedure.`,
  },
];
