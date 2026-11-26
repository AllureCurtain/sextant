# Real Google authorization acceptance

## Session: 2026-11-26 (Asia/Shanghai)

The owner authorized resuming issue #23 and will complete Google login and
consent personally. No new Google account was created.

Preflight observed Google disabled on all hosted environments and no dedicated
client credentials. The owner signed into Google Cloud and personally enabled
its mandatory two-step verification. This is an account-wide security setting;
the agent did not change it.

## Configuration and account impact

A separate Google Cloud project named **Sextant Staging** and web OAuth client
**Sextant Staging Web** were created. Existing Gemini projects were not modified.
The project's Billing page explicitly reported **no linked billing account**.
No paid trial, compute instance or billing association was configured.

The app remains External / Testing with one owner-designated test user. The
client's only registered redirect is:

`https://sextant-staging-saas.alluresocina.workers.dev/api/auth/callback/google`

The template uses Better Auth's default Google identity scopes (`openid`, `email`,
`profile`); it does not request Gmail or Drive access. Client credentials were
saved directly to the ignored primary `.env` under `STAGING_GOOGLE_CLIENT_*` and
installed as D1 staging Worker secrets. Values and account identity are omitted.
Production, PostgreSQL staging and ReleaseKit Google configuration was not changed.

## Hosted preflight

D1 staging was updated to the source verified by Sextant PR #138:
`24568582f4f406a3507bedeaa334fac6f901c9cd`. Migrations `0006` through `0011` were
applied, and dedicated queue/rate-limit bindings configured. The initial updated
Worker version was `c8a3d334-642d-4c75-b091-6b13c3e6d381`; installing secrets creates
another provider version without changing the source revision.

`/api/health` returned 200 with the expected staging revision. `/api/config`
returned `googleOAuth: true`. D1 staging has no Cron, and PostgreSQL staging's
previously paused Cron remains paused. This preserves the account's schedule
allocation while enabling the user-operated login acceptance.

Filtered live capture was started before opening the login page. An observed
`get-session` preflight produced safe request records, confirming the filtered
capture was receiving events. The browser was handed to the owner at `/login`
with **Continue with Google** available. The owner was asked to complete consent
and leave the resulting dashboard open for session checks.

## Evidence checklist

| Check                                      | Observed result                    |
| ------------------------------------------ | ---------------------------------- |
| Owner authorization to run acceptance      | Granted on 2026-11-26              |
| Google Cloud login and required MFA        | Completed personally by owner      |
| Billing association                        | None, verified in Google Cloud     |
| Dedicated web client and exact callback    | Configured                         |
| External / Testing and owner test user     | Configured; one test user observed |
| Worker secrets installed                   | Completed; values omitted          |
| Deployed source revision and safe logging  | Verified                           |
| Public config enables Google               | True                               |
| Filtered live authentication capture       | Running and receiving safe records |
| Real consent and callback                  | Pending owner interaction          |
| Browser session and protected dashboard    | Pending                            |
| Initial credit grant                       | Pending                            |
| Logout rejects protected reads             | Pending                            |
| Re-login does not duplicate signup credits | Pending                            |

Use `pnpm -s auth:logs --config <staging-config>` as documented in
[the troubleshooting runbook](OAUTH-TROUBLESHOOTING.md). Store only sanitized
stage records locally. Do not save raw authorization URLs, codes, state, cookies,
tokens, credentials, email addresses or identity screenshots. Keep #23 open until
the hosted session and logout have actually been observed.
