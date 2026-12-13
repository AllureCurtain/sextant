import type { ApiApp } from "../http-context";

/**
 * Dedicated extension mount point for your product's own domain APIs.
 *
 * Kept separate from built-in auth/billing/workspace route files so upstream
 * template updates (`pnpm project:update`) never conflict with your custom
 * business endpoints (`protectedUpdateReason` marks this file as project-owned).
 *
 * When adding a new endpoint here:
 * 1. Declare its method/path and Zod schemas in `src/server/api.ts` (`API_ROUTES`)
 *    so `api-parity.test.ts` verifies your route contract automatically.
 * 2. Use `requireActor(c.req.raw, { allowApiKey: true })` to support both browser
 *    sessions and `Authorization: Bearer sk_live_…` personal API keys, or
 *    `requireUser(c.req.raw)` for session-only browser mutations.
 */
export function registerCustomRoutes(_app: ApiApp) {
  // Mount your product-specific Hono routes here.
}
