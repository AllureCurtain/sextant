# Real Google authorization acceptance

## Session: 2026-11-26 (Asia/Shanghai)

The owner authorized resuming issue #23 and will complete Google login and
consent personally. No new Google account is required.

Preflight observed `/api/config` reporting `googleOAuth: false` on production,
D1 staging, PostgreSQL staging and ReleaseKit. The primary ignored environment
has no configured Google client credentials. Configuration presence does not
prove provider acceptance.

The intended isolated target is
`https://sextant-staging-saas.alluresocina.workers.dev`. Its exact redirect URI is
`https://sextant-staging-saas.alluresocina.workers.dev/api/auth/callback/google`.
The existing D1 staging deployment requires updating to the current verified
source before acceptance. Its Cron is absent and must remain absent; PostgreSQL
staging's paused Cron must also remain paused.

Google Cloud and Cloudflare login pages were opened in the owner's browser.
The owner completed Google login. On resuming, Google Cloud displayed its
mandatory two-step verification gate and prevented access to project/client
configuration. Control was handed back to the owner to configure their account
security personally and refresh the console. No account security settings were
changed by the agent. Client configuration and hosted consent remain pending.

## Evidence checklist

| Check                                      | Observed result                                   |
| ------------------------------------------ | ------------------------------------------------- |
| Owner authorization to run acceptance      | Granted in this conversation on 2026-11-26        |
| Dedicated web client and exact callback    | Pending owner completion of Google's MFA gate     |
| Worker secrets installed                   | Pending; credentials must stay out of this ledger |
| Deployed source revision and safe logging  | Pending staging update                            |
| Public config enables Google               | Not yet; false at preflight                       |
| Filtered live authentication capture       | Not started; start before product consent         |
| Real consent and callback                  | Pending owner interaction                         |
| Browser session and protected dashboard    | Pending                                           |
| Initial credit grant                       | Pending                                           |
| Logout rejects protected reads             | Pending                                           |
| Re-login does not duplicate signup credits | Pending                                           |

Use `pnpm -s auth:logs --config <staging-config>` as documented in
[the troubleshooting runbook](OAUTH-TROUBLESHOOTING.md). Store only sanitized
stage records locally. Do not save raw authorization URLs, codes, state, cookies,
tokens, credentials, email addresses or identity screenshots. Keep #23 open until
the hosted session and logout have actually been observed.
