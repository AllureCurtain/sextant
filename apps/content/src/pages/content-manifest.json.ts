import type { APIRoute } from "astro";
import { legacyQuestionRedirects } from "../lib/legacy-redirects";
import { inventory } from "../lib/publication-source";
import { allPages, NO_INDEX, SITE } from "../lib/geo";

/** Public content only; unpublished titles, bodies and provider keys never appear. */
export const GET: APIRoute = () =>
  Response.json({
    version: 1,
    origin: SITE,
    noIndex: NO_INDEX,
    pages: allPages().map(({ path, updated }) => ({ path, updated })),
    redirects: [...inventory.redirects, ...legacyQuestionRedirects()],
  });
