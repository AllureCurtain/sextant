---
title: "Building a SaaS on Cloudflare Workers"
date: "2026-11-10"
excerpt: "What we learned wiring auth, billing, and file storage into a serverless edge runtime — and where the sharp edges are."
author: "Sextant Team"
slug: "building-on-workers"
tags: ["engineering", "cloudflare"]
---

Sextant combines an Astro content site and a TanStack Start/Hono application on separate Cloudflare Workers. This sample engineering note describes the template's implementation; replace it with your own product experience before launch.

## Bindings and data

D1 is the default database. A typed store also supports PostgreSQL, with Hyperdrive for hosted connections. Both adapters implement the same account, payment, credit and file contracts, with separate migrations and regression suites. Changing the provider does not move existing data.

R2 stores private files and generated media. The application validates and buffers bounded uploads, records file metadata and reserves quota atomically. Downloads check ownership. Failed writes and deletion interruptions have recovery paths; they are not assumed to succeed because a request was accepted.

Better Auth manages credentials, optional Google/GitHub sign-in, sessions, verification and password recovery. Application authorization still checks account state and operation ownership.

## Runtime assumptions to check

The Worker configuration enables Node compatibility. Availability depends on the runtime, compatibility date and enabled flags; a development build alone does not establish hosted support. Verify the specific API your dependency needs. Do not assume that every Node built-in is absent, or that every Node package works unchanged.

Queues process durable email, AI and notification work. Cron can recover due jobs and interrupted state. They require account capacity and correct bindings. Durable state and idempotency protect against repeated delivery; an uncertain external email or webhook outcome still requires reconciliation.

Credit and payment correctness comes from database transactions, guarded writes and deduplication. It must not depend on a KV cache or a general assumption about replica consistency. Both database implementations are tested for repeated and concurrent business operations.

## Deployment evidence has a scope

Local fixtures verify contracts. Hosted checks establish behavior only for the recorded revision, provider, configuration and workload. The repository's acceptance documents distinguish these cases, including measured restore checks and real email receipt.

Choose your runtime and providers around the workload you intend to run. Configure and measure their quotas, costs and failure behavior; this sample does not promise a universal latency, throughput or free hosting budget.
