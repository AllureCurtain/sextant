import type { APIRoute } from "astro";
import { canonical, NO_INDEX } from "../lib/geo";

const body = `User-agent: *
${NO_INDEX ? "Disallow: /" : "Allow: /"}

Sitemap: ${canonical("/sitemap.xml")}
`;

export const GET: APIRoute = () =>
  new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
