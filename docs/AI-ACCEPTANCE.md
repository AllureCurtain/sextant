# AI task acceptance

Issue #55 replaces synchronous inference with saved tasks and transactional credit
reservations. This report separates controlled tests from real provider evidence.

## Controlled acceptance

On 2026-11-25, D1 and PostgreSQL Worker integration suites each passed 32 tests
with one provider-specific skip. They cover owner isolation, duplicate keys and
conflicts, final-credit concurrency, failure/refund idempotency, terminal-state
immutability, queued-work recovery, expired leases and late completion fencing,
three pending tasks per user, bounded requests and retired synchronous routes.

Both D1 and PostgreSQL browser suites passed all 16 tests, including saved results after refresh,
duplicate submission charging once, and visible failed-task credit recovery.
The unit suite passed 120 tests, including queue publication failure, invalid
provider output, unavailable leases, lost successful settlement acknowledgement,
and sanitized errors. Format, lint, typecheck and the SaaS build passed.

## Hosted acceptance

On 2026-11-25 at 07:34 UTC, dedicated PostgreSQL staging passed real Workers AI
text and image acceptance at source revision
`c9bfd1ee57b039f1108ffe2aeb71ff288f941a16`. The final PR rebases the same runtime
changes onto the roadmap documentation merge; subsequent changes here record
this evidence. No paid-plan upgrade was made.

| Check                                   | Text           | Image                     |
| --------------------------------------- | -------------- | ------------------------- |
| Real inference and persisted output     | Passed         | Passed (owned JPEG in R2) |
| Repeated requests / actual reservations | 3 / 1          | 3 / 1                     |
| Committed internal credits              | 1              | 1                         |
| Cross-user task access rejected         | Passed         | Passed                    |
| Cross-user result-file access rejected  | Not applicable | Passed                    |
| Observed poll/result-check elapsed time | 8.721 s        | 29.115 s                  |

These elapsed times include polling and verification, not an inference benchmark.
The run created two fixture accounts and two successful model tasks. An encrypted
public/drizzle schema export was taken before applying the staging migration;
decryption and the archive index were verified. Both local database recovery
drills also passed. A hosted restore and R2 backup remain separate work in #56.

The opt-in `pnpm test:ai:hosted` command checks a committed revision on dedicated,
no-index staging with test email and at most one text inference; `--image` adds
one image inference. Only sanitized aggregate results are written to ignored
local evidence. Fixture accounts/results remain in the dedicated environment.

## Limits and sources

Each task reserves one internal credit. Success commits the reservation; failure
or expiry releases it once. An application credit does not represent a provider
invoice. Provider timeouts cannot guarantee cancellation of external compute.
One model attempt, bounded input/output, three pending tasks per user and 100
accepted tasks per rolling day are guardrails, not a production capacity claim.
See `development.md` for migration, failure recovery and staging commands.

Official provider contracts were checked on 2026-11-25:

- [Text model](https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/): non-streaming object with a string `response`.
- [Image model](https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/): base64 JPEG in `image`, with four diffusion steps.

Image editing, captioning and search are tracked in separate follow-up issues. Real provider
availability and any hosted service charge are distinct from deterministic
fixture coverage. Hosted operational recovery remains #56.

## Structured examples (#88)

Taglines and decisions use the same saved task, owner access, integer credit and
lease machinery. Taglines require exactly five distinct bounded strings. Clef
and Clef Flash return typed urgency, team probabilities and a four-level severity
score. Results are suggestions for human review, with no automatic account or
support actions. The UI shows provider estimates without claiming calibrated
accuracy. No dependency or database migration is added.

Controlled acceptance covers invalid input before reservation, JSON-mode object
and string responses, wrong/missing model output, invalid probability ranges/sums,
chosen-option and weighted-score consistency, persisted private results, duplicate
requests and one-time refunds. Browser acceptance covers both displays, invalid
ticket feedback, model selection and refresh persistence. The original hosted
text/image evidence above does not cover these new models or structured mode.

`pnpm test:ai:hosted --structured` explicitly exercises at most two successful
provider tasks on dedicated staging (one tagline and one Clef task), checking
owner isolation and settlement. It neither upgrades plans nor changes credentials.
Clef Flash needs its own hosted acceptance; fixture coverage proves its request
selection and output contract only.

Official contracts checked during implementation:

- [Workers AI JSON mode](https://developers.cloudflare.com/workers-ai/features/json-mode/), including object responses and failures when the schema cannot be met.
- [Clef](https://developers.cloudflare.com/workers-ai/models/clef/) and its input/output schemas: `noul`, `choice` and `score` questions; severity levels start at zero.
- [Clef Flash](https://developers.cloudflare.com/workers-ai/models/clef-flash/).

Provider terms, model access and real inference charges are the deploying owner's
responsibility. One template credit is an application accounting unit, not a
provider price.

### Observed structured acceptance

At source revision `c5bd9f3e413722155a259acc5cfab5880f8d0bec`, the focused
change passed 208 unit tests after the launch-configuration rebase, format/lint,
typechecks and the SaaS build. D1 Worker acceptance passed 46 tests with six
expected mode/provider skips; the browser suite passed 28 with two optional
analytics skips. Desktop and 390px mobile review confirmed readable structured
results without horizontal overflow. Both database CI jobs passed on the prior
source-equivalent feature commit; the rebased PR must also pass before merge.

Dedicated PostgreSQL staging completed real Workers AI acceptance at
`2026-11-25T16:33:57Z` using that revision. One tagline task and one Clef decision
task each persisted their result, rejected cross-user access, and returned the
same task for three submissions with exactly one reserved/committed credit.
Observed polling/check elapsed times were 11.633 s and 10.919 s respectively,
not inference benchmarks. Clef Flash remains covered by controlled contracts,
not this hosted run. No provider plan upgrade or external email was involved.

The staging deployment used a separate generated config with an empty Cron list,
preserving the owner's PostgreSQL staging pause for ReleaseKit. The desired
five-minute source configuration stays intact; restoring that schedule still
requires coordinating the account's existing allocation.

## Speech example (#90)

The saved speech task accepts up to 1,000 English characters, one of eight
allowlisted Aura 2 voices, and reserves one internal credit. It requests MP3
audio, reads at most 4 MiB within a 30-second stream deadline after the model
response, checks an MPEG Layer III frame after any ID3 tag, and stores an owned
R2 file. Header validation is not a full decoder; browser acceptance checks a
real playable MP3 fixture. Malformed streams, storage/quota errors and failed
settlement follow existing cleanup/refund paths. Original source clears on
terminal settlement, and the result is an authenticated file URL.

Controlled tests cover stream bounds/timeouts, malformed bytes, voice/input
validation, owned file creation, compensation after failed settlement, cross-user
access, retries and one credit, plus refreshed browser playback and download.
The silent MP3 fixture was generated locally, contains no voice recording and
requires no external call or FFmpeg installation during tests.

Official source: [Workers AI Aura 2 English](https://developers.cloudflare.com/workers-ai/models/aura-2-en/)
and its raw input/output schemas. The Workers binding returns a binary
`ReadableStream` in MPEG format. Provider pricing and availability are separate
from internal template credits; the template does not upgrade provider plans.
Real hosted evidence must be recorded separately from fixture playback.

`pnpm test:ai:hosted --speech` opts into one real speech inference on dedicated
staging, validating private MP3 storage and one credit across repeated requests.
Do not combine this mode with other generation acceptance flags.

### Observed speech acceptance

At `b26a65514db3a84926b8dddb5aa5e9d0e52c274e`, 215 unit tests, format, lint,
typechecks and the SaaS build passed. The combined browser suite on the preceding
speech implementation passed 29 tests with two optional analytics skips, including
actual decoding/playback of the original MP3 fixture and refreshed private results.
The D1 integration suite before the structured-example rebase passed 44 tests
with six expected mode/provider skips; final PR CI covers both database adapters.

Dedicated PostgreSQL staging completed one real speech task at
`2026-11-25T17:05:34.924Z`. Three submissions returned one task and one reserved/
committed credit; the MP3 persisted and cross-user task/file access was rejected.
The observed polling/check interval was 19.273 seconds, not an inference benchmark.
This hosted script checked file bytes/header and access; audible quality was not
assessed. A prior run failed during inference without stage diagnostics; its
cause remains unconfirmed. A later deploy needed a network retry and the first
immediate check did not observe the required revision. These failed attempts
are not counted as successful acceptance. A fresh run against the verified
revision produced the successful receipt above.

Generation failures now log only a fixed processing stage, without source,
provider payload, exception details or user identifiers. The staging deploy kept
its Cron list empty as allocated by the owner. No external email or plan upgrade
was involved.

## Image descriptions (#91)

Caption tasks read an owned ready image from R2, with a 4 MiB bound and 10-second
read deadline. JPEG/PNG/WebP signatures are checked before invoking Workers AI
Gemma 4; a signature check does not prove the entire file decodes. The model
receives inline image data and the chosen brief, detailed or alt-text instructions.
Only complete, non-refused, bounded plain text is saved. Source metadata/input is
cleared on settlement; the source upload itself remains a user-controlled file.

Controlled acceptance covers missing/deleted/unowned files, mislabeled bytes,
bounds, schema validation, truncated/refused output, owner access, one-credit
idempotency, failure refunds, and upload/preset/refresh browser behavior. The
original sailboat fixture contains no third-party imagery or personal data.

Official contract: [Gemma 4 vision model](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/)
and its synchronous input/output schemas. `pnpm test:ai:hosted --caption` is the
separate real-provider acceptance entry point. No fixture result is a claim of
real image understanding or caption accuracy.

### Observed caption acceptance

At `bcddfd016397ceac680ad0ccad964f2bd9937c6f`, format/lint/typechecks and
the SaaS build passed, along with 213 unit tests, 51 D1 integration tests (six
expected mode/provider skips) and 29 browser tests (two optional analytics skips).
The ready-state guard added during review has unit coverage; final combined CI
includes the pending/deleting-file integration case. Desktop and 390px browser
review confirmed upload/preset/result behavior and no horizontal overflow.

Real caption inference passed on dedicated PostgreSQL staging at
`2026-11-25T17:17:12.687Z` using that revision and the original sailboat fixture.
The caption persisted privately, cross-user file/task access was rejected, and
three submissions shared one task and exactly one reserved/committed credit.
The 12.241-second interval includes polling/checks and is not a performance
benchmark. This run verifies real image processing and task accounting; it does
not establish caption accuracy for arbitrary user images. The deployment retained
the owner's empty staging Cron list and sent no external email.

After rebasing onto speech PR #96, 220 units and 30 browser tests passed (two
optional analytics skips), together with format/lint/typechecks and the SaaS
build. The combined browser run includes both speech playback and image upload/
caption persistence. An earlier local run connected to a leftover review server
and is invalid evidence; #98 tracks rejecting such stale servers. The clean run
used fresh state after the stale process was stopped.

## Image editing and model choices (#92)

Saved image editing uses an owned reference, custom/style instructions and a
Klein 4B or 9B model. Generation additionally offers these models while retaining
Flux Schnell as default. Reference images are resized locally for the provider's
sub-512-pixel limit, then revalidated from owned ready R2 records at execution.
Both Klein paths use fixed 512 × 512 output. Result signatures/dimensions and
bytes are bounded before private storage, with compensation on failed settlement.

Controlled tests cover multipart binary encoding, model/style selection, source
ownership, input dimensions, output validation, repeated requests, private result
files, one-time refunds and browser resize/preview/refresh. Real model evidence
is recorded separately. The JPEG fixture is an original illustration conversion,
not a model-quality sample.

Official sources checked during implementation:

- [Klein 4B model](https://developers.cloudflare.com/workers-ai/models/flux-2-klein-4b/).
- [Klein 9B launch and binding examples](https://developers.cloudflare.com/changelog/post/2026-01-28-flux-2-klein-9b-workers-ai/): multipart `input_image_0`, width/height, shared 4B/9B reference format and input dimensions.

A direct 4B provider-contract probe returned a valid 512-square watercolor JPEG
from the original sailboat input. That isolated probe does not establish hosted
queue/credit/file acceptance; use the `--edit` acceptance mode for that boundary.

### Observed image edit acceptance

At `46d456450a537e95ae150abb5c1dce4615912acd`, 226 unit tests, 62 D1
integration tests (six expected skips), 31 browser tests (two optional analytics
skips), format/lint/typechecks and the SaaS build passed. Browser acceptance
resized a 1000 × 800 local PNG before upload, selected Klein 9B/watercolor, decoded
the private saved JPEG and retained it after refresh. Unit tests also confirm
file compensation when edited-result settlement fails. The final branch rebases
these same runtime changes onto merged caption PR #97.

Dedicated PostgreSQL staging completed real edit acceptance for Klein 4B at
`2026-11-25T17:44:32.028Z` and Klein 9B at `2026-11-25T17:46:42.462Z` using
that revision. Each run created one task from the original sailboat source,
persisted its JPEG privately, denied cross-user task/file access, and settled
exactly one credit across three submissions. Poll/check intervals were 22.326
and 19.376 seconds, not inference benchmarks. A separate direct 4B contract
probe was visually checked as a watercolor boat. These bounded samples do not
establish general image quality; the dedicated acceptance checks bytes/access
and accounting. The owner's staging Cron pause and test email mode were preserved.

## Source-linked search (#93)

Saved search selects Ceramic, Exa or Linkup through an explicit AI Gateway.
Configuration availability is exposed without IDs, aliases or keys; missing
configuration fails before reservation, and execution failures release the credit.
The adapter bounds query length, response bytes/time and five result entries,
validates HTTP(S) URLs and renders safe plain-text source links/snippets. Empty
results are saved explicitly. Result pages are never fetched by the Worker.

Controlled acceptance covers provider selection, missing/invalid configuration,
unsafe links, malformed/oversized/stalled responses, no results, private task
persistence, repeated requests, refunds and browser refresh. This does not prove
real provider results or the presence of usable gateway credits/keys.

Official source: [Cloudflare Web Search usage](https://developers.cloudflare.com/web-search/how-to-use/)
for `AI.websearch`, gateway prerequisites, the response contract and explicit
BYOK alias failure behavior. Account/provider billing is separate from internal
template credits. External acceptance must use bounded real requests and record
the provider/gateway result without private account data.

The bounded hosted Ceramic search attempt at `2026-11-25T18:03:25.293Z`, source and deployed revision `856c5afc110dc78e5f38d6e2ffd6702785b1ad72`, failed during inference and returned its reserved credit exactly once. A separate one-result provider request returned HTTP 402 with a credits-related error. This is not live search-result acceptance: the owner must supply AI Gateway credits or a provider key before rerunning `pnpm test:ai:hosted --search`. No credits were purchased. The UI now maps HTTP 402 to a safe setup explanation; upstream payloads remain private.

## Translation controls (#94)

Ten explicit source/target options, automatic source detection and swap reuse the existing durable translation task. Invalid or identical explicit pairs fail before credits; pair changes use independent request fingerprints. Saved results retain their pair labels, while older plain translations remain readable. The Llama text model is an intentional provider/model difference from TanStarter's m2m100.

Controlled tests cover all language contracts, automatic source compatibility, invalid input/output, pair conflicts, private persistence and repeated-request settlement. Browser acceptance checks swap, unchanged source text, both saved pair labels after refresh and one credit per distinct request. A live `--translate` run establishes only its selected English-to-French example; do not infer linguistic quality across all ten languages from mocks or schema validation.

Hosted English-to-French translation passed at `2026-11-25T18:13:32.514Z`, with both source and deployed revision `465a45a2b0fc08e7f2bf3ef65eefc7f9b9532fbe`. Three submissions reused one private saved result and exactly one reserved/committed credit; cross-user access was denied. The inference/persistence checks took 9.966 seconds. This verifies task plumbing and pair labels, not linguistic quality across the full language list.

An earlier attempt at `2026-11-25T18:12:06.247Z` failed during submission before detailed diagnostics; its cause was not established. The passing retry used the same deployment. Acceptance reporting now includes only fixed phases, response status codes and a broad failure category, never credentials or source/provider text. Controlled acceptance passed 223 unit tests, 55 D1 integration cases (six optional provider cases skipped) and 31 browser cases (two optional analytics cases skipped) before combining later feature branches.
