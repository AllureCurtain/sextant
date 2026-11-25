---
title: "Why Sextant is two apps, not one"
date: "2026-11-05"
excerpt: "The content site and the SaaS app share a repo and some plumbing but deploy independently. That split is deliberate — here's why."
author: "Sextant Team"
slug: "why-two-apps"
tags: ["engineering", "architecture"]
---

Sextant keeps its content/GEO site and SaaS application in one repository with separate runtime boundaries. This sample architecture note explains that choice without making isolation or cost guarantees.

## The content application

`apps/content` uses Astro to generate keyword overview and Q&A pages, sitemap/robots metadata and a Pagefind search index. It does not import SaaS auth or billing code. Shared public configuration supplies branding and links to the application.

The bundled keyword set is demonstration content. Review claims, originality, internal links and usefulness before publishing a product's own pages. Page count alone does not establish search performance.

## The SaaS application

`apps/saas` uses TanStack Start and Hono. It owns accounts, Stripe billing, integer credits, private files, API keys and the authenticated playground. D1 is the default database; PostgreSQL is supported through the same application contracts. R2 stores private files and generated results.

The two apps deploy to different Workers, so their deployments and rollbacks can be performed separately. Shared configuration, dependencies, account quotas and links still create dependencies that should be checked before a release.

## Shared packages and release checks

The pnpm workspace shares public site configuration, email rendering, analytics, SEO helpers and deployment tooling. CI checks both applications and can deploy both from one pipeline. A change to a shared package can affect both apps even though they have separate Workers.

This layout gives editorial content and account-based features distinct places to evolve. It does not remove the need for cross-app navigation tests, deployment planning or provider cost review.
