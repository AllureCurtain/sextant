---
name: Sextant Design System
slug: sextant-alabaster-charcoal
version: 2.0.0
theme_modes:
  - light
  - dark
registers:
  - brand
  - console
storage_key: sextant-theme
tokens:
  typography:
    font_sans: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    font_display: '"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
    font_editorial: '"Instrument Serif", Georgia, serif'
    font_mono: '"Sextant Mono", ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace'
    tracking_display: "-0.035em"
    tracking_editorial: "-0.015em"
    numeric_variant: "tabular-nums"
  colors:
    light:
      name: Alabaster Ceramic
      canvas: "#fafaf9"
      panel: "#ffffff"
      panel_inset: "#f2f2f0"
      console_canvas: "#f4f4f2"
      console_island: "#ffffff"
      console_nav_active_bg: "#18181b"
      console_nav_active_fg: "#ffffff"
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
      status_auto: "#2f6f4e"
      status_needs: "#c26d1f"
    dark:
      name: Smoked Charcoal
      canvas: "#09090b"
      panel: "#111114"
      panel_inset: "#19191d"
      console_canvas: "#0d0d10"
      console_island: "#141418"
      console_nav_active_bg: "rgba(255, 255, 255, 0.12)"
      console_nav_active_fg: "#ffffff"
      glass_surface: "rgba(17, 17, 20, 0.84)"
      glass_pill: "rgba(25, 25, 29, 0.82)"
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
      status_auto: "#63b98c"
      status_needs: "#e8a855"
  radii:
    brand_banner: "32px"
    brand_stage: "28px"
    brand_feature_card: "26px"
    brand_card: "22px"
    console_island: "16px"
    console_card: "12px"
    console_control: "8px"
    console_badge: "6px"
    pill: "9999px"
  motion:
    spring_fallback: "cubic-bezier(0.22, 1, 0.36, 1)"
    reveal_duration: "650ms"
    micro_duration: "200ms"
    view_transition_duration: "550ms"
---

# Sextant Design System

Sextant pairs an independent **TanStack Start + Hono SaaS Worker** (`apps/saas`) with a static-edge **Astro SEO and GEO Guidebook Worker** (`apps/content`). Version `2.0.0` establishes Sextant's **Dual-Register Architecture (Brand vs Console)**—sharing one cohesive palette rooted in **precision navigational instruments** (warm **Alabaster Ceramic** `#fafaf9` in daylight, **Smoked Charcoal** `#09090b` at night, and a single restrained **Maritime Brass** signal hue) while giving public editorial surfaces and dense authenticated consoles distinct spatial, typographic, and geometric discipline.

This document is the single source of truth for human contributors, coding agents, and automated design-system verification (`pnpm check:design`).

## 1. Visual Philosophy & Dual-Register Architecture

Sextant targets engineers evaluating production TypeScript and Cloudflare Workers infrastructure. Every screen must communicate precision, honesty, and tactile craft within three seconds—without forcing marketing theatrics into daily operational tools.

### Dual-Register Architecture (Brand vs Console)

1. **Brand / Editorial Register** (`/`, `/pricing`, `/showcase`, `/tools/*`, `/about`, `apps/content` guides, `/blog`, and lightweight `/login` & `/signup`):
   - **Surfaces**: Light mode uses Alabaster Ceramic `#fafaf9` canvas, `#ffffff` ceramic panel, and `#f2f2f0` inset; dark mode uses Smoked Charcoal `#09090b` canvas (replacing harsh pure `#000000`), `#111114` panel, and `#19191d` inset.
   - **Expression**: Pairs `Plus Jakarta Sans` display headings with `Instrument Serif` italic contrast accents, generous architectural radii (`20px–28px`), pill-shaped primary triggers, and selective `.glass-surface` elevation on hero stages and floating overlays.
2. **Console / Product Register** (`/admin/*`, `/dashboard`, `/settings`, `/playground`, `/docs/api`):
   - **Canvas & Island architecture**: Navigation rails and top chrome sit directly on a soft neutral console canvas (`#f4f4f2` light / `#0d0d10` dark) with no harsh full-height divider; main workspace content floats inside a crisp elevated island (`#ffffff` light / `#141418` dark, `rounded-2xl` / `16px`, hairline `ring-1`). Light mode never forces a pure-black `#09090b` sidebar; active navigation uses a single high-contrast solid charcoal block (`#18181b` with white text in light mode; `bg-white/12 text-white` in dark mode).
   - **Instrument density & restraint**: Zero `Instrument Serif` or ALL-CAPS magazine kickers, zero `backdrop-blur` glassmorphism or heavy drop shadows on console cards, compact `20px` semibold page headings, pure `Plus Jakarta Sans` + `Sextant Mono` (`tabular-nums`), stepped-down tool radii (`16px` / `12px` / `8px` / `6px`), and compact control heights (`h-7` / `h-8` / `h-9`).

### Anti-Generic Guardrails

- **Material honesty over neon washes**: Never use purple, indigo, violet, or cyan-blue "AI aurora" radial gradients. Smoked Charcoal (`#09090b`, `#111114`, `#141418`) and Alabaster Ceramic (`#fafaf9`, `#f4f4f2`, `#ffffff`) rely on crisp hairline rings and subtle `1px` top specular rims on brand stages.
- **One restrained partner hue + governance salience**: Monochrome ink carries primary actions (`#09090b` / `#18181b` in light mode, `#fafafa` in dark mode). Color is reserved for **Maritime Brass** (`#c26d1f` light / `#e8a855` dark) on active instruments, focal arcs, and human-approval gates (`--color-needs`), while routine autonomous agent completions recede quietly via low-saturation `--color-auto`.
- **Show working primitives, never empty claims**: Replace generic three-column icon blurbs and decorative four-column hero stat strips with interactive product stages—live preset switchers, integer credit ledger simulations, dual-Worker Bezier conduits, and radial R2 quota gauges.
- **No pre-heading sparkle pills on marketing heroes**: Marketing and authentication heroes open directly with a sculptural display headline. Never place ALL-CAPS capsule badges or emoji kickers above primary marketing `<h1>` headings.
- **Seamless cross-Worker continuity**: Navigating between `apps/saas` (`sextant.*`) and `apps/content` (`guides.sextant.*`) feels like moving between rooms of the same architectural space—sharing the Sextant 60-degree arc emblem, self-hosted WOFF2 typography, and theme preference (`sextant-theme`) while keeping runtime code strictly decoupled.

## 2. Color System & Dual-Theme Architecture

Theme state is controlled via the `.dark` class on `<html>` and persisted in `localStorage` under `sextant-theme` across both applications, with `<meta name="color-scheme" content="light dark" />` enabled on every document.

| Semantic Role          | Light (`Alabaster Ceramic`) | Dark (`Smoked Charcoal`)     | Register & Usage                                                       |
| :--------------------- | :-------------------------- | :--------------------------- | :--------------------------------------------------------------------- |
| Brand Canvas           | `#fafaf9`                   | `#09090b`                    | Marketing, guides, blog, and auth `<html>` / `<body>` canvas           |
| Brand Elevated Panel   | `#ffffff`                   | `#111114`                    | Brand feature cards, pricing tiers, dropdowns, modals                  |
| Brand Inset Well       | `#f2f2f0`                   | `#19191d`                    | Brand segmented wells, subtle chips, recessed callouts                 |
| Console Canvas         | `#f4f4f2`                   | `#0d0d10`                    | Console outer canvas hosting navigation rail and top chrome directly   |
| Console Content Island | `#ffffff`                   | `#141418`                    | Crisp `rounded-2xl` (`16px`) elevated main workspace island (`ring-1`) |
| Console Active Nav     | `#18181b` bg / `#ffffff` fg | `bg-white/12` / `#ffffff` fg | High-contrast solid active nav block (no forced dark rail in light)    |
| Frosted Glass (Brand)  | `rgba(255, 255, 255, 0.84)` | `rgba(17, 17, 20, 0.84)`     | `.glass-surface` selectively on brand hero stages & floating overlays  |
| Hairline Border        | `rgba(9, 9, 11, 0.08)`      | `rgba(255, 255, 255, 0.09)`  | Default structural card, island `ring-1`, and divider borders          |
| Strong Border          | `rgba(9, 9, 11, 0.16)`      | `rgba(255, 255, 255, 0.18)`  | Form inputs, outline buttons, active focus rings                       |
| Primary Ink            | `#09090b`                   | `#fafafa`                    | Headings, primary values, active table cells                           |
| Secondary Ink          | `#44444a`                   | `#b4b4bb`                    | Body prose, table descriptions, list items                             |
| Muted Ink              | `#686870`                   | `#84848d`                    | Timestamps, metadata, helper captions (WCAG AA `>= 4.5:1`)             |
| Primary CTA            | `#09090b` bg / `#fafafa` fg | `#fafafa` bg / `#050506` fg  | High-contrast monochrome primary action                                |
| Maritime Brass         | `#c26d1f` (`#9f5414` hover) | `#e8a855` (`#f2be76` hover)  | Instrument accents, focal arcs, editorial emphasis                     |
| Governance Auto        | `#2f6f4e` (`--color-auto`)  | `#63b98c` (`--color-auto`)   | Low-saturation calm green/neutral for autonomous agent completions     |
| Governance Needs Human | `#c26d1f` (`--color-needs`) | `#e8a855` (`--color-needs`)  | High-salience Maritime Brass for pending human approvals (L3 gates)    |
| Fixed Dark Code Well   | `#0c0c0e` bg / `#e4e4e7` fg | `#0c0c0e` bg / `#e4e4e7` fg  | Non-inverting `<pre>`, `TriModeCodeWell`, approval & audit diff wells  |

### Contrast & Non-Inversion Rules

1. **WCAG AA floor**: All body copy (`ink-2`) and metadata (`ink-3`) maintain at least `4.5:1` contrast against Brand canvases (`#fafaf9` / `#09090b`), Console canvases (`#f4f4f2` / `#0d0d10`), and Console islands (`#ffffff` / `#141418`).
2. **Theme-native console rails, non-inverting `#0c0c0e` code wells**: Console navigation rails adapt natively to light (`#f4f4f2`) and dark (`#0d0d10`) canvases rather than forcing a dark sidebar in daylight. Fixed non-inverting `#0c0c0e` obsidian surfaces (`#e4e4e7` ink, `border-white/10`) are strictly preserved for `<pre>` terminal snippets, `TriModeCodeWell`, `approval-payload`, `audit-diff-well`, and one-time secret reveals.

## 3. Typography & Numeric Discipline

Sextant loads self-hosted Latin WOFF2 subsets for `Plus Jakarta Sans`, `Instrument Serif`, and `Sextant Mono`, applying strict register rules between Brand and Console routes:

- **Display & UI Sans (`Plus Jakarta Sans`, weights 400–800)**:
  - **Brand Hero Display** (`h1` marketing): `clamp(2.85rem, 6.4vw, 5.4rem)`, weight `800`, line-height `0.98`, letter-spacing `-0.038em`.
  - **Brand Section & Guide Display** (`h1` guides/blog, `h2` marketing): `1.875rem–2.5rem` (`30px–40px`), weight `700`, line-height `1.12`, letter-spacing `-0.03em`.
  - **Console Page Headings** (`h1` in `/admin/*`, `/dashboard`, `/settings`, `/playground`, `/docs/api`): Compact `1.25rem` (`20px`), weight `600` (`font-semibold`), letter-spacing `-0.02em`, with zero magazine kickers or decorative pre-title capsules.
  - **Card & Group Headings** (`h2` / `h3` in consoles, `h3` in brand): `0.9375rem–1.125rem` (`15px–18px` in consoles; `17px–20px` in brand), weight `600`, letter-spacing `-0.015em`.
  - **Body Copy**: `0.875rem–0.9375rem` (`14px–15px`) in dense consoles; `0.9375rem–1.0625rem` (`15px–17px`) in Brand SaaS pages; `17px` with `1.85` line-height in long-form Astro guides.
- **Editorial Contrast Accent (`Instrument Serif`, 400 italic — Brand Register Only)**:
  - Reserved exclusively for short 2–4 word contrast phrases inside Brand / Editorial display headings (for example, _"Publish your content."_, _"one clean boundary"_, _"not a tutorial"_). **Never** use `Instrument Serif` or editorial kickers inside Console / Product surfaces (`/admin/*`, `/dashboard`, `/settings`, `/playground`, `/docs/api`), paragraphs, navigation, or form labels.
- **Technical & Financial Monospace (`Sextant Mono` / `--font-mono` + `tabular-nums`)**:
  - Mandatory for all numeric, currency (`$19.00`), integer credit (`1,240 cr`), R2 byte/gigabyte quota, timestamp, identifier, CLI command, API key prefix (`sk_live_…`, `sk_admin_…`), redemption code (`SXT-*`), and commit hash columns so live updates and table scans never jitter horizontally.

## 4. Geometry, Radii & Surface Elevation

Sextant calibrates corner radii, elevation, and control heights to the active register—pairing sculptural outer stages on Brand surfaces with crisp, low-glare tool precision inside Consoles.

### Brand / Editorial Geometry (`20px–32px` + Selective Glass)

| Brand Surface Tier     | Radius                    | Elevation & Border Treatment                                                       |
| :--------------------- | :------------------------ | :--------------------------------------------------------------------------------- |
| Closing Band           | `32px` (`rounded-[32px]`) | `.hero-band` + `.glass-surface`, subtle overhead neutral/brass radial glow         |
| Hero Workbench Stage   | `28px` (`rounded-[28px]`) | `.glass-surface` selectively on hero stages & floating overlays, `1px` specular    |
| Bento / Feature Card   | `20px–28px`               | `bg-panel` (`#ffffff` / `#111114`) or `.glass-surface`, `1px` hairline border      |
| Brand Inputs & Selects | `12px` (`rounded-xl`)     | `h-10`, `border-border-strong`, `focus-visible` brass ring (`coral-500/20`)        |
| Brand CTAs & Pills     | `9999px` (`rounded-full`) | Tactile pill geometry for marketing hero actions, pricing toggles, and filter tags |

### Console / Product Geometry (`6px–16px` + Hairline Rings, Zero Glass)

Console cards and controls **never** use `backdrop-blur` glassmorphism or heavy drop shadows; depth comes from canvas-to-island luminance contrast, `1px` hairline `ring-1` borders, and subtle `shadow-xs`.

| Console Surface / Control | Radius / Height           | Elevation & Sizing Discipline                                                      |
| :------------------------ | :------------------------ | :--------------------------------------------------------------------------------- |
| Workspace Content Island  | `16px` (`rounded-2xl`)    | `#ffffff` (light) / `#141418` (dark) floating on `#f4f4f2` / `#0d0d10`, `ring-1`   |
| Console Card / Group      | `12px` (`rounded-xl`)     | Hairline `ring-1` / `border`, subtle `shadow-xs`, `SettingsGroup` & KPI containers |
| Buttons, Inputs & Tracks  | `8px` (`rounded-lg`)      | Buttons `h-8` (`32px`) / `h-9` (`36px`); inputs `h-9` (`h-8` toolbar)              |
| Compact Badges & Actions  | `6px` (`rounded-md`)      | Dense inline buttons `h-7` (`28px`), status badges, keyboard shortcut caps         |
| Table Rows                | `40px–44px` height        | Hairline horizontal dividers, `tabular-nums` numeric columns, hover tint           |
| Status Dots & Count Pills | `9999px` (`rounded-full`) | `rounded-full` reserved strictly for `6px–8px` status dots and rare count pills    |

## 5. Motion & Interactive Choreography

All spatial and looping animations are strictly opt-in under `@media (prefers-reduced-motion: no-preference)`. Users with reduced-motion preferences experience instant, distraction-free state changes.

- **Explicit property transitions only**: Never use `transition: all` or Tailwind's `transition-all`. Declare exact animated properties (`transition-[transform,opacity,background-color,border-color,box-shadow]`) to keep animations compositor-friendly and prevent layout thrashing.
- **Physics spring easing (`--ease-spring`)**: Uses CSS `linear(...)` spring interpolation where supported (falling back to `cubic-bezier(0.22, 1, 0.36, 1)`) for sliding segmented controls (`Subscriptions` / `AI Credits` / `Free Tool`, `D1` / `PostgreSQL`), row insertions, and checkmark pops.
- **Circular View Transitions theme reveal**: Clicking `ThemeToggle` in either `apps/saas` or `apps/content` records the button's viewport coordinates (`--vt-x`, `--vt-y`) and expands `::view-transition-new(root)` via `clip-path: circle(0px -> 150vmax)`.
- **Native CSS Scroll-Driven Timelines**:
  - Header bottom `2px` progress filament uses `animation-timeline: scroll(root)` (`scaleX(0)` to `scaleX(1)`).
  - Below-the-fold Brand sections use `animation-timeline: view()` with `animation-range: entry 0% entry 18%` so tall sections settle at `100%` opacity without stalling.
- **Native smooth `<details>` disclosures**: FAQ and mobile outline accordions use `interpolate-size: allow-keywords` on `:root` to animate `::details-content` height cleanly without JavaScript height measurement.

## 6. Component & Page Architecture Patterns

### Marketing & Editorial Brand Surfaces (`/`, `/pricing`, `/showcase`, `/tools/*`, `/about`, `/blog`)

- Full-bleed `.hero-band` (`#fafaf9` light / `#09090b` dark) merges seamlessly under the sticky `SiteHeader` (`-mt-16 pt-28` or `pt-32`), which starts transparent at `scrollY = 0` and transitions into a frosted `backdrop-blur-xl` bar once scrolled.
- Highlighted pricing tiers use a warm brass hairline ring (`border-coral-500/45 ring-1 ring-coral-500/25`) and a `"Most popular"` brass pill badge rather than heavy colored card fills.

### Authentication Surfaces (`/login`, `/signup`, `/forgot-password`, `/reset-password`)

- Lightweight Brand Register layout: minimal top bar with `BrandMark` on the left, contextual account switch link plus `ThemeToggle` on the right.
- Desktop two-column split on `/login` and `/signup`: concise product value proposition with brass indicator dots on the left, `.glass-surface` form card (`max-w-[400px]`, `#ffffff` / `#111114` backing) on the right. Hydration guards keep submit buttons disabled until client scripts attach so credentials never leak into URL query strings.

### Console & API Explorer Surfaces (`AppShell` & `AdminShell`: `/dashboard`, `/playground`, `/settings`, `/admin/*`, `/docs/api`)

- **Canvas & Island shell**: Left desktop navigation rail (`224px–240px`) and compact top chrome sit directly on the neutral console canvas (`#f4f4f2` light / `#0d0d10` dark) with zero full-height border line. The active view renders inside a crisp floating island (`#ffffff` light / `#141418` dark, `rounded-2xl`, hairline `ring-1`).
- **Active nav block**: Active route uses a single solid high-contrast block (`#18181b` background with `#ffffff` text in light mode; `bg-white/12 text-white` in dark mode) with `8px` (`rounded-lg`) corners—eliminating legacy forced-black light-mode sidebars.
- **Compact headers & controls**: Console views open with a `20px` semibold `Plus Jakarta Sans` heading and inline `h-8` (`32px`) / `h-9` (`36px`) action buttons (`rounded-lg`).
- **Grouped settings ergonomics (`/settings`, `/admin/settings`)**: Forms are capped at `max-w-3xl` and structured with grouped elevated cards (`SettingsGroup`, `SettingsRow`, `SettingsDisclosure`, and sticky/inline `SettingsCommitBar`) using `12px` card radii, `h-9` inputs, and hairline dividers.

### Astro Content & GEO Guidebook (`apps/content`)

- Operates in the **Brand / Editorial Register**, sharing the Sextant geometric SVG emblem, `Alabaster Ceramic` (`#fafaf9`) / `Smoked Charcoal` (`#09090b`) token ramps, `Plus Jakarta Sans` + `Instrument Serif` typography, circular `ThemeToggle`, and `2px` header scroll-progress bar.
- Long-form guide articles prioritize effortless reading: `700px` measure, `17px` body size, `1.85` line-height, sticky right-hand `"On this page"` outline on desktop, collapsible outline on mobile, fixed `#0c0c0e` code blocks, warm brass source citations, and Pagefind UI tokens mapped directly to active theme variables.

## 7. Self-Hosted WOFF2 Typography & Automated CI Guard

- **Zero third-party font network calls**: Both `apps/saas/public/fonts/` and `apps/content/public/fonts/` serve subsetted Latin `.woff2` font binaries (`plus-jakarta-sans-latin-{400,400-italic,700}.woff2`, `editorial-serif-latin-{400,400-italic}.woff2`, and `mono-latin-400.woff2`) alongside `OFL.txt` upstream notices. Both applications preload `/fonts/plus-jakarta-sans-latin-400.woff2` (`font-display: swap`) and make zero requests to `fonts.googleapis.com` or `fonts.gstatic.com`.
- **Downstream product parity (`ProductHome`)**: Projects scaffolded via `pnpm create sextant` (`isTemplateSite = false`) inherit the full `Alabaster Ceramic` + `Smoked Charcoal` Brand Register hero, capability-aware interactive stage preview, sculpted Bento grid, optional waitlist capture, and footer social navigation in `apps/saas/src/components/product-home.tsx`.
- **Automated token & regression check (`pnpm check:design`)**: `scripts/check-design-tokens.mjs` (and its Vitest suite `scripts/check-design-tokens.test.ts`) verifies canonical Brand, Console, and governance tokens (`#fafaf9`, `#09090b`, `#f4f4f2`, `#0d0d10`, `#141418`, `#c26d1f`, `#e8a855`, `#0c0c0e`, `--color-auto`, `--color-needs`) across `DESIGN.md`, `apps/saas/src/styles.css`, and `apps/content/src/styles/global.css`, confirms all self-hosted WOFF2 assets and `OFL.txt` notices are present, and blocks regressions (`transition-all`, legacy `#574bd9`/`#6d64f0`/`#f0eff6` hexes, bluish/purple Tailwind classes, and external Google Fonts links).

## 8. Functional Loop Closure & Transactional Surfaces

- **Transactional Email Shell (`@sextant/email/templates/layout.ts`)**: All eight transactional templates (`welcome`, `verification`, `password-reset`, `magic-link`, `otp`, `receipt`, `invoice`, and `team-invite`) share an image-free `Alabaster Ceramic` card layout (`#fafaf9` outer canvas, `#ffffff` inner `22px` card, `#c26d1f` brass header indicator, `#09090b` pill CTAs, and escaped fallback URLs) with full HTML-entity escaping and zero external `<img>` dependencies.
- **Passwordless & Social Account Ergonomics (`/login`, `ProfileTab`)**: `/login` pairs password authentication with a segmented `"Password"` / `"Email link"` switcher backed by Better Auth's `magicLink` plugin and durable outbox delivery. In `/settings`, `ProfileTab` inspects `authClient.listAccounts()` to adapt password/deletion guidance for OAuth or passwordless accounts and exposes an instant toggle for `/api/analytics/preferences` synchronized with the live browser analytics controller.
- **Browser-Native 720p60 Video Intro Studio (`/tools/video-intro`)**: Renders animated `1280×720` title cards (`Smoked Charcoal`, `Alabaster Ceramic`, and `Smoked Brass` palettes with 60-degree Sextant arcs or instrument grids) on an HTML5 `<canvas>` with real-time `MediaRecorder` WebM/MP4 video export and high-resolution Poster PNG capture—zero server uploads or credits required.
- **Operator Recovery, Self-Serve Unsubscribe & Route Fallbacks**: `/admin` exposes `NewsletterSyncPanel` (`GET /api/admin/newsletter`, `POST /api/admin/newsletter/:id/retry`) and `StorageMaintenancePanel` (`POST /api/admin/storage/cleanup`) alongside `PaymentAlertPanel`; `Newsletter.astro` and `/waitlist` provide self-serve `/api/newsletter/unsubscribe` flows; `/playground` supports task-type filtering, text search, and terminal task removal (`DELETE /api/ai/tasks/:id`); and `apps/saas/src/router.tsx` mounts branded `NotFoundFallback` and `ErrorFallback` boundaries.

## 9. Multi-Turn Streaming AI, Multi-Provider Commerce & Multi-Locale UX

- **Multi-Turn SSE Chat Choreography (`StreamingChatPanel`)**: Pairs conversational user/assistant message turns (`rounded-xl`, `bg-ink-1 text-page` for user turns, `bg-panel border-border` for assistant turns) with a live pulsing `Maritime Brass` cursor (`bg-coral-500`) during SSE token arrival, `AbortController` stop controls, and instant credit-readout synchronization on settlement.
- **Locale Switcher & Self-Hosted Latin Coverage (`LocaleSwitcher`)**: Compact theme-aware trigger (`Globe` icon in `Maritime Brass` + `EN` / `ES` / `FR` monospace code) placed adjacent to `ThemeToggle` in `SiteHeader` and console shells. All built-in locales (`English`, `Espanol`, `Francais`) render natively using the self-hosted Latin WOFF2 font subsets with zero external network requests.
- **Composable Marketing Proof & Preset Blocks (`marketing-blocks.tsx`)**: Ships `IntegrationEcosystemStrip`, `PresetLaunchMatrix` (copyable dark `#0c0c0e` CLI command wells for `free-tool`, `subscription-saas`, and `ai-credit`), and `EngineeringProofGrid` (verifiable production audit cards ready for customer testimonials).

## 10. Admin Console, Agent Governance & Credit Lots Visualization

- **Canvas & Island Admin Console (`AdminShell`)**: Unifies operator workflows under the Console Register—navigation rail and top chrome sit directly on `#f4f4f2` (light) / `#0d0d10` (dark) with no full-height divider, active nav items render as `#18181b` solid charcoal blocks with white text in light mode (`bg-white/12 text-white` in dark mode), and workspace views float inside the `#ffffff` / `#141418` `rounded-2xl` (`16px`) content island with hairline `ring-1`. Top chrome integrates the `cmdk` section finder (`Ctrl/Cmd+K`), `ThemeToggle`, and `AdminShell`-scoped `sonner` toast region so public and member live-region contracts stay isolated.
- **Agent Governance Semantic Salience (`--color-auto` vs `--color-needs`)**: Autonomous background agent executions and low-risk L1/L2 completions render with `--color-auto` (low-saturation calm green/neutral `#2f6f4e` light / `#63b98c` dark) so routine telemetry stays quiet. Pending L3 human approvals, policy escalations, and operator action badges render with `--color-needs` (high-salience Maritime Brass `#c26d1f` light / `#e8a855` dark) so items awaiting human judgment command immediate visual priority.
- **Structured `DataTable` & Compact Faceted Toolbars**: Built on headless `@tanstack/react-table` inside `12px` (`rounded-xl`) bordered cards (`ring-1`, `shadow-xs`, zero glassmorphism), featuring `40px–44px` row heights, `h-8` (`32px`) toolbar search and `8px` / `6px` facet controls (`rounded-full` reserved for `6px` status dots and rare count pills), `Sextant Mono` `tabular-nums` alignment for identifiers, currency amounts, credit counts, and timestamps, horizontal-scroll-safe wrappers (`min-w-0` / `overflow-x-auto` guaranteeing zero document overflow down to `390px`), slide-over Radix `Sheet` inspectors, and Radix `AlertDialog` confirmation gates for destructive revocations.
- **Zero-Dependency Custom SVG Telemetry Charts**: Overview charts (`AreaSparkline`, `GroupedBarChart`, and `HorizontalSegmentedBar`) render directly as semantic, responsive React `<svg>` instruments inside `12px` console cards mapped to `Maritime Brass` (`#c26d1f` / `#e8a855`), `--color-auto`, and semantic status tokens (`up`, `down`, `warn`, muted ink) with `tabular-nums` legends and accessible labels—requiring zero third-party charting bundles.
- **Fixed `#0c0c0e` `TriModeCodeWell`, Approval Payload & Audit Diff Wells**: Operator parity snippets (`REST` / `CLI` / `MCP` tabs in `TriModeCodeWell`), L3 approval payload inspectors (`approval-payload`), one-time secret reveals (`sk_admin_*`, `SXT-*`), and side-by-side `Before state` / `After state` audit diff panels (`audit-diff-well`) remain permanently anchored on `#0c0c0e` dark code wells (`#e4e4e7` ink, `border-white/10`) across both light and dark themes.
- **FIFO Credit Lots & Redemption Surfaces**: Member-facing `CreditLotsCard` (on `/dashboard` and `/settings?tab=usage`) renders inside `12px` console cards and displays active credit lots in exact FIFO deduction order (earliest expiration first, perpetual lots last) with proportional remaining-capacity bars (`Maritime Brass` for active grants, `warn` for expiring lots), `Sextant Mono` `tabular-nums` `remaining / initial` readouts, and `6px` (`rounded-md`) source badges, paired with `RedeemCodeCard`'s `h-9` uppercase code input, `redeem-success` confirmation callout, and recent campaign receipts.
