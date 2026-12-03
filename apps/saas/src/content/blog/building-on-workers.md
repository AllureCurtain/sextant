---
title: "Building a SaaS on Cloudflare Workers"
date: "2026-11-10"
excerpt: "Practical lessons from wiring Better Auth, Stripe billing, D1/PostgreSQL, and R2 storage into a Cloudflare Workers runtime."
author: "Sextant Team"
slug: "building-on-workers"
tags: ["engineering", "cloudflare"]
---

Running a full SaaS stack on Cloudflare Workers brings edge latency and low idle costs, along with a few sharp edges around connections, consistency, and background work. Sextant encodes concrete patterns for each layer.

## Databases and object storage

D1 is the default SQLite database for zero-ops starts, while PostgreSQL through Hyperdrive handles heavier relational workloads. Both adapters implement one typed `AppStore` contract in `apps/saas/src/server/data/contracts.ts`, verified by shared integration suites.

R2 stores private user uploads and generated media. Uploads validate MIME types and sizes before buffering, reserve per-user storage quota atomically, and enforce owner checks on every download or deletion.

Better Auth manages credentials, Google/GitHub OAuth, sessions, email verification, and password recovery. Server route handlers still enforce role, ban status, and resource ownership explicitly.

## Runtime boundaries and background queues

Workers enables `nodejs_compat` for ecosystem libraries, though production deployments should always verify package compatibility against `workerd` rather than assuming Node parity from Vite dev mode.

Cloudflare Queues handle durable transactional email, payment alerts, and long-running Workers AI jobs, paired with Cron-triggered recovery for interrupted tasks. Credit deductions and Stripe webhook settlements run inside database transactions with event-ID deduplication — never relying on eventual KV caches for money or entitlements.

Explore the implementation in [the documentation](/docs) or create a local workspace with `pnpm create sextant`.
