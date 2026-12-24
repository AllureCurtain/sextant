---
name: Sextant Design System
slug: sextant-alabaster-obsidian
version: 1.3.0
theme_modes:
  - light
  - dark
storage_key: sextant-theme
tokens:
  typography:
    font_sans: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    font_display: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    font_editorial: '"Instrument Serif", Georgia, serif'
    font_mono: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace'
    tracking_display: "-0.035em"
    tracking_editorial: "-0.015em"
    numeric_variant: "tabular-nums"
  colors:
    light:
      name: Alabaster Ceramic
      canvas: "#fafaf9"
      panel: "#ffffff"
      panel_inset: "#f2f2f0"
      glass_surface: "rgba(255, 255, 255, 0.84)"
      glass_pill: "rgba(255, 255, 255, 0.78)"
      border: "rgba(9, 9, 11, 0.08)"
      border_strong: "rgba(9, 9, 11, 0.16)"
      ink_primary: "#09090b"
      ink_secondary: "#44444a"
      ink_muted: "#686870"
      action_primary_bg: "#09090b"
      action_primary_fg: "#fafafa"
      signal_brass: "#c26d1f"
      signal_brass_strong: "#9f5414"
      signal_brass_tint: "#fbf0e1"
      code_well_bg: "#0c0c0e"
      code_well_fg: "#e4e4e7"
      status_up: "#15803d"
      status_down: "#c0453c"
      status_warn: "#b45309"
    dark:
      name: Pure Obsidian Glass
      canvas: "#000000"
      panel: "#0c0c0e"
      panel_inset: "#151518"
      glass_surface: "rgba(14, 14, 16, 0.84)"
      glass_pill: "rgba(20, 20, 23, 0.82)"
      border: "rgba(255, 255, 255, 0.09)"
      border_strong: "rgba(255, 255, 255, 0.18)"
      ink_primary: "#fafafa"
      ink_secondary: "#b4b4bb"
      ink_muted: "#84848d"
      action_primary_bg: "#fafafa"
      action_primary_fg: "#050506"
      signal_brass: "#e8a855"
      signal_brass_strong: "#f2be76"
      signal_brass_tint: "rgba(232, 168, 85, 0.13)"
      code_well_bg: "#0c0c0e"
      code_well_fg: "#e4e4e7"
      status_up: "#34d399"
      status_down: "#f87171"
      status_warn: "#e8a855"
  radii:
    stage: "28px"
    banner: "32px"
    card: "22px"
    feature_card: "26px"
    inner_well: "16px"
    control: "12px"
    pill: "9999px"
  motion:
    spring_fallback: "cubic-bezier(0.22, 1, 0.36, 1)"
    reveal_duration: "650ms"
    micro_duration: "200ms"
    view_transition_duration: "550ms"
---

# Sextant Design System

Sextant pairs an independent **TanStack Start + Hono SaaS Worker** (`apps/saas`) with a static-edge **Astro SEO and GEO Guidebook Worker** (`apps/content`). Both applications share one cohesive visual identity rooted in **precision navigational instruments**: warm alabaster ceramic in daylight, true pure-black smoked obsidian glass at night, fluid geometric typography, and a single restrained **maritime brass** signal hue.

This document is the single source of truth for human contributors, coding agents, and Google Stitch design-system synchronization.

## 1. Visual Philosophy & Anti-Generic Guardrails

Sextant targets engineers evaluating production TypeScript and Cloudflare Workers infrastructure. Every screen must communicate precision, honesty, and tactile craft within three seconds.

- **Material honesty over neon washes**: Never use purple, indigo, violet, or cyan-blue "AI aurora" radial gradients. Dark mode sits on a true `#000000` obsidian canvas layered with smoked neutral charcoal glass (`#0c0c0e` and `#151518`) and `1px` top specular rims. Light mode sits on warm gallery alabaster (`#fafaf9`) with crisp white ceramic panels (`#ffffff`) and carbon ink (`#09090b`).
- **One restrained partner hue**: Monochrome ink carries primary actions (`#09090b` in light mode, `#fafafa` in dark mode). Color is reserved strictly for **Maritime Brass** (`#c26d1f` light / `#e8a855` dark) on active instruments, focal arcs, and progress indicators, alongside semantic status tokens (`up`, `down`, `warn`).
- **Show working primitives, never empty claims**: Replace generic three-column icon blurbs and decorative four-column hero stat strips with interactive product stages—live preset switchers, integer credit ledger simulations, dual-Worker Bezier conduits, and radial R2 quota gauges.
- **No pre-heading sparkle pills on marketing heroes**: Marketing and authentication heroes open directly with a sculptural display headline. Never place ALL-CAPS capsule badges or emoji kickers above primary marketing `<h1>` headings.
- **Seamless cross-Worker continuity**: Navigating between `apps/saas` (`sextant.*`) and `apps/content` (`guides.sextant.*`) must feel like moving between rooms of the same architectural space—sharing the Sextant 60-degree arc emblem, typography, theme preference (`sextant-theme`), and pill geometry while keeping runtime code strictly decoupled.

## 2. Color System & Dual-Theme Architecture

Theme state is controlled via the `.dark` class on `<html>` and persisted in `localStorage` under `sextant-theme` across both applications, with `<meta name="color-scheme" content="light dark" />` enabled on every document.

| Semantic Role   | Light (`Alabaster Ceramic`) | Dark (`Pure Obsidian Glass`) | Usage                                                     |
| :-------------- | :-------------------------- | :--------------------------- | :-------------------------------------------------------- |
| Page Canvas     | `#fafaf9`                   | `#000000`                    | Root `<html>` and `<body>` background                     |
| Elevated Panel  | `#ffffff`                   | `#0c0c0e`                    | Primary cards, tables, dropdowns, modals                  |
| Inset Well      | `#f2f2f0`                   | `#151518`                    | Segmented track wells, table headers, subtle chips        |
| Frosted Glass   | `rgba(255, 255, 255, 0.84)` | `rgba(14, 14, 16, 0.84)`     | `.glass-surface` with `20px–24px` backdrop blur           |
| Hairline Border | `rgba(9, 9, 11, 0.08)`      | `rgba(255, 255, 255, 0.09)`  | Default structural card and divider borders               |
| Strong Border   | `rgba(9, 9, 11, 0.16)`      | `rgba(255, 255, 255, 0.18)`  | Form inputs, secondary outline pills, active rings        |
| Primary Ink     | `#09090b`                   | `#fafafa`                    | Headings, primary values, active navigation               |
| Secondary Ink   | `#44444a`                   | `#b4b4bb`                    | Body prose, table descriptions, list items                |
| Muted Ink       | `#686870`                   | `#84848d`                    | Timestamps, metadata, helper captions (WCAG AA)           |
| Primary CTA     | `#09090b` bg / `#fafafa` fg | `#fafafa` bg / `#050506` fg  | High-contrast monochrome primary pill action              |
| Maritime Brass  | `#c26d1f` (`#9f5414` hover) | `#e8a855` (`#f2be76` hover)  | Instrument accents, active indicators, editorial emphasis |
| Fixed Code Well | `#0c0c0e` bg / `#e4e4e7` fg | `#0c0c0e` bg / `#e4e4e7` fg  | `<pre>` blocks—never invert to white in dark mode         |

### Contrast & Non-Inversion Rules

1. **WCAG AA floor**: All body copy (`ink-2`) and metadata (`ink-3`) maintain at least `4.5:1` contrast against both canvas and frosted glass panels.
2. **Non-inverting dark wells**: Terminal snippets, `<pre>` code blocks, and the authenticated `AppShell` left navigation rail remain anchored in deep obsidian (`#09090b` or `#0c0c0e` with `border-white/10`) across both light and dark modes. Never bind `<pre>` backgrounds to an auto-inverting neutral utility token.

## 3. Typography & Numeric Discipline

Sextant loads exactly two webfont families (`Plus Jakarta Sans` and `Instrument Serif`) paired with the operating system's native monospace stack:

- **Display & UI Sans (`Plus Jakarta Sans`, weights 400–800)**:
  - Hero Display (`h1` marketing): `clamp(2.85rem, 6.4vw, 5.4rem)`, weight `800`, line-height `0.98`, letter-spacing `-0.038em`.
  - Section & Page Display (`h1` app/docs, `h2` marketing): `1.875rem–2.5rem` (`30px–40px`), weight `700`, line-height `1.12`, letter-spacing `-0.03em`.
  - Card & Subsection Headings (`h3`): `1.0625rem–1.25rem` (`17px–20px`), weight `600`, letter-spacing `-0.015em`.
  - Body Copy: `0.9375rem–1.0625rem` (`15px–17px` in SaaS; `17px` with `1.85` line-height in long-form Astro guides).
- **Editorial Contrast Accent (`Instrument Serif`, 400 italic)**:
  - Reserved exclusively for short 2–4 word contrast phrases inside display headings (for example, _"Publish your content."_, _"one clean boundary"_, _"not a tutorial"_). Never set paragraphs, navigation, or form labels in serif type.
- **Technical & Financial Monospace (`--font-mono` + `tabular-nums`)**:
  - Mandatory for CLI commands, integer credit balances (`1,240 cr`), currency prices (`$19.00`), R2 byte/gigabyte quotas, API key prefixes (`sk_live_…`), and commit hashes so live updates never cause horizontal jitter.

## 4. Geometry, Concentric Radii & Glass Elevation

Sextant avoids sharp boxy rectangles by pairing soft architectural outer containers with optically concentric inner radii (`R_inner = R_outer - padding`) and pill-shaped interactive triggers.

| Surface Tier              | Radius                    | Elevation & Border Treatment                                                       |
| :------------------------ | :------------------------ | :--------------------------------------------------------------------------------- |
| Closing Band              | `32px` (`rounded-[32px]`) | `.hero-band` + `.glass-surface`, subtle overhead silver/brass radial glow          |
| Workbench Stage           | `28px` (`rounded-[28px]`) | `.glass-surface`, `10px–14px` outer frame padding around `20px` inner viewport     |
| Bento / Feature Card      | `22px–26px`               | `.glass-surface` or `bg-panel/90`, `1px` border + inset top `1px` specular rim     |
| Inner Metric / Table Well | `16px–18px`               | `1px` hairline border, `bg-panel-2/60` or recessed `#0c0c0e` code surface          |
| Form Inputs & Selects     | `12px` (`rounded-xl`)     | `h-10`, `border-border-strong`, `focus-visible` brass ring (`coral-500/20`)        |
| Buttons, Badges & Tabs    | `9999px` (`rounded-full`) | Tactile pill geometry for primary/secondary buttons, segmented controls, and chips |

## 5. Motion & Interactive Choreography

All spatial and looping animations are strictly opt-in under `@media (prefers-reduced-motion: no-preference)`. Users with reduced-motion preferences experience instant, distraction-free state changes.

- **Explicit property transitions only**: Never use `transition: all` or Tailwind's `transition-all`. Declare exact animated properties (`transition-[transform,opacity,background-color,border-color,box-shadow]`) to keep animations compositor-friendly and prevent layout thrashing.
- **Physics spring easing (`--ease-spring`)**: Uses CSS `linear(...)` spring interpolation where supported (falling back to `cubic-bezier(0.22, 1, 0.36, 1)`) for sliding segmented pills (`Subscriptions` / `AI Credits` / `Free Tool`, `D1` / `PostgreSQL`), row insertions, and checkmark pops.
- **Circular View Transitions theme reveal**: Clicking `ThemeToggle` in either `apps/saas` or `apps/content` records the button's viewport coordinates (`--vt-x`, `--vt-y`) and expands `::view-transition-new(root)` via `clip-path: circle(0px -> 150vmax)`.
- **Native CSS Scroll-Driven Timelines**:
  - Header bottom `2px` progress filament uses `animation-timeline: scroll(root)` (`scaleX(0)` to `scaleX(1)`).
  - Below-the-fold sections use `animation-timeline: view()` with `animation-range: entry 0% entry 18%` so tall sections settle at `100%` opacity without stalling.
- **Native smooth `<details>` disclosures**: FAQ and mobile outline accordions use `interpolate-size: allow-keywords` on `:root` to animate `::details-content` height cleanly without JavaScript height measurement.

## 6. Component & Page Architecture Patterns

### Marketing & Conversion Surfaces (`/`, `/pricing`, `/showcase`, `/tools/*`)

- Full-bleed `.hero-band` merges seamlessly under the sticky `SiteHeader` (`-mt-16 pt-28` or `pt-32`), which starts transparent at `scrollY = 0` and transitions into a frosted `backdrop-blur-xl` bar once scrolled.
- Highlighted pricing tiers use a warm brass hairline ring (`border-coral-500/45 ring-1 ring-coral-500/25`) and a `"Most popular"` brass pill badge rather than heavy colored card fills.

### Authentication Surfaces (`/login`, `/signup`, `/forgot-password`, `/reset-password`)

- Minimal top bar with `BrandMark` on the left, contextual account switch link plus `ThemeToggle` on the right.
- Desktop two-column split on `/login` and `/signup`: concise product value proposition with brass indicator dots on the left, frosted `.glass-surface` form card (`max-w-[400px]`) on the right. Hydration guards keep submit buttons disabled until client scripts attach so credentials never leak into URL query strings.

### Authenticated Product Workbench (`AppShell`: `/dashboard`, `/playground`, `/settings`, `/admin`)

- Left desktop rail (`240px`, fixed `#09090b` / `#050506` obsidian) mirrors the homepage `HeroWorkbenchStage` preview: active route displays a subtle translucent pill (`bg-white/10 ring-1 ring-white/10`) and a `6px` warm brass indicator dot (`bg-coral-500`).
- Sticky frosted topbar (`h-15`) houses the current view title on the left and circular `ThemeToggle`, `NotificationBell`, and `AccountMenu` pills on the right.
- KPI tiles, usage sparklines, credit ledgers, R2 file tables, and AI task cards use `rounded-[20px]` to `rounded-[22px]` surfaces with `tabular-nums` alignment.

### Astro Content & GEO Guidebook (`apps/content`)

- Shares the exact Sextant geometric SVG emblem, `Alabaster Ceramic` / `Pure Obsidian Glass` token ramps, `Plus Jakarta Sans` + `Instrument Serif` typography, circular `ThemeToggle`, and `2px` header scroll-progress bar.
- Long-form guide articles prioritize effortless reading: `700px` measure, `17px` body size, `1.85` line-height, sticky right-hand `"On this page"` outline on desktop, collapsible outline on mobile, fixed `#0c0c0e` code blocks, warm brass source citations, and Pagefind UI tokens mapped directly to the active theme variables.

## 7. Self-Hosted WOFF2 Typography & Automated CI Guard

- **Zero third-party font network calls**: Both `apps/saas/public/fonts/` and `apps/content/public/fonts/` serve subsetted Latin `.woff2` font binaries (`plus-jakarta-sans-latin-{400,400-italic,700}.woff2`, `editorial-serif-latin-{400,400-italic}.woff2`, and `mono-latin-400.woff2`) alongside `OFL.txt` upstream notices. Both applications preload `/fonts/plus-jakarta-sans-latin-400.woff2` (`font-display: swap`) and make zero requests to `fonts.googleapis.com` or `fonts.gstatic.com`.
- **Downstream product parity (`ProductHome`)**: Projects scaffolded via `pnpm create sextant` (`isTemplateSite = false`) inherit the full `Alabaster Ceramic` + `Pure Obsidian Glass` atmospheric hero, capability-aware interactive stage preview, sculpted Bento grid, optional waitlist capture, and footer social navigation in `apps/saas/src/components/product-home.tsx`.
- **Automated token & regression check (`pnpm check:design`)**: `scripts/check-design-tokens.mjs` (and its Vitest suite `scripts/check-design-tokens.test.ts`) verifies canonical tokens across `DESIGN.md`, `apps/saas/src/styles.css`, and `apps/content/src/styles/global.css`, confirms all self-hosted WOFF2 assets and `OFL.txt` notices are present, and blocks regressions (`transition-all`, legacy `#574bd9`/`#6d64f0`/`#f0eff6` hexes, bluish/purple Tailwind classes, and external Google Fonts links).

## 8. Functional Loop Closure & Transactional Surfaces

- **Transactional Email Shell (`@sextant/email/templates/layout.ts`)**: All eight transactional templates (`welcome`, `verification`, `password-reset`, `magic-link`, `otp`, `receipt`, `invoice`, and `team-invite`) share an image-free `Alabaster Ceramic` card layout (`#fafaf9` outer canvas, `#ffffff` inner `22px` card, `#c26d1f` brass header indicator, `#09090b` pill CTAs, and escaped fallback URLs) with full HTML-entity escaping and zero external `<img>` dependencies.
- **Passwordless & Social Account Ergonomics (`/login`, `ProfileTab`)**: `/login` pairs password authentication with a segmented `"Password"` / `"Email link"` switcher backed by Better Auth's `magicLink` plugin and durable outbox delivery. In `/settings`, `ProfileTab` inspects `authClient.listAccounts()` to adapt password/deletion guidance for OAuth or passwordless accounts and exposes an instant toggle for `/api/analytics/preferences` synchronized with the live browser analytics controller.
- **Browser-Native 720p60 Video Intro Studio (`/tools/video-intro`)**: Renders animated `1280×720` title cards (`Pure Obsidian`, `Alabaster Ceramic`, and `Smoked Brass` palettes with 60-degree Sextant arcs or instrument grids) on an HTML5 `<canvas>` with real-time `MediaRecorder` WebM/MP4 video export and high-resolution Poster PNG capture—zero server uploads or credits required.
- **Operator Recovery, Self-Serve Unsubscribe & Route Fallbacks**: `/admin` exposes `NewsletterSyncPanel` (`GET /api/admin/newsletter`, `POST /api/admin/newsletter/:id/retry`) and `StorageMaintenancePanel` (`POST /api/admin/storage/cleanup`) alongside `PaymentAlertPanel`; `Newsletter.astro` and `/waitlist` provide self-serve `/api/newsletter/unsubscribe` flows; `/playground` supports task-type filtering, text search, and terminal task removal (`DELETE /api/ai/tasks/:id`); and `apps/saas/src/router.tsx` mounts branded `NotFoundFallback` and `ErrorFallback` boundaries.

## 9. Multi-Turn Streaming AI, Multi-Provider Commerce & Multi-Locale UX

- **Multi-Turn SSE Chat Choreography (`StreamingChatPanel`)**: Pairs conversational user/assistant message bubbles (`rounded-2xl`, `bg-ink-1 text-page` for user turns, `bg-panel border-border` for assistant turns) with a live pulsing `Maritime Brass` cursor (`bg-coral-500`) during SSE token arrival, `AbortController` stop controls, and instant credit-pill synchronization on settlement.
- **Locale Switcher & Self-Hosted Latin Coverage (`LocaleSwitcher`)**: Compact frosted glass pill (`Globe` icon in `Maritime Brass` + `EN` / `ES` / `FR` monospace code) placed adjacent to `ThemeToggle` in `SiteHeader` and `AppShell`. All built-in locales (`English`, `Espanol`, `Francais`) render natively using the self-hosted Latin WOFF2 font subsets with zero external network requests.
- **Composable Marketing Proof & Preset Blocks (`marketing-blocks.tsx`)**: Ships `IntegrationEcosystemStrip`, `PresetLaunchMatrix` (copyable dark `#0c0c0e` CLI command wells for `free-tool`, `subscription-saas`, and `ai-credit`), and `EngineeringProofGrid` (verifiable production audit cards ready for customer testimonials).

## 10. Admin Console, Governance Surfaces & Credit Lots Visualization

- **Non-Inverting Obsidian Admin Rail (`#09090b` / `#050506`)**: `AdminShell` anchors its desktop navigation rail in deep `#09090b` obsidian with `#050506` recessed footer surfaces, `border-white/10` hairline dividers, translucent active pills (`bg-white/10`), and `6px` `Maritime Brass` active indicators across both light and dark modes while preserving WCAG AA (`>= 4.5:1`) contrast. A sticky frosted topbar hosts the `cmdk` section finder (`Ctrl/Cmd+K`), theme toggle, and `AdminShell`-scoped `sonner` toast region so public and member live-region contracts stay isolated.
- **Structured `DataTable` & Faceted Filters**: Built on headless `@tanstack/react-table` inside concentric `22px` outer cards and `16px` recessed header wells (`bg-panel-2`), using `tabular-nums` alignment for identifiers, amounts, credit counts, and timestamps, pill-shaped status/kind facet filters (`rounded-full`), horizontal-scroll-safe wrappers (`min-w-0` / `overflow-x-auto` guaranteeing zero document horizontal overflow down to `390px`), slide-over Radix `Sheet` inspectors, and Radix `AlertDialog` confirmation gates for destructive revocations.
- **Zero-Dependency Custom SVG Telemetry Charts**: Overview charts (`AreaSparkline`, `GroupedBarChart`, and `HorizontalSegmentedBar`) render directly as semantic, responsive React `<svg>` instruments mapped to `Maritime Brass` (`#c26d1f` / `#e8a855`) and semantic status tokens (`up`, `down`, `warn`, muted ink) with `tabular-nums` legends and accessible labels — requiring zero third-party charting bundles.
- **Fixed `#0c0c0e` `TriModeCodeWell`, Approval Payload & Audit Diff Wells**: Operator parity snippets (`REST` / `CLI` / `MCP` tabs in `TriModeCodeWell`), L3 approval payload inspectors (`approval-payload`), one-time secret reveals (`sk_admin_*`, `SXT-*`), and side-by-side `Before state` / `After state` audit diff panels (`audit-diff-well`) remain permanently set on `#0c0c0e` obsidian wells (`#e4e4e7` ink, `border-white/10`) in both light and dark themes.
- **FIFO Credit Lots & Redemption Surfaces**: Member-facing `CreditLotsCard` (on `/dashboard` and `/settings?tab=usage`) displays active credit lots in exact FIFO deduction order (earliest expiration first, perpetual lots last) with proportional remaining-capacity bars (`Maritime Brass` for active grants, `warn` for expiring lots), `tabular-nums` `remaining / initial` readouts, and source badges, paired with `RedeemCodeCard`'s uppercase code entry, `redeem-success` confirmation callout, and recent campaign receipts.
