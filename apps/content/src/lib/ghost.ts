import sanitizeHtml from "sanitize-html";
import { z } from "zod";
import { publicationSchema, siteOrigin, type Publication } from "./publication";

const postSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{8,100}$/),
  slug: z.string(),
  title: z.string(),
  html: z.string().max(250_000),
  excerpt: z.string().default(""),
  custom_excerpt: z.string().nullable().optional(),
  published_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
  url: z.url().refine((value) => {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.search && !u.hash;
  }),
  canonical_url: z.string().nullable().optional(),
  visibility: z.literal("public"),
  feature_image: z.string().nullable().optional(),
  feature_image_alt: z.string().nullable().optional(),
  primary_author: z.object({ name: z.string().min(1) }),
});
type Post = z.infer<typeof postSchema>;
export type GhostOverride = Partial<
  Pick<Publication, "type" | "sources" | "aliases" | "related" | "cta">
>;
export type GhostSettings = {
  url: string;
  key: string;
  allowEmpty: boolean;
  contentOrigin: string;
  testUrl?: string;
};

function envString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}

export function ghostSettings(env: Record<string, unknown>): GhostSettings | null {
  const source = envString(env.CONTENT_SOURCE, "local");
  if (source === "local") return null;
  if (!["ghost", "both"].includes(source))
    throw new Error("CONTENT_SOURCE must be local, ghost or both");
  const url = siteOrigin(envString(env.GHOST_URL), false);
  const key = envString(env.GHOST_CONTENT_API_KEY);
  if (!/^[a-f0-9]{20,100}$/i.test(key)) throw new Error("Configure a Ghost Content API key");
  let testUrl: string | undefined;
  const rawTestUrl = envString(env.GHOST_TEST_BASE_URL);
  if (rawTestUrl) {
    const local = new URL(rawTestUrl);
    if (
      env.SEXTANT_CONTENT_TEST !== "true" ||
      local.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(local.hostname) ||
      local.username ||
      local.password ||
      local.pathname !== "/" ||
      local.search ||
      local.hash
    )
      throw new Error("Invalid Ghost test origin");
    testUrl = local.origin;
  }
  return {
    url,
    key,
    allowEmpty: env.GHOST_ALLOW_EMPTY === "true",
    contentOrigin: siteOrigin(envString(env.PUBLIC_SITE_URL, "https://example.com")),
    testUrl,
  };
}

function safeUrl(value: string, base: string, images = false) {
  try {
    const url = new URL(value, base);
    if (url.username || url.password) return "";
    return url.protocol === "https:" || (!images && url.protocol === "mailto:") ? url.href : "";
  } catch {
    return "";
  }
}
export function sanitizeGhostHtml(html: string, base: string, links: Map<string, string>) {
  return sanitizeHtml(html, {
    allowedTags: [
      "p",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "ul",
      "ol",
      "li",
      "blockquote",
      "pre",
      "code",
      "strong",
      "em",
      "del",
      "table",
      "caption",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "a",
      "img",
      "hr",
      "br",
      "figure",
      "figcaption",
    ],
    allowedAttributes: {
      a: ["href", "title"],
      img: ["src", "alt", "width", "height", "loading", "referrerpolicy"],
      "*": ["id"],
    },
    allowedSchemes: ["https", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
    transformTags: {
      "*": (tagName, attribs) => {
        const clean = { ...attribs };
        if (clean.id) clean.id = /^[a-zA-Z0-9_-]{1,100}$/.test(clean.id) ? `ghost-${clean.id}` : "";
        if (tagName === "a" && clean.href) {
          if (/^#[a-zA-Z0-9_-]+$/.test(clean.href)) clean.href = `#ghost-${clean.href.slice(1)}`;
          else {
            const url = safeUrl(clean.href, base);
            clean.href = url;
            if (url.startsWith("https:")) {
              const parsed = new URL(url);
              const local = links.get(parsed.origin + parsed.pathname.replace(/\/$/, ""));
              if (local) clean.href = local + (parsed.hash ? `#ghost-${parsed.hash.slice(1)}` : "");
            }
          }
        }
        if (tagName === "img") {
          clean.src = safeUrl(clean.src || "", base, true);
          clean.loading = "lazy";
          clean.referrerpolicy = "no-referrer";
        }
        return { tagName: tagName === "h1" ? "h2" : tagName, attribs: clean };
      },
    },
  });
}

async function boundedJson(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Ghost response is empty");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4_000_000) throw new Error("Ghost page exceeds size limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    all.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(all)) as unknown;
}

/** Complete snapshots only. A partial response, timeout or malformed post aborts publication. */
export async function loadGhost(
  settings: GhostSettings,
  overrides: Record<string, GhostOverride> = {},
  fetcher: typeof fetch = fetch,
): Promise<Publication[]> {
  const posts: Post[] = [];
  let page = 1;
  let expectedTotal: number | undefined;
  const deadline = AbortSignal.timeout(30_000);
  while (true) {
    const url = new URL("/ghost/api/content/posts/", settings.testUrl ?? settings.url);
    url.search = new URLSearchParams({
      key: settings.key,
      limit: "100",
      page: String(page),
      include: "authors,tags",
      formats: "html",
      filter: "visibility:public",
      order: "id asc",
    }).toString();
    let raw: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetcher(url, {
          headers: { "Accept-Version": "v6.0" },
          redirect: "manual",
          signal: AbortSignal.any([deadline, AbortSignal.timeout(10_000)]),
        });
        if (!response.ok) throw new Error("Ghost request failed");
        raw = await boundedJson(response);
        break;
      } catch {
        if (attempt === 1 || deadline.aborted)
          throw new Error(
            `Ghost snapshot failed at page ${page}; existing deployment must remain active`,
          );
      }
    }
    const result = z
      .object({
        posts: z.array(postSchema).max(100),
        meta: z.object({
          pagination: z.object({
            page: z.number().int(),
            pages: z.number().int().nonnegative().max(100),
            total: z.number().int().nonnegative().max(10_000),
            next: z.number().int().nullable(),
          }),
        }),
      })
      .parse(raw);
    const pagination = result.meta.pagination;
    if (
      pagination.page !== page ||
      (expectedTotal !== undefined && expectedTotal !== pagination.total)
    )
      throw new Error("Ghost snapshot changed during pagination; rebuild");
    expectedTotal = pagination.total;
    posts.push(...result.posts);
    if (pagination.next === null) break;
    if (pagination.next !== page + 1 || page >= 100 || result.posts.length === 0)
      throw new Error("Invalid Ghost pagination");
    page++;
  }
  if (posts.length !== expectedTotal) throw new Error("Incomplete Ghost snapshot");
  if (!posts.length && !settings.allowEmpty)
    throw new Error(
      "Ghost returned no public posts; explicitly set GHOST_ALLOW_EMPTY=true for an intentional empty publication",
    );
  const links = new Map(
    posts.map((post) => [
      new URL(post.url).origin + new URL(post.url).pathname.replace(/\/$/, ""),
      `/guides/${post.slug}/`,
    ]),
  );
  return posts.map((post) => {
    const path = `/guides/${post.slug}`;
    if (
      post.canonical_url &&
      post.canonical_url.replace(/\/$/, "") !== settings.contentOrigin + path
    )
      throw new Error(`Ghost canonical conflicts with publication: ${post.id}`);
    const body = sanitizeGhostHtml(post.html, post.url, links);
    if (!sanitizeHtml(body, { allowedTags: [], allowedAttributes: {} }).trim())
      throw new Error(`Ghost post has no readable body: ${post.id}`);
    return publicationSchema.parse({
      id: `ghost-${post.id}`,
      slug: post.slug,
      title: post.title,
      description: (post.custom_excerpt || post.excerpt || post.title).slice(0, 300),
      type: "topic",
      status: "published",
      author: { name: post.primary_author.name, type: "Person" },
      published: post.published_at.slice(0, 10),
      updated: post.updated_at.slice(0, 10),
      sources: [{ title: "Publication source (Ghost)", url: safeUrl(post.url, settings.url) }],
      ...overrides[post.id],
      body,
      format: "html",
      ...(post.feature_image
        ? {
            image: safeUrl(post.feature_image, post.url, true),
            imageAlt: post.feature_image_alt ?? "",
          }
        : {}),
    });
  });
}
