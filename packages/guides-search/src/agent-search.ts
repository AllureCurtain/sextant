export interface Bindings {
  GUIDE_ORIGIN?: string;
  GUIDES_SEARCH?: {
    search(input: {
      query: string;
      ai_search_options: { max_num_results: number };
    }): Promise<{ chunks: Array<{ text: string; score: number; item: { key: string } }> }>;
  };
  GUIDES_QUERY_LIMIT?: { limit(input: { key: string }): Promise<{ success: boolean }> };
}

export async function guideSearch(
  request: Request,
  origin: string | undefined,
  bindings: Bindings,
  fetchManifest: typeof fetch = fetch,
) {
  const url = new URL(request.url);
  if (
    url.origin !== origin ||
    url.pathname !== "/.well-known/search" ||
    !bindings.GUIDES_SEARCH ||
    !bindings.GUIDES_QUERY_LIMIT
  )
    return new Response(null, { status: 404 });
  if (!["GET", "QUERY"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, QUERY" } });
  let query = url.searchParams.get("q") ?? "";
  if (request.method === "QUERY") {
    const length = request.headers.get("content-length");
    if (!length || !/^\d+$/.test(length) || Number(length) > 2048)
      return new Response(null, { status: 413 });
    const body = await request.text();
    if (request.headers.get("content-type")?.split(";")[0] === "application/json") {
      try {
        const parsed = JSON.parse(body);
        query = typeof parsed?.q === "string" ? parsed.q : "";
      } catch {
        return new Response(null, { status: 400 });
      }
    } else query = body;
  }
  query = query.trim();
  if (!query || query.length > 500)
    return new Response("Supply a search question of 1 to 500 characters.", { status: 400 });
  try {
    const budget = await bindings.GUIDES_QUERY_LIMIT.limit({
      key: request.headers.get("CF-Connecting-IP") || "unknown",
    });
    if (!budget.success)
      return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
    const manifest = await fetchManifest(new Request(new URL("/content-manifest.json", origin)));
    if (!manifest.ok) return new Response(null, { status: 503 });
    const inventory = (await manifest.json()) as {
      origin: string;
      noIndex: boolean;
      pages: { path: string }[];
    };
    if (inventory.origin !== origin || inventory.noIndex)
      return new Response(null, { status: 404 });
    const published = new Set(
      inventory.pages
        .filter((p) => /^\/guides\/[a-z0-9-]+\/$/.test(p.path))
        .map((p) => origin + p.path),
    );
    const results = await bindings.GUIDES_SEARCH.search({
      query,
      ai_search_options: { max_num_results: 8 },
    });
    const sections = results.chunks
      .filter((c) => published.has(c.item.key))
      .map((c) => `Source: <${c.item.key}>\n\n${c.text}`);
    return new Response(sections.join("\n\n---\n\n") || "No matching public guide.", {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch {
    return new Response("Guide search is temporarily unavailable.", { status: 503 });
  }
}
