# Third-party notices

Sextant is built from official starters and installed libraries. Its own source
uses the repository's MIT license; third-party packages retain their licenses.
The selected direct dependencies below are an orientation list, not the full
resolved graph. Ranges in this table match current workspace `package.json`
manifest declarations.

Run `pnpm check:licenses` to audit the live installed dependency graph against
the repository policy (MIT, Apache-2.0, BSD, ISC) and the owner-approved
fixed-version exception ledger in [`docs/license-exceptions.json`](docs/license-exceptions.json).
Keep upstream LICENSE/NOTICE files when redistributing dependencies or generated
bundles.

For #187, the unused experimental Astro SVGO dependency was removed through a
version-scoped pnpm override. The installed content build no longer includes
SVGO or SAX, and ordinary SVG imports remain covered by Worker build tests.
No parser downgrade or license relabeling is used.

## Dependencies

| Package                       | Version           | License    | Used for                                               |
| ----------------------------- | ----------------- | ---------- | ------------------------------------------------------ |
| astro                         | 7.4.12            | MIT        | Content site framework                                 |
| @astrojs/cloudflare           | ^14.4.8           | MIT        | Cloudflare adapter for Astro                           |
| @astrojs/check                | ^0.9.6            | MIT        | `astro check` typechecking                             |
| @tanstack/react-start         | 1.169.5           | MIT        | SaaS full-stack framework                              |
| @tanstack/react-router        | 1.170.46          | MIT        | Type-safe routing                                      |
| @tanstack/react-query         | ^5.107.1          | MIT        | Server-state / data fetching                           |
| react                         | ^19.2.0           | MIT        | UI (SaaS app)                                          |
| react-dom                     | ^19.2.0           | MIT        | UI (SaaS app)                                          |
| hono                          | ^4.13.18          | MIT        | HTTP API for the SaaS app                              |
| better-auth                   | ^1.7.23           | MIT        | Auth (email/password, OAuth, sessions)                 |
| drizzle-orm                   | ^0.45.4           | Apache-2.0 | Typed database ORM                                     |
| drizzle-kit                   | ^0.31.11          | MIT        | Database migration generation                          |
| pg                            | ^8.23.1           | MIT        | PostgreSQL connections                                 |
| @types/pg                     | ^8.23.1           | MIT        | PostgreSQL driver types                                |
| @hono/mcp                     | 0.4.1             | MIT        | Stateless Streamable HTTP transport                    |
| @modelcontextprotocol/sdk     | 1.32.3            | MIT        | MCP tool discovery and invocation                      |
| stripe                        | ^23.1.0           | MIT        | Payments (Stripe Checkout & subscriptions)             |
| @paykeel/core                 | 0.1.0             | MIT        | Edge-native payment core types and error contracts     |
| @paykeel/provider-creem       | 0.1.0             | MIT        | Edge-native Creem Merchant-of-Record adapter           |
| @paykeel/provider-alipay      | 0.1.0             | MIT        | Edge-native Alipay OpenAPI V3 adapter                  |
| @paykeel/provider-wechat      | 0.1.0             | MIT        | Edge-native WeChat Pay API V3 adapter                  |
| resend                        | ^6.5.0            | MIT        | Transactional email                                    |
| zod                           | ^4.6.7            | MIT        | Validation everywhere                                  |
| react-hook-form               | ^7.68.0           | MIT        | Forms                                                  |
| @hookform/resolvers           | ^5.2.2            | MIT        | react-hook-form + Zod bridge                           |
| marked                        | ^18.2.0 / ^18.3.0 | MIT        | Markdown → HTML for blog posts and guides              |
| tailwindcss                   | ^4.3.5            | MIT        | Styling                                                |
| @tailwindcss/vite             | ^4.3.5            | MIT        | Tailwind Vite integration                              |
| lucide-react                  | ^0.562.0          | ISC        | Icons                                                  |
| @radix-ui/react-dropdown-menu | 2.2.1             | MIT        | Accessible account menu, keyboard and focus management |
| @radix-ui/react-dialog        | ^1.3.6            | MIT        | Accessible modal dialogs and right-anchored sheets     |
| @radix-ui/react-alert-dialog  | ^1.2.6            | MIT        | Destructive action confirmation dialogs                |
| @radix-ui/react-popover       | ^1.4.1            | MIT        | Faceted filter popovers and overlays                   |
| @radix-ui/react-select        | ^2.5.1            | MIT        | Accessible select controls                             |
| @radix-ui/react-tabs          | ^1.2.6            | MIT        | Tabbed drawers and settings sections                   |
| @radix-ui/react-switch        | ^1.4.6            | MIT        | Accessible boolean toggle switches                     |
| @radix-ui/react-checkbox      | ^1.4.6            | MIT        | Accessible selection and confirmation checkboxes       |
| @radix-ui/react-separator     | ^1.2.4            | MIT        | Structural hairline dividers                           |
| @radix-ui/react-slot          | ^1.5.4            | MIT        | Polymorphic trigger composition (`asChild`)            |
| @tanstack/react-table         | ^8.21.3           | MIT        | Headless sorting, filtering, and column visibility     |
| cmdk                          | 1.1.1             | MIT        | Keyboard-first `⌘K` admin command palette              |
| sonner                        | ^2.0.8            | MIT        | Scoped admin toast notifications                       |
| commander                     | 15.1.0            | MIT        | `sextant-admin` CLI argument parsing and subcommands   |
| clsx                          | ^2.1.1            | MIT        | Class-name composition                                 |
| tailwind-merge                | ^3.4.0            | MIT        | Tailwind class merging                                 |
| pagefind                      | ^1.6.0            | MIT        | Build-time content search                              |

## Build / dev tooling

| Package                   | Version            | License           | Used for                                        |
| ------------------------- | ------------------ | ----------------- | ----------------------------------------------- |
| wrangler                  | ^4.162.0           | MIT OR Apache-2.0 | Cloudflare deploys + local dev                  |
| @cloudflare/vite-plugin   | ^1.69.1            | MIT               | Workers runtime for Vite                        |
| @cloudflare/workers-types | ^5.20261114.1      | MIT OR Apache-2.0 | Worker type definitions                         |
| vite                      | ^8.0.0             | MIT               | Build tool                                      |
| @vitejs/plugin-react      | ^6.0.1             | MIT               | React fast-refresh                              |
| @astrojs/compiler-rs      | 0.5.3              | MIT               | Astro syntax parsing for import boundary checks |
| typescript                | ^6.0.2             | Apache-2.0        | Language                                        |
| vitest                    | ^4.0.6             | MIT               | Unit tests                                      |
| @playwright/test          | ^1.57.0            | Apache-2.0        | Smoke/e2e tests                                 |
| eslint                    | ^9.39.1            | MIT               | Linting                                         |
| @eslint/js                | ^9.39.1            | MIT               | ESLint base rules                               |
| typescript-eslint         | ^8.46.4            | MIT               | TS rules for ESLint                             |
| eslint-config-prettier    | ^10.1.8            | MIT               | Disables stylistic ESLint rules                 |
| globals                   | ^16.5.0            | MIT               | Shared globals for ESLint                       |
| prettier                  | ^3.6.2             | MIT               | Formatting                                      |
| prettier-plugin-astro     | ^1.1.2             | MIT               | Prettier formatting for Astro templates         |
| jsonc-parser              | 3.3.1              | MIT               | Structural Wrangler JSONC edits                 |
| smol-toml                 | 1.9.1              | BSD-3-Clause      | Validate content Wrangler TOML                  |
| @types/node               | ^22.10.2 / 22.20.5 | MIT               | Node types                                      |
| @types/react              | ^19.2.0            | MIT               | React types                                     |
| @types/react-dom          | ^19.2.0            | MIT               | React DOM types                                 |
| miniflare                 | (via wrangler)     | MIT               | Local Workers emulation                         |
| sharp                     | (via wrangler)     | Apache-2.0        | Image processing (Astro assets)                 |

## Notes

- No third-party starter, boilerplate, or paid template code is vendored into
  this repo. The two apps were scaffolded from the official `create-astro` and
  `@tanstack/cli` minimal starters; everything else is written by us. Headless
  admin console and data-table component composition patterns draw inspiration
  from `satnaing/shadcn-admin` (MIT) and `sadmann7/tablecn` (MIT), authored from
  scratch against Sextant's `DESIGN.md` token system.
- Drizzle ORM is Apache-2.0; its NOTICE obligations are satisfied by retaining
  the LICENSE shipped in `node_modules/drizzle-orm`.
- Stripe, Resend, and Cloudflare are service dependencies, not bundled code —
  only their SDKs/CLIs are dependencies (listed above).

The PostgreSQL driver adds MIT-licensed `pg-cloudflare`, `pg-connection-string`,
`pg-pool`, `pg-protocol`, `pg-types`, `pgpass`, `postgres-array`, `postgres-bytea`,
`postgres-date`, `postgres-interval`, and `xtend`, plus ISC-licensed `pg-int8` and
`split2`. Their installed packages retain the upstream license files.

Growth content validation also uses `parse5` 8.1.1 (MIT) to inspect generated HTML and prepare article heading anchors at build time.

Optional Ghost imports use `sanitize-html` (MIT), `@types/sanitize-html` (MIT),
`htmlparser2`, `domhandler`, `domutils`, `dom-serializer`, `domelementtype`, `entities`,
`deepmerge`, `escape-string-regexp`, `is-plain-object`, `parse-srcset`, `postcss`,
`nanoid`, `picocolors` and `source-map-js` (MIT). Installed package licenses are
retained. Ghost is accessed through its API; no Ghost server or theme code is
vendored. Verify the separately operated Ghost installation's own license/terms.

Optional Chatwoot/Crisp widgets are loaded from the configured external service.
No SDK package, server application or vendor source is bundled or copied. Operators
choose and maintain their own service instance and applicable service terms.

The manual deployment audit also uses `parse5` 8.1.1 (MIT), `saxes` 6.0.0 (ISC) and
`xmlchars` 2.2.0 (MIT) for bounded HTML/XML inspection. BeatGEO is documented as an
external optional operator tool; no BeatGEO source or runtime dependency is
vendored into this template.

## Vendored Packages & Provenance (`vendor/paykeel/`)

Sextant vendors four pre-npm `@paykeel/*` tarballs under `vendor/paykeel/`, pinned via `file:` overrides in `pnpm-workspace.yaml`:

- **Source repository:** [`https://github.com/AllureCurtain/paykeel`](https://github.com/AllureCurtain/paykeel) (MIT-licensed, zero runtime dependencies, edge-native WebCrypto payment SDK).
- **Integrity verification (SHA-256):**

| Tarball                                            | SHA-256                                                            |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| `vendor/paykeel/paykeel-core-0.1.0.tgz`            | `8a26604f3be5b9c044901e95dbc411035bc2af886e06c42329d8b776cc681f59` |
| `vendor/paykeel/paykeel-provider-alipay-0.1.0.tgz` | `6b7bca040d1cfd4a1dc1bc5c04b65f8d38948c2b5acdabc5d9eee9bdf68d2c3c` |
| `vendor/paykeel/paykeel-provider-creem-0.1.0.tgz`  | `64e0d4617797a7d0625636adee1c180dd16950cf88e8c65e2f914dd8384a2293` |
| `vendor/paykeel/paykeel-provider-wechat-0.1.0.tgz` | `f99db46fdfc4c84cd7dc8f7e99a9a9f4ed2f29180e5fac309596c618bf7bca50` |

- **Migration plan:** Once `@paykeel/*` packages are published to the public npm registry, replace the `file:` overrides in `pnpm-workspace.yaml` with standard registry semver ranges and remove `vendor/paykeel/`.

## Approved existing dependency exceptions

The owner approved the recorded existing exceptions on November 28, 2026. Exact
versions, declared licenses, scope and retained notice paths are in
[the exception ledger](docs/license-exceptions.json), verified in CI by
`pnpm check:licenses`. The CI check is a declaration check, not a legal
certification of every output. Platform variants are individually listed at
locked versions; upgrades require review. No source license is changed or
relabeled.

Unmodified Lightning CSS and libvips are build tools/native dependencies, not
Workers-native runtime binaries. Their source, component and redistribution
references are retained in `docs/licenses/`; redistributing a build environment
or native binary requires its full upstream notices and corresponding source
obligations, independently of deploying the generated site. Preserve notices
for runtime/bundled packages as well.
