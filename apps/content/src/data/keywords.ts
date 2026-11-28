import { siteConfig } from "@sextant/site-config";
/**
 * The keyword table — single source of truth for the content site.
 *
 * Each row is one search intent. The build turns every row into a set of
 * pages: an overview, a Q&A index, and one page per question. Adding a row or
 * a question adds pages; no hand-written sample pages exist.
 *
 * Keep entries deterministic: no timestamps or random values — the same table
 * must always produce the same site.
 */

export interface FaqEntry {
  /** Stable URL segment, independent of question wording. */
  slug: string;
  /** Opt in only when the answer merits a separate page. Legacy URLs are preserved. */
  standalone?: boolean;
  question: string;
  answer: string;
}

export interface KeywordRow {
  /** URL-safe slug used in the page path, e.g. `/keywords/<slug>`. */
  slug: string;
  /** The search term / topic, human-readable. */
  keyword: string;
  /** One-line description used in listings and meta descriptions. */
  description: string;
  /** Q&A pairs. Each becomes its own page plus an entry on the Q&A index. */
  faq: FaqEntry[];
  /** Short body copy for the overview page (plain text). */
  overview: string;
}

export const SITE_NAME = siteConfig.brand.name;

function faq(slug: string, question: string, answer: string, standalone = false): FaqEntry {
  return { slug, question, answer, standalone };
}

/**
 * Ten sample keywords, each with eight Q&A entries — yielding one overview
 * page, one Q&A index, and eight question pages per keyword (100 keyword pages
 * plus the site index pages). Replace with a real table when starting a site.
 */
export const KEYWORDS: KeywordRow[] = [
  {
    slug: "cloudflare-workers",
    keyword: "Cloudflare Workers",
    description: "What Cloudflare Workers is and when to use it for edge compute.",
    overview:
      "Cloudflare Workers is a serverless platform that runs JavaScript, TypeScript, and WebAssembly on Cloudflare's global edge network. Code executes in data centres close to the user, which keeps latency low and removes the need to manage origin servers. It is well suited to APIs, redirects, auth checks, and lightweight rendering.",
    faq: [
      faq(
        "what-is-cloudflare-workers",
        "What is Cloudflare Workers?",
        "Cloudflare Workers is a serverless compute platform that runs code on Cloudflare's edge network, close to end users, with no servers to manage.",
        true,
      ),
      faq(
        "when-should-i-use-cloudflare-workers",
        "When should I use Cloudflare Workers?",
        "Use it for low-latency APIs, edge middleware, redirects, auth, and anywhere you want code to run near your users instead of in one region.",
        true,
      ),
      faq(
        "does-cloudflare-workers-have-a-free-tier",
        "Does Cloudflare Workers have a free tier?",
        "Yes — the free tier includes a generous daily request allowance, enough for small sites and templates like this one.",
        true,
      ),
      faq(
        "how-do-i-deploy-a-cloudflare-worker",
        "How do I deploy a Cloudflare Worker?",
        "Deploy with Wrangler: run `wrangler deploy` in a project with a wrangler config, or let CI do it on push to main.",
        true,
      ),
      faq(
        "what-languages-run-on-workers",
        "What languages run on Workers?",
        "JavaScript and TypeScript natively, plus Rust, C, and others compiled to WebAssembly.",
        true,
      ),
      faq(
        "how-fast-are-workers-cold-starts",
        "How fast are Workers cold starts?",
        "Workers run in V8 isolates, not containers, so cold starts are effectively zero — measured in milliseconds.",
        true,
      ),
      faq(
        "can-workers-talk-to-a-database",
        "Can Workers talk to a database?",
        "Yes — Workers connect to D1 (SQLite), KV, Durable Objects, R2, and external databases over HTTP or TCP.",
        true,
      ),
      faq(
        "is-cloudflare-workers-good-for-a-saas-backend",
        "Is Cloudflare Workers good for a SaaS backend?",
        "Yes — it scales automatically and pairs well with D1, R2, and Queues for a full SaaS backend.",
        true,
      ),
    ],
  },
  {
    slug: "astro-framework",
    keyword: "Astro framework",
    description: "Why Astro is a good fit for content-driven and GEO sites.",
    overview:
      "Astro is a web framework built for content-driven sites. It ships zero JavaScript by default, renders pages to static HTML at build time, and lets you pull content from collections, Markdown, or data files. That makes it a natural fit for generating hundreds of SEO- and GEO-friendly pages from a keyword table.",
    faq: [
      faq(
        "what-is-astro",
        "What is Astro?",
        "Astro is a web framework for content-driven sites that renders pages to static HTML and ships no JavaScript unless you add it.",
        true,
      ),
      faq(
        "why-use-astro-for-a-content-site",
        "Why use Astro for a content site?",
        "Astro builds fast, static pages from data or collections, which is exactly what a keyword-table-driven GEO site needs.",
        true,
      ),
      faq(
        "does-astro-work-on-cloudflare",
        "Does Astro work on Cloudflare?",
        "Yes — the @astrojs/cloudflare adapter deploys Astro sites to Cloudflare Workers.",
        true,
      ),
      faq(
        "what-are-astro-content-collections",
        "What are Astro content collections?",
        "Content collections are a typed way to organise Markdown, MDX, or data in Astro, with schema validation via Zod.",
        true,
      ),
      faq(
        "does-astro-ship-javascript-to-the-browser",
        "Does Astro ship JavaScript to the browser?",
        "Not by default — Astro renders HTML at build time and only hydrates interactive islands you opt into.",
        true,
      ),
      faq(
        "can-astro-generate-many-pages-from-data",
        "Can Astro generate many pages from data?",
        "Yes — `getStaticPaths` lets you generate one page per data row, ideal for a keyword table.",
        true,
      ),
      faq(
        "is-astro-good-for-seo",
        "Is Astro good for SEO?",
        "Yes — static HTML, full meta control, and easy JSON-LD make Astro strong for SEO and GEO.",
        true,
      ),
      faq(
        "how-does-astro-compare-to-nextjs",
        "How does Astro compare to Next.js?",
        "Astro is lighter for content sites and ships less JavaScript; Next.js is a larger React meta-framework.",
        true,
      ),
    ],
  },
  {
    slug: "tanstack-start",
    keyword: "TanStack Start",
    description: "What TanStack Start is and why it suits a small SaaS app.",
    overview:
      "TanStack Start is a full-stack React framework built on TanStack Router and Vite. It gives a small SaaS app type-safe routing, server functions, and SSR out of the box, and it deploys cleanly to Cloudflare Workers. For a template like Sextant it is a lean alternative to heavier meta-frameworks.",
    faq: [
      faq(
        "what-is-tanstack-start",
        "What is TanStack Start?",
        "TanStack Start is a full-stack React framework with type-safe file-based routing, SSR, and server functions, built on TanStack Router and Vite.",
        true,
      ),
      faq(
        "can-tanstack-start-run-on-cloudflare-workers",
        "Can TanStack Start run on Cloudflare Workers?",
        "Yes — it uses the Cloudflare Vite plugin and deploys to Workers as the official recipe.",
        true,
      ),
      faq(
        "is-tanstack-start-good-for-a-saas-app",
        "Is TanStack Start good for a SaaS app?",
        "Yes — it covers routing, server logic, and React 19 without a large framework footprint.",
        true,
      ),
      faq(
        "what-are-server-functions",
        "What are server functions?",
        "Server functions are isomorphic functions that run on the server but are callable from the client, typed end to end.",
        true,
      ),
      faq(
        "how-does-routing-work-in-tanstack-start",
        "How does routing work in TanStack Start?",
        "It uses TanStack Router's file-based routing: files under src/routes become routes with type-safe params and search.",
        true,
      ),
      faq(
        "does-tanstack-start-support-ssr",
        "Does TanStack Start support SSR?",
        "Yes — SSR and streaming are built in and can be toggled per route.",
        true,
      ),
      faq(
        "is-tanstack-start-production-ready",
        "Is TanStack Start production-ready?",
        "It is stable and used in production; the API has converged around the 1.x releases.",
        true,
      ),
      faq(
        "how-do-i-deploy-tanstack-start",
        "How do I deploy TanStack Start?",
        "Use the Cloudflare Vite plugin and `wrangler deploy`, or another supported adapter.",
        true,
      ),
    ],
  },
  {
    slug: "d1-database",
    keyword: "Cloudflare D1",
    description: "What Cloudflare D1 is and how it pairs with Drizzle ORM.",
    overview:
      "Sextant's SaaS app uses Drizzle ORM with either Cloudflare D1 or PostgreSQL. D1 is the default SQLite-compatible database, with its own schema and migrations. The content app publishes public pages without accessing the SaaS business database.",
    faq: [
      faq(
        "what-is-cloudflare-d1",
        "What is Cloudflare D1?",
        "Cloudflare D1 is a serverless SQLite database that runs on Cloudflare's edge network.",
        true,
      ),
      faq(
        "how-do-i-query-d1",
        "How do I query D1?",
        "Use the D1 binding in a Worker directly, or Drizzle ORM for typed queries and migrations.",
        true,
      ),
      faq(
        "does-d1-support-migrations",
        "Does D1 support migrations?",
        "Yes — Drizzle Kit generates SQL migrations and `wrangler d1 migrations apply` runs them.",
        true,
      ),
      faq(
        "is-d1-sqlite",
        "Is D1 SQLite?",
        "Yes — D1 is built on SQLite and speaks the SQLite dialect of SQL.",
        true,
      ),
      faq(
        "how-do-i-set-up-drizzle-with-d1",
        "How do I set up Drizzle with D1?",
        "Point drizzle-orm/d1 at the DB binding in a Worker and configure drizzle-kit with the sqlite dialect.",
        true,
      ),
      faq(
        "does-d1-have-a-free-tier",
        "Does D1 have a free tier?",
        "Yes — D1 includes a free daily read and write allowance.",
        true,
      ),
      faq(
        "when-should-i-not-use-d1",
        "When should I not use D1?",
        "Avoid it for very large datasets, heavy joins, or when you need a full Postgres feature set.",
        true,
      ),
      faq(
        "can-two-apps-share-a-d1-database",
        "Can two apps share a D1 database?",
        "Workers can bind to the same D1 database, but Sextant's content app does not access the SaaS business database. The SaaS app selects D1 or PostgreSQL. The apps deploy independently; removing a workspace directory still requires updating root scripts and configuration.",
        true,
      ),
    ],
  },
  {
    slug: "better-auth",
    keyword: "Better Auth",
    description:
      "SaaS authentication with configurable login methods and D1 or PostgreSQL sessions.",
    overview:
      "Better Auth runs inside Sextant's SaaS Worker. Email/password and optional Google or GitHub login follow server configuration. Accounts and sessions use the selected D1 or PostgreSQL database through the Drizzle adapter; the content site does not manage authentication.",
    faq: [
      faq(
        "what-is-better-auth",
        "What is Better Auth?",
        "Better Auth is a TypeScript authentication library with built-in email/password, OAuth, and session management.",
        true,
      ),
      faq(
        "does-better-auth-work-on-cloudflare-workers",
        "Does Better Auth work on Cloudflare Workers?",
        "Sextant runs Better Auth in its SaaS Worker. Its Drizzle adapter stores accounts and sessions in the selected D1 or PostgreSQL database; hosted PostgreSQL connects through Hyperdrive.",
        true,
      ),
      faq(
        "does-better-auth-support-google-login",
        "Does Better Auth support Google login?",
        "Yes. Sextant enables Google login only when the method is selected and its server credentials are configured. Register the deployment's callback URL and verify the real consent flow for that deployment.",
        true,
      ),
      faq(
        "where-are-sessions-stored",
        "Where are sessions stored?",
        "Sessions are stored in the selected SaaS database: D1 with the SQLite Drizzle adapter, or PostgreSQL with the PostgreSQL adapter. Changing DATABASE_PROVIDER selects another datastore; it does not copy accounts or sessions.",
        true,
      ),
      faq(
        "does-better-auth-do-password-reset",
        "Does Better Auth do password reset?",
        "Yes. Sextant enqueues reset emails in its private durable outbox and delivers them through the configured email provider, such as Resend or Cloudflare Email. Confirm delivery and reset-token behavior on your own deployment.",
        true,
      ),
      faq(
        "is-better-auth-free",
        "Is Better Auth free?",
        "Yes — it is open source (MIT) and free to self-host.",
        true,
      ),
      faq(
        "how-do-i-add-an-admin-role",
        "How do I add an admin role?",
        "Sextant already enables Better Auth's role fields. Bootstrap the first administrator through the documented database setup, then use the guarded application admin workflow. Generic Better Auth admin endpoints are blocked; changing browser UI does not grant permission.",
        true,
      ),
      faq(
        "can-better-auth-run-on-the-edge",
        "Can Better Auth run on the edge?",
        "Yes — it is designed to run in serverless and edge runtimes, including Workers.",
        true,
      ),
    ],
  },
  {
    slug: "stripe-billing",
    keyword: "Stripe billing",
    description: "How the SaaS app bills in test mode with Stripe Checkout and webhooks.",
    overview:
      "Stripe handles payments for the SaaS app. Sextant wires Stripe Checkout for the sample plan, a webhook that verifies signatures and updates entitlements, and a billing portal link — all in test mode by default so the template works without real money.",
    faq: [
      faq(
        "how-does-the-saas-app-take-payments",
        "How does the SaaS app take payments?",
        "It uses Stripe Checkout for the sample plan and a webhook to update the account.",
        true,
      ),
      faq(
        "is-stripe-in-test-mode",
        "Is Stripe in test mode?",
        "Test mode is the default. Production payments require explicit STRIPE_MODE=live, APP_ENV=production, an HTTPS public origin, matching live credentials and catalog, and the production webhook signing secret. Prepare a separate production database and complete the operator checks in docs/PAYMENT-MODES.md; changing keys alone is insufficient.",
        true,
      ),
      faq(
        "how-are-stripe-webhooks-handled",
        "How are Stripe webhooks handled?",
        "The handler verifies the signature and payment mode, deduplicates provider events, and reconciles authoritative payment resources before updating integer accounting. Test delivery, replay, cancellation and refund behavior for the configured endpoint.",
        true,
      ),
      faq(
        "what-is-stripe-checkout",
        "What is Stripe Checkout?",
        "Stripe Checkout is a hosted payment page — the app redirects to it rather than building card forms.",
        true,
      ),
      faq(
        "how-do-i-let-users-manage-billing",
        "How do I let users manage billing?",
        "The Stripe Billing Portal gives users a hosted page to update cards and cancel; the app links to it.",
        true,
      ),
      faq(
        "how-are-credits-charged",
        "How are credits charged?",
        "One credit is one integer unit; money uses integer minor units such as cents. The server checks entitlement and balance, reserves credits for queued generation, and settles or refunds the reservation according to the result.",
        true,
      ),
      faq(
        "do-i-need-real-money-to-test",
        "Do I need real money to test?",
        "No — Stripe test mode cards simulate the whole flow without charging anything.",
        true,
      ),
      faq(
        "what-events-does-the-webhook-handle",
        "What events does the webhook handle?",
        "Checkout completion, subscription create/update/delete, and renewal invoices.",
        true,
      ),
    ],
  },
  {
    slug: "r2-storage",
    keyword: "Cloudflare R2",
    description: "Object storage on Cloudflare for files and uploads.",
    overview:
      "Cloudflare R2 is object storage on Cloudflare's network, S3-compatible and without egress fees. Sextant reserves it for file storage needs in the SaaS app — uploads, exports, or any binary data that does not belong in D1.",
    faq: [
      faq(
        "what-is-cloudflare-r2",
        "What is Cloudflare R2?",
        "R2 is S3-compatible object storage on Cloudflare with no egress fees, used for files and uploads.",
        true,
      ),
      faq(
        "how-is-r2-different-from-d1",
        "How is R2 different from D1?",
        "D1 is a relational SQL database; R2 stores files and objects, not rows.",
        true,
      ),
      faq(
        "does-r2-have-a-free-tier",
        "Does R2 have a free tier?",
        "Yes — R2 includes a free monthly storage and request allowance.",
        true,
      ),
      faq(
        "is-r2-s3-compatible",
        "Is R2 S3-compatible?",
        "Yes — it implements the S3 API, so existing S3 tools and SDKs work with it.",
        true,
      ),
      faq(
        "when-should-i-use-r2",
        "When should I use R2?",
        "Use it for uploads, exports, backups, and any binary data that is too big or unstructured for D1.",
        true,
      ),
      faq(
        "how-do-workers-access-r2",
        "How do Workers access R2?",
        "Through an R2 bucket binding declared in wrangler config, exposed to the Worker at runtime.",
        true,
      ),
      faq(
        "does-r2-charge-for-egress",
        "Does R2 charge for egress?",
        "No — one of R2's main selling points is zero egress fees.",
        true,
      ),
      faq(
        "can-r2-serve-public-files",
        "Can R2 serve public files?",
        "Yes — buckets can be exposed publicly or served through a Worker for controlled access.",
        true,
      ),
    ],
  },
  {
    slug: "pagefind-search",
    keyword: "Pagefind",
    description: "Build-time search for the content site with Pagefind.",
    overview:
      "Pagefind adds search to a static site without a backend. It indexes the built HTML at build time and serves a small client-side search bundle. For the content site that means search works with zero servers and zero client JavaScript unless someone searches.",
    faq: [
      faq(
        "what-is-pagefind",
        "What is Pagefind?",
        "Pagefind is a build-time search library for static sites — it indexes built HTML and serves client-side search with no backend.",
        true,
      ),
      faq(
        "does-pagefind-need-a-server",
        "Does Pagefind need a server?",
        "No — it runs fully in the browser against a static index generated at build time.",
        true,
      ),
      faq(
        "is-pagefind-fast",
        "Is Pagefind fast?",
        "Yes — the index is chunked and only loads what a search needs.",
        true,
      ),
      faq(
        "how-do-i-add-pagefind-to-astro",
        "How do I add Pagefind to Astro?",
        "Build the site, run `pagefind --site dist`, then include the Pagefind UI bundle on a search page.",
        true,
      ),
      faq(
        "does-pagefind-cost-anything",
        "Does Pagefind cost anything?",
        "No — Pagefind is free and open source.",
        true,
      ),
      faq(
        "does-pagefind-work-without-javascript",
        "Does Pagefind work without JavaScript?",
        "The index is built at build time; the search UI is progressive enhancement, so the site works without it.",
        true,
      ),
      faq(
        "how-big-is-the-pagefind-index",
        "How big is the Pagefind index?",
        "It is chunked and compressed; only the fragments a query needs are downloaded.",
        true,
      ),
      faq(
        "can-pagefind-search-a-generated-site",
        "Can Pagefind search a generated site?",
        "Yes — that is exactly its purpose for a large generated site like the content app.",
        true,
      ),
    ],
  },
  {
    slug: "geo-optimization",
    keyword: "GEO optimization",
    description: "Generative engine optimization — being findable by AI answers.",
    overview:
      "GEO (generative engine optimization) is the practice of structuring content so AI assistants and answer engines can find and cite it. Sextant's content app produces many focused overview and Q&A pages from a keyword table, plus llms.txt and structured data, to give AI answers clean material to work with.",
    faq: [
      faq(
        "what-is-geo",
        "What is GEO?",
        "GEO is generative engine optimization — structuring content so AI answer engines can find, understand, and cite it.",
        true,
      ),
      faq(
        "how-is-geo-different-from-seo",
        "How is GEO different from SEO?",
        "SEO concerns discovery in search; GEO describes efforts to be useful in generated answers. Both depend on accessible, reliable content. Q&A markup and llms.txt do not guarantee inclusion.",
        true,
      ),
      faq(
        "how-does-sextant-help-with-geo",
        "How does Sextant help with GEO?",
        "It publishes static topic pages and sourced guides, consistent canonical URLs, a sitemap and optional machine-readable exports. Editorial quality and external discovery still need review.",
        true,
      ),
      faq(
        "why-qa-pages-for-geo",
        "Why Q&A pages for GEO?",
        "A question-and-answer format can make an answer easier to read. Use a separate page only when it provides independent value; keep short, overlapping answers on the topic page.",
        true,
      ),
      faq(
        "does-structured-data-help-geo",
        "Does structured data help GEO?",
        "Structured data describes visible content in a machine-readable form. Keep it accurate; it does not prove an engine will cite the page or show a rich result.",
        true,
      ),
      faq(
        "what-is-llmstxt-for",
        "What is llms.txt for?",
        "llms.txt gives AI consumers a curated, markdown entry point to a site's most useful pages.",
        true,
      ),
      faq(
        "how-many-pages-should-a-geo-site-have",
        "How many pages should a GEO site have?",
        "Publish only as many pages as distinct reader tasks justify. Expand useful answers and consolidate overlapping ones; page count alone does not establish search rankings or AI citations.",
        true,
      ),
      faq(
        "is-geo-only-about-content",
        "Is GEO only about content?",
        "Mostly, but speed, clean HTML, and machine-readable metadata all help engines ingest the site.",
        true,
      ),
    ],
  },
  {
    slug: "llms-txt",
    keyword: "llms.txt",
    description: "The llms.txt convention for making a site readable to LLMs.",
    overview:
      "llms.txt is an emerging convention: a markdown file at a site's root that lists the most useful pages for large language models, with an optional llms-full.txt containing the full text. Sextant generates both at build time so AI consumers can read the site in one request.",
    faq: [
      faq(
        "what-is-llmstxt",
        "What is llms.txt?",
        "llms.txt is a markdown file at a site root listing key pages for LLMs, paired with llms-full.txt for the full content.",
        true,
      ),
      faq(
        "why-add-llmstxt",
        "Why add llms.txt?",
        "It provides an additional text index for consumers that choose to use it. Keep the HTML site crawlable; the file is not a replacement for normal discovery or evidence of citations.",
        true,
      ),
      faq(
        "does-sextant-generate-llmstxt",
        "Does Sextant generate llms.txt?",
        "Yes — the content app builds llms.txt and llms-full.txt from the page list.",
        true,
      ),
      faq(
        "where-does-llmstxt-live",
        "Where does llms.txt live?",
        "At the site root — `https://example.com/llms.txt`.",
        true,
      ),
      faq(
        "what-goes-in-llmstxt",
        "What goes in llms.txt?",
        "A short site description plus a markdown list of the most useful pages with one-line summaries.",
        true,
      ),
      faq(
        "what-is-llms-fulltxt",
        "What is llms-full.txt?",
        "llms-full.txt inlines each page's full text so an LLM can read the whole site in one request.",
        true,
      ),
      faq(
        "is-llmstxt-a-standard",
        "Is llms.txt a standard?",
        "It is a proposed convention. Different consumers may ignore it or interpret it differently; its presence does not establish indexing or AI citation.",
        true,
      ),
      faq(
        "does-llmstxt-replace-sitemapxml",
        "Does llms.txt replace sitemap.xml?",
        "No — they serve different audiences; provide both (search engines vs LLMs).",
        true,
      ),
    ],
  },
];

/** The page kinds each keyword produces (besides the per-question pages). */
export type PageKind = "overview" | "questions";
export const PAGE_KINDS: PageKind[] = ["overview", "questions"];
