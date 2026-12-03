# ReleaseKit template validation

Date: November 25, 2026. Tracking: #57.

The owner selected an English release-writing tool as a first-party use of Sextant.
The independent private `AllureCurtain/releasekit` repository starts from tracked
revision `b61ad4a`; no ignored template environment or test state was copied.
Its application, content site, database, object bucket, cache and job queues use
independent names and resources. Product branding and routes remain in that repo.

## What this exercised

The ordinary frozen-lockfile install and deployment setup provisioned the product.
The first browser journey used actual Sextant changes to create a project, persist
source notes, run hosted Workers AI, edit the drafts, save a version, refresh and
export Markdown. The generated text needed human review: the first prompt yielded
placeholder prose; subsequent schema-guided output omitted a qualification about
isolated restore testing. The product now rejects placeholders and retains explicit
human review. Model compliance is not proof of factual accuracy.

The hosted Stripe sandbox checkout credited exactly one 20-unit purchase. An
independent UX walkthrough completed creation, generation, editing, saving and
export without a hard blocker; it also exposed an unsupported "coming soon"
promise. The product adds a targeted timing-phrase guard and refund regression
coverage, while retaining human review for other factual errors.

D1 and PostgreSQL product acceptance covers owner isolation, immutable sources,
concurrent edits, idempotent generation, credit settlement/refund and deletion.
Controlled browser tests cover save/refresh/export and sandbox checkout. Product
email and Google checks use controlled providers; these do not replace owner inbox
or real Google consent evidence. The product's own acceptance report records exact
runs and limitations.

## Generic fixes returned here

| Issue | Pull request | Finding                                                            |
| ----- | ------------ | ------------------------------------------------------------------ |
| #71   | #72          | App navigation disappeared below the desktop breakpoint.           |
| #73   | #74          | Pricing interpreted an unresolved session as a logged-out visitor. |

Both template fixes passed CI and merged; they have also been applied to the
product. Product-specific changes include
structured release generation, content validation, versioned editing and guarding
unsaved draft edits. Those are not new template requirements.

## Infrastructure constraints and owner decision

The Cloudflare account had five active Cron triggers, so the first product deploy
uploaded code but could not attach its schedule. The owner explicitly approved
pausing the `*/5 * * * *` trigger on `sextant-staging-postgres-saas` to free one slot
for `releasekit-saas`. The product then deployed with its queues and five-minute
schedule. PostgreSQL staging still serves requests and queues, but its scheduled
job/file recovery is paused. Do not assume an old staging config describes this
live exception: redeploying it may try to restore the paused schedule. Coordinate
slot allocation before that redeploy or restoring its schedule.

A real product scheduled event succeeded at 12:10:21 UTC on November 25, 2026,
with no exceptions. This verifies its maintenance trigger only.

GitHub did not start the private product CI jobs, reporting an account billing or
spending-limit problem. Local evidence cannot be described as a green remote CI
run. No paid upgrade, billing change or branch-check bypass was performed.

## Outstanding gates at the time of this run

#57 stays active while the product PR awaits working CI and final acceptance.
#56 still needs observed independent scheduled monitoring; a product Cron trigger
is a different mechanism. #23 was deferred for owner Google consent at this point;
dedicated D1 staging subsequently passed on 2026-11-26, as recorded in
[Google acceptance](GOOGLE-ACCEPTANCE.md). Invited
users, product email delivery, operator/support/retention details, a reviewed name
and domain, measured usage and explicit live billing remain product launch gates.
No customer demand or revenue is established by this first-party exercise.
