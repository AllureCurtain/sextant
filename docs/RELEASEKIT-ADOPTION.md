# ReleaseKit first-party adoption

November 26, 2026. This record closes the engineering MVP in issue #57 after
product PRs merge; it does not certify a public commercial launch or demand.

## Independent product

ReleaseKit was created from green Sextant revision `b61ad4a` in its own repository:
https://github.com/AllureCurtain/releasekit. The owner authorized making it public
on November 26 so GitHub Actions could execute. Both complete D1 and PostgreSQL
pipelines passed at `5df568e` (run `45722723854`); MVP PR #2 merged.

The deployed product uses dedicated Workers, D1, R2, KV, queues, auth and webhook
secrets. Its Stripe objects are separate but use the owner's existing test
account. The preview keeps `NO_INDEX=true`, `EMAIL_PROVIDER=test` and test billing.
No real outbound mail or live payment activation occurred during this audit.

- Workspace: https://releasekit-saas.alluresocina.workers.dev
- Guides: https://releasekit-content.alluresocina.workers.dev
- Detailed receipts: product `docs/RELEASEKIT-ACCEPTANCE.md`
- Reviewed real Sextant release: product `docs/examples/sextant-onboarding-release.md`

The owner approved reallocating the five-minute scheduled recovery slot from
`sextant-staging-postgres-saas` to ReleaseKit. PostgreSQL staging's automatic
recovery remains paused; normal requests and queue delivery remain available.

## What was exercised

A real Sextant update was generated, reviewed, edited and exported. Returning
sign-in retained the saved version and exact exports. A separate fresh simulated
user with a fictional QuietPlan release exercised discovery, a writing guide,
signup, product context, source entry, Credits, real Workers AI, editing, export,
mobile layout, settings and keyboard use. This is first-party dogfooding, not
an independent customer study.

Product-specific defects found and corrected:

| Product issue / PR | Observed problem                                          | Result                                                                            |
| ------------------ | --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| #1 / #2            | Typing during an earlier save could be overwritten        | Revision-aware saves preserve newer edits                                         |
| #3 / #7            | Visiting Credits silently lost ungenerated source         | Free source save, dirty status and leave/replacement confirmation                 |
| #4 / #10           | Generate again returned the same pack without explanation | Explicit new one-credit kit, safe ambiguous-request replay, original-source retry |
| #5 / #8            | Authenticated pricing CTA sent users to signup            | Session-aware Continue writing action                                             |
| #6 / #9            | Draft tabs ignored arrow keys and lacked panel labels     | Roving focus, arrows/Home/End, linked labelled panels                             |

The source-saving hosted check retained all four lines and the edited title after
visiting pricing and returning, with no credit debit. The next real generation
created a distinct second release, retained the first and changed credits from
two to one. Fault-injection tests separately cover lost responses, delayed saves,
provider failure/refund and optimistic concurrency on both database backends.

Reusable navigation and checkout defects were fixed upstream in Sextant PR #72
and PR #74. Product-domain changes remain in ReleaseKit. This adoption milestone
is separate from the completed TanStarter template comparison.

## Remaining product gates

A real sender, email verification/recovery, final domain/brand, operator contact,
retention/support arrangements and external users' own releases remain launch
work. Sextant #23 subsequently passed real Google acceptance on dedicated D1
staging on 2026-11-26; see [Google evidence](GOOGLE-ACCEPTANCE.md). ReleaseKit
still needs its own client/callback acceptance if offering Google sign-in.
Recurring usage, AI cost, customer demand and live billing have not been validated. Generated text
still needs editorial review: the audit's social drafts included source IDs in
prose even though references also exist separately. One successful factual sample
cannot establish model accuracy. No invented customer or commercial claim is made.
