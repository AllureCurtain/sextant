# Homepage feature-label contrast

Issue #211. The November 29, 2026 mobile PageSpeed run on the production homepage
reported Accessibility 96 and identified the four authentication/database badges
and the billing helper as insufficient-contrast text. The observed light-theme
foreground was `#78716c`, over `#f5f4f2` panels.

Only these elements now use the existing `ink-2` token: `#44403c` in light mode
and `#d6d3d1` in dark mode. Text, dimensions and the global token definitions are
unchanged. A local real-browser check observed all five labels at 9.35:1 in light
mode and 12.35:1 in dark mode, exceeding 4.5:1. Formatting, lint, import boundaries,
workspace type checks, all 476 unit tests and the SaaS production build passed.
Lint retained two existing warnings. Current-head PR CI and deployed verification
remain required before acceptance. No search-ranking or full accessibility-compliance
claim follows.
