# Public acquisition pages

`/waitlist` reuses `POST /api/waitlist` to record an email and the fixed
`waitlist-page` source. Submission is disabled until hydration and pending writes
cannot be submitted again. Errors retain the value for retry; repeated accepted
emails have the same success UI. This is local preference storage, not a
newsletter subscription, email send or delivery promise. The existing API keeps
its validation/rate limits and does not list addresses publicly.

`siteConfig.widgets.waitlist=false` replaces this page's form with a closed
message and hides the homepage form. As documented for other widgets, this is a
presentation flag, not an API permission setting. Review your privacy notice and
retention practices for actual product use.

`/roadmap` renders typed editorial entries from `src/data/roadmap.ts` in Planned,
In progress and Shipped groups. Replace the sample entries and the explicit
example labels before publishing a real product roadmap. No voting API, promised
release schedule or automation is implied. Empty groups show a clear empty state.

Both routes use the shared public header, configured footer links, route metadata
and public sitemap. Change menu labels/order in `packages/site-config/src/site.ts`.
Browser acceptance covers actual save/duplicate responses, controlled failure
recovery, page navigation and a 390px layout; it sends no external messages.
