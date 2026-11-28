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
    related: ["publish-useful-content", "independent-astro-saas-deployment"],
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
  {
    id: "independent-astro-saas-deployment",
    slug: "deploy-astro-and-saas-independently",
    title: "Deploy your Astro content site and SaaS app independently",
    description:
      "Create a Sextant product, build its two applications, configure separate Cloudflare origins, and verify each release with optional services kept optional.",
    type: "tutorial",
    status: "published",
    author: { name: siteConfig.brand.name, type: "Organization" },
    published: "2026-11-28",
    updated: "2026-11-28",
    sources: [
      {
        title: "Sextant: create an independent project",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/PROJECT-CREATION.md",
      },
      {
        title: "Sextant: architecture and boundaries",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
      {
        title: "Sextant: configure origins and GitHub deployment",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/LAUNCH-CONFIGURATION.md",
      },
    ],
    related: [
      "two-app-content-ownership",
      "search-discovery-checklist",
      "optional-ghost-publishing",
    ],
    body: `## Two applications, two release destinations

Use Sextant when your public guides and signed-in product need different responsibilities. The Astro application owns article pages, site search and discovery files. The TanStack Start application owns accounts, billing and product workflows. Each has its own Cloudflare Worker and public hostname. Publishing a guide does not require an account database migration.

| Reader task | Application | Configuration |
| --- | --- | --- |
| Read a guide or search public answers | \`apps/content\` | \`wrangler.toml\` and content build variables |
| Sign in, manage an account or use a product tool | \`apps/saas\` | \`wrangler.jsonc\` and Worker secrets |
| Change shared branding or SEO helpers | \`packages/site-config\` or \`packages/seo\` | Rebuild every consuming application |

The apps share source packages and repository checks. Independent runtimes do not mean that deleting one app leaves every root command usable. Keep the workspace intact while deciding which applications to deploy.

## Create a product you own

Install Node 22.23.4 or newer, Git and the pinned pnpm 12.16.1. From an empty working directory, create a template checkout and a separate product:

\`\`\`bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create --target ../my-product --name my-product --brand "My Product" --yes
cd ../my-product
pnpm dev:saas
\`\`\`

Open \`http://localhost:3000\`. In a second terminal, enter the generated \`my-product\` directory and run \`pnpm dev:content\`; the content site opens at \`http://localhost:4321\`.

The creation command installs dependencies, creates a fresh local authentication secret and migrates local D1. No Cloudflare account is required for this local path. Local email uses a test provider. Creating a project does not activate paid services or prove real email delivery. The generated \`sextant.project.json\` records its template origin; keep it for reviewed updates and launch configuration.

## Verify the applications separately

Run these commands from the generated product after stopping development previews:

\`\`\`bash
pnpm build:content
pnpm build:saas
pnpm check:boundaries
\`\`\`

The content build validates the published inventory, links and discovery outputs before building Pagefind. Its default placeholder origin deliberately produces noindex pages and empty discovery lists. That is expected for a local preview, not a public launch configuration.

The SaaS build produces the application Worker. D1 is the default database path. PostgreSQL is an optional alternative with separate schemas, migrations and a hosted Hyperdrive binding. Selecting PostgreSQL does not move existing accounts or balances from D1; plan data migration separately. The content build does not need either database.

## Give each application its own origin

For example, use \`https://app.example.com\` for the product and \`https://guides.example.com\` for articles, replacing both with hostnames you control. The content build needs \`PUBLIC_SITE_URL\` set to its own origin and \`PUBLIC_SAAS_SITE_URL\` set to the product origin. The SaaS Worker's \`PUBLIC_SITE_URL\` is its own origin. These values control different applications; do not copy one value into every field.

Complete the repository's [deployment setup](https://github.com/AllureCurtain/sextant/blob/main/docs/development.md) with your Cloudflare account and dedicated resources. The guided setup configures Worker names and bindings. Give the generated product its own GitHub repository and origin. Then run a launch preview from the template checkout:

\`\`\`bash
pnpm project:launch --target ../my-product --repo YOUR_OWNER/my-product --saas-url https://app.example.com --content-url https://guides.example.com --account-id YOUR_ACCOUNT_ID --custom-domains
\`\`\`

This command requires the generated project manifest, matching GitHub origin and configured resource bindings. It previews configuration; it does not deploy a Worker or claim a hostname. Follow the [launch configuration steps](https://github.com/AllureCurtain/sextant/blob/main/docs/LAUNCH-CONFIGURATION.md) to review local writes, GitHub variables and secrets, and the separate deployment enable step. GitHub supplies the content origins to its build. For a manual build, explicitly set the two content variables in your shell as documented there.

Keep runtime credentials in the intended Worker's secrets. Browser values beginning with \`PUBLIC_\` or \`VITE_\` are public. An authentication or payment secret must never use either prefix.

## Release and inspect both destinations

After production builds with the intended origins, \`pnpm deploy:content\` deploys the content Worker and \`pnpm deploy:saas\` deploys the product Worker using their respective configurations. Review the configured account, bindings and Worker names before invoking them. The repository's main CI still checks both applications before its deployment job; separate manual commands do not bypass those release checks.

Confirm that both HTTPS homepages return the intended application. On the content host, inspect a guide, its canonical URL, \`/sitemap.xml\`, \`/rss.xml\`, \`/llms.txt\` and search. On the product host, inspect \`/api/health\` and then test the actual enabled sign-in, recovery and payment callback flows. A healthy homepage does not prove that provider callbacks use the new hostname.

Run a bounded public diagnostic from your checkout:

\`\`\`bash
pnpm audit:discovery https://app.example.com/ https://guides.example.com/ --output .sextant.local/discovery.json
\`\`\`

Replace the example origins before running it. A successful diagnostic checks access and metadata; search indexing and AI citations still require separate observations. Use the [search discovery checklist](/guides/search-discovery-checklist/) for those steps.

## Add services when their responsibility is needed

Local Markdown works without Ghost. Enable [Ghost publishing](/guides/optional-ghost-publishing/) when editors need a separate writing interface; the public frontend remains Astro. PostHog is optional consent-controlled browser analytics. Chatwoot is optional visitor support chat. Neither is a content database or a prerequisite for deploying the two apps.

Start with the services your product needs and verify each real provider independently. This guide describes the template's deployment path, not a promise of search rankings, AI recommendations or customer results.`,
  },
];
