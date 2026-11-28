# Content hub and reading experience

The content app is a reusable publication frontend. Local Markdown is the default;
Ghost is an optional source for the same validated inventory and components. It is
independent of the SaaS Markdown blog and does not require a CMS subscription.

## Design and configuration

The November 28 redesign uses a product guidebook structure: a featured article,
recent guides and secondary topic navigation. It draws on the content hierarchy
of Supabase's blog, Astroship's approachable template pages and Ghost Source's
reading structure. No reference code, themes or artwork were copied.

- Readers arrive from a search result or a shared link on desktop or mobile.
  The first screen offers a concrete article to read.
- The primary action is opening a guide. Product entry, topic browsing and RSS
  remain secondary actions.
- The home and guide index use a wide grid; reading pages use a narrow text column
  with a desktop outline and a collapsible mobile outline.
- The direction is a practical product guidebook with clear article hierarchy.
  It replaces the previous paper/serif presentation.
- System sans-serif fonts, near-white backgrounds, dark text and a violet accent
  coordinate with the product app without additional font dependencies. The
  illustrations and default sharing image are original project assets.
- Hover and focus feedback is brief; reduced-motion preferences are respected.
  Native mobile menus support Escape, filters preserve URL/history, and empty
  content, search loading failure and newsletter responses remain explicit.

Edit `packages/site-config/src/site.ts`:

| Field                                   | Purpose                                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `content.title` / `content.description` | Optional hub heading and introduction                                                     |
| `content.featuredId`                    | Stable published guide ID; falls back to the newest public guide if absent or unavailable |
| `navigation.content`                    | Shared content navigation; `$saas` resolves to the product origin                         |
| `navigation.contentFooter`              | Footer links, including `/rss.xml`                                                        |
| `seo.contentImage`                      | Local default Open Graph/Twitter image path, or `null`                                    |
| `widgets.newsletter`                    | Presentation switch, together with the newsletter capability                              |

Project creation customizes the hub title and description along with the brand.
As with other sample assets, replace article text and images before adopting the
site for a different product. The SaaS `blog` settings are separate.

The guide index filters only the published guides already on the page. Its query
parameter is a reader preference; the canonical remains `/guides/`. Without
JavaScript all guides remain readable and linked. Filters do not create empty
category routes or multiply sitemap URLs.

## Images and article navigation

Publications accept `image`, `imageAlt` and optional paired positive
`imageWidth`/`imageHeight` values. Local paths must start with one slash and cannot
contain traversal, encoded path segments, queries, fragments or backslashes.
Remote covers must use HTTPS without credentials. Images should have informative
alt text unless they are decorative; empty alt text is the backward-compatible
default. The initial article/featured image loads eagerly; list images load lazily.

The visible article cover is also its absolute Open Graph/Twitter and Article
JSON-LD image. Pages without a cover use the configured default social image.
The build validator verifies local assets and social-image consistency. It does
not fetch every remote image or guarantee the availability of a Ghost image host.

Headings in reviewed Markdown or sanitized Ghost HTML receive stable unique
anchors. The outline includes h2/h3 headings and preserves existing Ghost IDs and
links. Duplicate heading text gets a suffix. Changing a heading's text changes
its generated anchor; retain an explicit HTML ID if that fragment must be stable.
The HTML parser is a presentation transform, not a replacement for sanitization.

## RSS and discovery

`/rss.xml` is an RSS 2.0 summary feed with canonical guide URLs, published dates and
authors. It is linked from the document head and the default footer. It contains
only published guide metadata; bodies, drafts, withdrawn posts and topic fixtures
are not feed items. Noindex builds emit an empty channel, matching the sitemap
and llms discovery policy. Existing subscribers may retain cached items after a
withdrawal; a new feed cannot erase a reader's downloaded copy.

The feed, sitemap, llms exports and Pagefind continue to use the validated public
inventory. The output validator compares RSS guide links with that inventory.
Local and Ghost lifecycle tests cover successful publication and removal.
See [publishing](CONTENT-PUBLISHING.md), [Ghost](GHOST.md) and
[SEO/GEO measurement](SEO-GEO.md).

## Verification

The implementation includes unit coverage for heading identities, local/remote
image validation and feed escaping/visibility. Isolated local and Ghost builds
exercise publication, edits/renames, noindex/withdrawal and source failures.
Browser regression covers mobile menu keyboard behavior, article outline
navigation, filter refresh/back navigation and image metadata.

The November 28 local acceptance also checks built Pagefind search, desktop/mobile
screenshots and their overflow, contrast and image-loading diagnostics. Evidence
and the independent visual review are recorded in the project progress note;
process screenshots remain in the ignored local task directory.

Local acceptance passed 419 unit tests across 79 files, both app builds, content
and Ghost lifecycle suites, 107 canonical-page checks and seven consent/handoff
browser tests. Full browser regression passed 54 tests, with 23 optional-mode
cases explicitly skipped. It also exposed an existing checkout-test teardown
race; waiting for its in-flight route handlers fixed the failure without hiding
errors. Format, lint, type and import-boundary checks passed (two pre-existing
SaaS lint warnings remain).

Independent visual review scored the initial accepted direction 8/10 without
blocking findings. Its three follow-ups were applied: larger cover labels,
a 700px article column and a concrete newsletter heading. Final desktop/mobile
screenshots passed console, overflow and broken-image diagnostics. No new score
was assigned after those changes.

These are implementation checks. Search Console verification, observed indexing,
rankings and AI citations use the separate dated record in [SEO/GEO](SEO-GEO.md).
