# Authentication acceptance

## Email and recovery (#22)

The isolated `pnpm test:auth:email` and `pnpm test:postgres:email` gates use
actual Worker HTTP routes, D1 or PostgreSQL, and the private R2 mailbox. They check
required verification, no premature session, welcome/verification messages, invalid and expired verification,
reset enumeration behavior, foreign callback rejection, expired and one-time
reset tokens, password replacement and old-session revocation. Browser checks
cover signup, link completion, recovery, password confirmation and forms before
hydration. Provider failures have unit coverage; raw error bodies are never logged.

Verification is idempotent after the account is verified; following it again
does not issue a session. Password-reset tokens are one-time.

### Hosted delivery prerequisites

Prefer a dedicated test Resend account and a designated inbox. An existing
owner-authorized account can also use a dedicated sending-only key, isolated
staging resources and an exact recipient allowlist. The sender can be either:

- `Sextant <onboarding@resend.dev>` with the inbox associated with the selected
  Resend account. This default test sender requires no custom sender domain.
- An address on a verified custom Resend domain with the designated test inbox.

Save `STAGING_RESEND_API_KEY`, `STAGING_EMAIL_FROM` and
`STAGING_EMAIL_TEST_RECIPIENT` in the primary ignored `.env` or a private
environment profile. Never commit them.
`pnpm staging:email:check` sends no messages. It validates configuration only
for the default test sender; key validity and recipient ownership remain
unverified. For a custom sender it checks the verified domain through Resend.
See `docs/development.md` for explicit activation and rollback commands.

Official Resend event-simulation recipients, such as `delivered@resend.dev`,
can check provider events but cannot prove inbox receipt or authentication-link
completion. Keep #22 open after a simulator-only run.

With the email profile deployed, register the designated address through
staging `/signup`, observe the welcome and verification messages in that inbox,
complete verification and sign in. Request recovery through `/forgot-password`,
observe the reset message, replace the password and verify the old password
and sessions no longer work. Confirm a second use of the reset link fails.
Do not register other email addresses while this acceptance profile is active.

Record only revision, environment, timestamps, message category, provider id,
provider delivery status, observed receipt, link completion and login/logout
outcomes in a sanitized local result. Provider acceptance alone is not proof of
inbox receipt. Do not record addresses, links, tokens, cookies or raw messages
in shared evidence. Keep screenshots/traces disabled around credentials.

Restore default staging secrets and redeploy after the run. Confirm
verification is optional again and the private mailbox is selected. No
public-preview resource or credential is changed.

### Hosted acceptance completed (2026-11-23)

Tested revision: `23b4ee8ea622352145a2064f06a1fd77a84acb5e`.
Environment: dedicated PostgreSQL staging on Cloudflare Workers, Supabase and
Hyperdrive, with private R2 storage and dedicated Cloudflare job queues.
`REQUIRE_EMAIL_VERIFICATION=true` and the Resend provider were enabled only for
this acceptance run. The public preview kept its existing configuration.

The owner signed into their existing Resend account and designated 163 mailbox.
A new sending-only API key was created for staging; existing keys and domain
configuration were not changed. The sender used `onboarding@resend.dev`, and
application delivery was restricted to that account's exact designated address.
This was account-owner-authorized isolation, not a newly created Resend account.

| Check               | Observed outcome                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| Welcome email       | Resend marked Delivered; the message appeared in the actual Inbox                                   |
| Verification email  | Resend marked Delivered; the message appeared in the actual Inbox                                   |
| Before verification | Password sign-in returned 403                                                                       |
| Verification link   | Opened from the actual email; subsequent browser login reached a Verified dashboard with 10 credits |
| Verified HTTP login | Returned 200                                                                                        |
| Recovery request    | Requested through the browser; Resend marked the reset email Delivered                              |
| Recovery receipt    | Reset message appeared in the actual Inbox at 23:03 Asia/Shanghai                                   |
| Reset link/form     | Opened from the email and submitted a new password; returned to login                               |
| New-password login  | Browser reached the Verified dashboard; independent HTTP login returned 200                         |
| Old password        | Independent HTTP login returned 401                                                                 |
| Old sessions        | Both the pre-reset browser session and a separately saved pre-reset session returned 401            |
| Reset replay        | Reusing the consumed token returned 400                                                             |

The final independent recovery checks completed at 23:16 Asia/Shanghai. Only
status codes, outcome flags and timestamps are publishable. Recipient addresses,
message identifiers, credentials, mailbox contents, links and tokens remain out
of this report. Browser inspection was limited to this test's messages.

Expiration, tampering, foreign callback rejection, account-enumeration behavior
and provider failures remain isolated-test evidence, not hosted fault injection.
The email-template escaping follow-up (#52) passed 112 unit tests, formatting,
lint, typecheck and the SaaS build. Both database email gates passed four HTTP
and two browser tests each. The HTML fix preserves the plaintext tokenized links
used in this hosted run; hosted recovery was observed on the revision above.

The dedicated staging profile is restored to the private mailbox and optional
verification after acceptance. Re-enable Resend only with the explicit `--email`
profile and the private recipient configuration. Production custom-domain
reputation, bulk delivery, bounce handling and delivery latency under sustained
load are outside this acceptance. A future product must repeat receipt and link
checks using its own sender and deployment.

## Google sign-in (#23)

Real Google consent passed on dedicated D1 staging on 2026-11-26. The owner used
their existing Google account and personally completed authentication and consent.
The verified browser session, initial 10-credit grant, logout protection and
repeat login without another signup grant were observed. See the
[Google acceptance ledger](GOOGLE-ACCEPTANCE.md) for configuration and sanitized
request references. This client remains External / Testing; production and
PostgreSQL staging Google sign-in were not enabled by this run.
See [hosted OAuth diagnostics](../OAUTH-TROUBLESHOOTING.md) for safe support
references, stage records and the filtered log command.

`pnpm test:auth:google` uses Google's profile mapping with local authorization,
token and signing-key endpoints. A production callback wrapper invokes Better
Auth's identity-token verifier before mapping the Google profile; the installed
adapter previously decoded the code-exchange token without this check.
The actual callback checks state, PKCE and RS256 identity tokens. HTTP tests cover login, verified identity,
one signup grant across re-login, logout, replayed callback, denied consent,
invalid state and invalid signature/audience/issuer/expiry. Browser tests cover
the Google button, controlled consent, dashboard and logout, plus denied consent
returning to a usable login form. Normal browser regressions check both
unconfigured Google buttons remain disabled.

The local provider cannot be enabled on a hosted or non-test Worker. It adds no
application endpoint and uses only generated local credentials. It proves
application callback behavior, not real Google client configuration or consent.

### Hosted consent and rollback

Create a dedicated Google web OAuth client for staging. Set the exact callback
documented in `docs/development.md`, configure its consent screen and designate
a consenting test user. Store credentials only as `STAGING_GOOGLE_CLIENT_ID`
and `STAGING_GOOGLE_CLIENT_SECRET` in the primary ignored `.env`. Run the
preflight, map secrets and deploy using the explicit `--google` profile. Inspect
the resulting Cron configuration before deployment: when staging schedules are
intentionally paused, use a reviewed configuration with `triggers.crons: []`
and targeted secret installation so profile generation does not restore them.

Open staging `/login`, select Google and let the designated user complete
provider authentication and consent. Observe the dashboard, verified session
and initial credit grant. Log out, confirm the protected dashboard denies
access, then re-login and confirm the signup grant is not duplicated.
Do not record passwords, authorization codes, token URLs, session cookies or
identifying screenshots. Keep only environment/revision, timestamps and
sanitized outcome booleans. The completed 2026-11-26 run is recorded separately
from the isolated provider tests below.

To roll back Google availability, remove the dedicated staging Google Worker
secrets and redeploy the reviewed default profile while preserving the paused
Cron allocation. Verify `googleOAuth=false` and disabled buttons. Remove the
ignored local credentials as well if retiring the client, so a later secret sync
cannot restore it. The completed acceptance leaves the dedicated client enabled
for continued owner testing; it does not enable production Google sign-in.

### Isolated Google evidence (2026-11-22)

The combined implementation passed 38 unit tests, 12 existing Worker
integration tests, 14 general browser regressions, 4 email HTTP tests and
2 email browser tests, plus 7 Google HTTP tests and 2 Google browser tests.
Formatting, lint, typecheck and both builds passed. This includes rejecting
invalid identity-token signature, audience, issuer and expiry through the
same verification wrapper used in hosted Google callbacks. Authentication
diagnostics discard raw messages and provider payloads.
