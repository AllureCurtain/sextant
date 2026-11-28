# Blog pagination discovery acceptance — 2026-11-29

Issue #207 follows the manual Ahrefs audit in #203. Production probes confirmed
that `/blog` returned 307 to `/blog?page=1`, whose canonical pointed back to the
redirecting URL. Page 2 also pointed to the first page's canonical despite
containing a different article. The sitemap includes `/blog`.

The route now omits the default page from validated search parameters. `/blog`
serves page 1 directly, and previous-page navigation returns to that clean URL.
Root metadata uses the effective, clamped blog page: later pages receive their
own canonical, Open Graph URL and title. Only the validated page number enters
canonical metadata; tracking parameters are excluded. The disabled-blog policy,
invalid-input fallback and out-of-range clamping remain covered.

Local validation passed: formatting, lint (two existing warnings, no errors),
import boundaries, workspace typechecks, all 476 unit tests and dependency
licenses. `pnpm test:seo` rebuilt the SaaS Worker for each of three configurations
and passed 20 browser tests, with one expected disabled-blog pagination skip.
The tests check raw HTTP 200 without redirect following, server-rendered
canonical tags, client navigation, reload, tracking parameters, invalid and
excessive page values, article access, and disabled-blog exclusion/404 behavior.

These are controlled acceptance results. GitHub public repository access and new
Actions execution recovered on November 29. The branch includes the preceding
public-semantic fix for combined validation; PR #206 must merge first. Updated-head
remote CI and production release remain pending. Do not mark the deployed
Ahrefs finding resolved or claim improved indexing until the actual release and
provider outcomes are verified. No second Ahrefs crawl or IndexNow notification
was sent for this unpublished change.
