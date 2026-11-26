# Deployment profiles

Copy `deploy/staging.example.json` to a project-specific path and edit the
public JSON. Use a unique `name` ending in the environment (for example
`studio-staging` and `studio-production`); Worker/resource names use that prefix.
The `environment` selects indexing/auth behavior, and state is saved under
`.sextant.local/environments/<name>/<environment>/`. A missing content origin
(`null`) selects SaaS-only deployment. Both apps remain available in the repo.

```text
pnpm environment plan --profile deploy/studio-staging.json
pnpm environment setup --profile deploy/studio-staging.json
pnpm environment secrets --profile deploy/studio-staging.json
pnpm environment migrate --profile deploy/studio-staging.json
pnpm environment deploy --profile deploy/studio-staging.json
pnpm environment check --profile deploy/studio-staging.json
```

`plan` and `--dry-run` make no provider calls or writes. Setup provisions only
selected resources, reuses exact names and never deletes disabled resources.
Rerun a failed command with the same profile to resume. Saved resource identity
must match the selected database; switching providers requires a reviewed
migration, not a retry. PostgreSQL uses `DEPLOY_HYPERDRIVE_ID` and
`DEPLOY_DATABASE_MIGRATION_URL` in the process environment, with existing
Hyperdrive-origin/caching preflight. Credentials never enter the public JSON.

`secretEnv` maps Worker credential names to local environment variable names,
for example `"GOOGLE_CLIENT_SECRET": "STUDIO_STAGING_GOOGLE_SECRET"`. Use distinct
names for different environments. Only enabled-service keys are selected for
bulk updates; omitted values already installed are retained. Auth always needs
`BETTER_AUTH_SECRET`; Stripe needs test key, webhook secret and at least one
active catalog price; Google needs its client pair; Resend needs key/from (and
a designated acceptance recipient on staging); Cloudflare email needs from and
the generated `SEND_EMAIL` binding. Existing keys are not deleted by omission or
by disabling a service. Revoke a credential separately when required.

The profile workflow deliberately configures test payments. Production live
activation follows [Payment modes](PAYMENT-MODES.md) on a separate deployment;
do not run this test-profile deploy command over a live payment deployment.
Production profiles require a real email provider. This command never sends a
test message, creates a Stripe product or performs a charge.

Cron is explicit: `enabled: false` generates an empty schedule. Enable with a
validated five-field numeric UTC expression (`*`, ranges, lists and steps are
supported). Cloudflare-specific named/special expressions are not accepted by
this portable validator. Queues still handle normal work when Cron is paused,
but unattended recovery requires an enabled schedule or a separately operated
recovery trigger. Setup never reallocates another Worker's schedule.

Legacy `staging:*` without `--profile` retains its original dedicated resource
names and adopts explicit Google/email switches. Google `"preserve"` keeps credential-based
availability without copying local Google keys to another Worker. On first
adoption, Cron stays paused even if a stale generated file contains a schedule;
use `--cron` to deliberately enable it. Once saved,
omitted flags reuse that profile. `--email --google` is valid. Explicit
`--no-email`, `--no-google`, `--no-ai`, `--no-cron` or `--cron` changes only that
selection. A disabled Google switch blocks login while retaining stored keys.
The previously accepted Google deployment and paused staging schedules are
not changed by implementing or testing this tooling.

Resource selection describes deployment bindings. Public application capability
selection must agree with it; see [Capabilities](CAPABILITIES.md). Authenticated
products retain R2, Queues and KV for core mail/recovery even when user uploads
are disabled. Profile preflight rejects missing core resources.
Do not disable resources containing existing customer data without a deliberate
migration and cleanup plan. The environment tooling preserves those resources.

Use `pnpm stripe:catalog` for an offline expected-price plan and `--verify` for
read-only verification of configured test prices. Create products/prices and
webhook endpoints in your own Stripe account using those terms. The old
`stripe:setup` helper requires `--legacy-sextant-acceptance` and is specifically
for the original Sextant fixture, never a new project's generic setup.

## Controlled validation (2026-11-26)

Provider doubles cover first setup, repeated setup, omitted optional bindings,
existing auth secrets, paused/custom Cron schedules and validation before writes
or provider calls. Profile tests cover combined email/Google, retained installed
credentials, explicit disablement, alternate price-variable names, malformed
origins and Cron expressions. Offline CLI plans exercised auth-only SaaS,
legacy D1 and PostgreSQL staging and the first-deploy helper. The legacy D1
preview retained credential-based Google availability and Cron paused. The PostgreSQL preview used
synthetic connection parameters; it made no provider request. No hosted
configuration, secret, schedule or resource was changed for this verification.
