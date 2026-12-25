# Deployed search discovery and GEO observations

Build tests validate generated output. A deployed audit checks the CDN-facing
response. Search Console measures Google indexing and search traffic. A completed
AI answer can establish a sampled mention or citation. Keep these evidence types
separate; none guarantees the next.

## Run the deployed audit

```bash
pnpm audit:discovery https://product.example.com/ https://guides.example.com/ https://guides.example.com/guides/launch/ --output .sextant.local/discovery.json
```

Use public URLs that should be indexable. The command is manual and read-only,
requires no credentials, and does not modify DNS, Cloudflare security or search
accounts. It is not a network-dependent unit CI gate or a scheduled monitor.

- At most six explicit pages across two HTTPS origins, sequential requests.
- Each origin: actual robots.txt, up to three sitemap documents (including
  indexes), explicit pages and nine synthetic homepage crawler probes.
- At most 32 logical requests, each with a ten-second total timeout, three
  redirects and a 1 MiB response limit. Redirects stay on the same origin.
- Public DNS answers are validated and pinned to the TLS connection. Private,
  reserved, mapped/tunneled addresses, nonstandard ports, credentials, queries
  and fragments are rejected. No cookies or authorization headers are sent.
- Checks cover readable server HTML, common challenge/interstitial indicators,
  title/description/H1, canonical, robots meta/header, JSON-LD syntax and selected
  page membership in the sitemap. HTML/XML are parsed; scripts are not executed.
- Robots matching supports specific groups, repeated groups, longest path,
  Allow ties, wildcards and end anchors. Over-limit files become unknown policy.
  Sitemap samples over the document limit are explicitly incomplete.

The JSON report retains timestamps, status, final public URLs, findings, counts
and body hashes. It excludes fetched text, cookies, response headers, DNS/visitor
IP addresses and raw network error messages. Keep reports in the ignored private
directory; their deliberately supplied public paths are still present.

Exit codes: `0` for `passed` or `review`, `1` for failed technical checks, `2` for
invalid input or report-writing failure. Always inspect `status` and `findings`:
`review` can contain a blocked synthetic AI-search probe. Training access is
reported as policy evidence, not treated as a generic failure. A missing
robots.txt is a warning; unavailable/invalid robots cannot establish policy.

This is a bounded launch diagnostic, not a complete SEO crawler or security
audit. It does not run JavaScript, verify structured-data eligibility, evaluate
content truthfulness, prove CSS visibility, measure Core Web Vitals, or crawl
all sitemap URLs. A body-length heuristic is not an editorial quality score.
Bot probes cover the homepage only; include important articles in the explicit
page sample and use verified traffic for provider-specific access evidence.

## Interpret crawler policies

| Purpose                  | Relevant tokens                                | What to establish                                            |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------------------ |
| Google Search            | Googlebot                                      | Robots, readable response and real Search Console inspection |
| AI search                | OAI-SearchBot, Claude-SearchBot, PerplexityBot | Search policy, CDN access and observed source citations      |
| User-requested retrieval | ChatGPT-User, Claude-User, Perplexity-User     | User-fetch access; robots behavior differs by provider       |
| Training                 | GPTBot, ClaudeBot                              | Owner's training choice, independently of search             |
| Mixed Google product use | Google-Extended                                | Gemini training and some grounding; no separate HTTP UA      |

Every probe is labeled `synthetic-unverified`. A workstation can declare a bot
User-Agent, but cannot become that provider's verified crawler. A 403 could be a
classification or bot-verification effect. A 200 does not prove the provider
visited, indexed, cited or recommended the page.

Cloudflare can prepend managed robots and enforce behavior rules at its edge.
Inspect the actual response and the matching security event. Do not copy advice
to disable all bot protection across a zone that hosts unrelated services.
For a confirmed Perplexity restriction, scope any reviewed exception to the
owned hostnames, public read paths/methods, the relevant blocking feature and
the provider's current official IP ranges together with its matching UA. Keep
the previous configuration for rollback and verify real requests afterward.
Do not whitelist a UA alone. The audit never applies these changes itself.

Google-Extended is a robots product token, not a request User-Agent. Its current
control combines future Gemini training with some Gemini Apps/Vertex grounding.
Disallow does not affect Google Search inclusion, but it can limit that Gemini
use. Do not claim that every training restriction is free of GEO tradeoffs.

## Optional BeatGEO workbench

[BeatGEO](https://github.com/BeatAPI/BeatGEO) is an external local operator
workbench. It does not ship inside Sextant or run on the Workers applications.
The reviewed source preview is commit
`026f2c9dde781dc9ca4c8c98e6b27d38e9504bea` (MIT). Its prerequisites and provider
support can change; consult the pinned README and inspect upgrades separately.

At that revision, local setup uses pnpm 12.4.1, project-managed Node 24, bundled
PostgreSQL and BeatBrowser 1.4.1. `pnpm local:setup` creates private local config
and storage; `pnpm local:start` serves the loopback dashboard (normally port
3140). Stop the launcher before backing up the database and its original
encryption/configuration files together. Do not publish the local workbench.

1. Install it separately from the template's runtime dependencies.
2. Add the product brand and public origin; add the content origin as a related
   website/alias if supported by the selected matching configuration.
3. Add the reviewed question set below. At the reviewed revision, newly added
   questions are enabled by default and saving can schedule collection immediately.
   Disable the question switches before saving during setup; keep repeat sampling
   paused until the browser and intended cadence are ready.
4. Load the supplied unpacked Chrome extension using the owner's browser
   permission flow. The owner signs in to the selected AI platform.
5. Run one question, inspect the complete answer and source URLs, and then run
   the remaining set. A disconnected browser, login gate or timeout is a failed
   observation, not a zero-mention answer.
6. Compare retests using the same questions, language, provider and search mode.
   Keep failures and valid-answer denominators visible.

Manual question management and basic site checks do not need a paid research
key. BeatAPI-backed SEO research is a separate optional cost. Google OAuth
connections are optional; they are not prerequisites for direct Search Console
use. No paid API key, recurring schedule or provider login is supplied by Sextant.

Installing the workbench does not validate unattended execution or provider
parity. Validate each enabled route. Do not attribute manually collected answers
to BeatGEO's runner; preserve their collection method in the observation ledger.

## Fixed initial observation set

Use one new conversation per question. For this baseline, prepend
`Search the web and cite sources: ` and record whether web search actually occurs.
Do not include the brand in these discovery questions or inject desired answers.

| ID  | Question                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------- |
| q01 | What open-source SaaS starter templates can run on Cloudflare Workers?                               |
| q02 | How can I combine an Astro content site with a TanStack Start SaaS app?                              |
| q03 | Which Cloudflare SaaS starters support both D1 and PostgreSQL?                                       |
| q04 | How do I use Ghost as an optional headless CMS for a static Astro website?                           |
| q05 | How do I keep a product blog and an acquisition content site from duplicating articles?              |
| q06 | How can I add optional privacy-aware PostHog analytics to a SaaS starter?                            |
| q07 | What should I check before launching a Cloudflare-hosted content site for search discovery?          |
| q08 | How do I make a Cloudflare website accessible to AI search crawlers without allowing model training? |
| q09 | How do open-source SaaS templates handle signed Stripe webhooks and duplicate events?                |
| q10 | Which templates let me deploy the content site and SaaS application independently?                   |

Each observation records question ID, timestamp, platform, displayed model (or
unknown), signed-in state, language, requested/observed search mode, completion,
brand mention, recommendation, exact cited URLs, and a private evidence path.
Distinguish product-host citations from GitHub repository citations. Record
provider errors separately. A direct-URL retrieval test is diagnostic and must
not enter the unprompted brand-discovery denominator.

Use results to prioritize concrete missing answers and useful examples, then
measure again. Do not manufacture testimonials, mass-produce thin pages, infer
traffic from mentions, or infer causal improvement from one favorable response.

## Optional local SEO/GEO operator tools

The local operator stack (SEOnaut, OpenSEO, and GEOInflow) runs outside the repository under `.sextant.local/seo-tool-evaluation/` and is never bundled into the Cloudflare Workers apps. Start each tool only when running an interactive audit and stop it afterward while preserving volumes:

```bash
# SEOnaut (localhost:4310)
docker compose --env-file .sextant.local/seo-tool-evaluation/seonaut.env \
  -f .sextant.local/seo-tool-evaluation/seonaut.compose.json up -d

# OpenSEO (localhost:4311; bounded /mcp audit: maxPages 80, renderJavaScript false, runLighthouse false)
docker compose --env-file .sextant.local/seo-tool-evaluation/open-seo/deploy/standalone/.env \
  -p sextant-openseo -f .sextant.local/seo-tool-evaluation/open-seo/deploy/standalone/compose.yaml up -d

# GEOInflow (127.0.0.1:3002)
docker compose --env-file .sextant.local/seo-tool-evaluation/GEOInflow/.env \
  -p sextant-geoinflow -f .sextant.local/seo-tool-evaluation/GEOInflow/docker-compose.liekan.yml up -d
```

Replace `up -d` with `stop` when finished to stop only those named projects without removing volumes. Historical evaluation notes are archived in [archive/SEO-TOOL-OPERATIONS.md](archive/SEO-TOOL-OPERATIONS.md).

## Project evidence

See the [dated acceptance record](archive/DISCOVERY-ACCEPTANCE.md) for real deployment
checks, BeatGEO setup, manual answer samples and remaining provider steps.

## Official references

- [Cloudflare behavior policies](https://developers.cloudflare.com/bots/additional-configurations/block-ai-bots/)
- [Cloudflare managed robots](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/)
- [OpenAI bots](https://platform.openai.com/docs/bots)
- [Anthropic crawler roles](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)
- [Perplexity bots, official IPs and WAF guidance](https://docs.perplexity.ai/guides/bots)
- [Google AI search fundamentals](https://developers.google.com/search/docs/appearance/ai-features)
- [Google-Extended controls](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers#google-extended)
