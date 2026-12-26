import { expect, it, vi } from "vitest";
import { ghostSettings, loadGhost, sanitizeGhostHtml } from "./ghost";
import { publicationInventory } from "./publication";
const settings = {
  url: "https://cms.example.org",
  key: "a".repeat(26),
  allowEmpty: false,
  contentOrigin: "https://content.example.org",
};
const post = (id = "0123456789abcdef01234567", slug = "remote-guide") => ({
  id,
  slug,
  title: "Remote guide",
  html: '<h2 id="steps">Useful steps</h2><p>A useful answer.</p>',
  excerpt: "A guide from the CMS",
  published_at: "2026-11-20T10:00:00.000Z",
  updated_at: "2026-11-21T10:00:00.000Z",
  url: `https://cms.example.org/${slug}/`,
  visibility: "public",
  primary_author: { name: "Example editor" },
  canonical_url: null,
});
const response = (posts: unknown[], page = 1, next: number | null = null, total = posts.length) =>
  Response.json({ posts, meta: { pagination: { page, pages: next ? 2 : page, total, next } } });
it("does not fetch in local mode and validates opt-in configuration", () => {
  expect(ghostSettings({})).toBeNull();
  expect(() =>
    ghostSettings({
      CONTENT_SOURCE: "ghost",
      GHOST_URL: "http://cms.example.org",
      GHOST_CONTENT_API_KEY: "a".repeat(26),
    }),
  ).toThrow();
});
it("paginates, maps metadata and rewrites known links without copying active content", async () => {
  const a = post();
  a.html +=
    '<script>alert(1)</script><iframe src="https://evil.org"></iframe><a href="javascript:alert(1)">bad</a><a href="/second/">Next</a><img src="/content/images/a.png" onerror="alert(1)">';
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response([a], 1, 2, 2))
    .mockResolvedValueOnce(response([post("0123456789abcdef01234568", "second")], 2, null, 2));
  const items = await loadGhost(settings, {}, fetcher);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(String(fetcher.mock.calls[1][0])).toContain("page=2");
  expect(items[0]).toMatchObject({
    id: `ghost-${a.id}`,
    author: { name: "Example editor" },
    published: "2026-11-20",
    format: "html",
  });
  expect(items[0].body).not.toMatch(/<script|iframe|javascript:|onerror/);
  expect(items[0].body).toContain('href="/guides/second/"');
  expect(items[0].body).toContain('src="https://cms.example.org/content/images/a.png"');
  expect(items[0].body).toContain('id="ghost-steps"');
});
it("fails closed on failed, incomplete, private, conflicting or unexpected empty snapshots", async () => {
  await expect(
    loadGhost(settings, {}, vi.fn().mockResolvedValue(new Response("", { status: 503 }))),
  ).rejects.toThrow("snapshot failed");
  await expect(
    loadGhost(settings, {}, vi.fn().mockResolvedValue(response([post()], 1, null, 2))),
  ).rejects.toThrow("Incomplete");
  await expect(loadGhost(settings, {}, vi.fn().mockResolvedValue(response([])))).rejects.toThrow(
    "no public posts",
  );
  await expect(
    loadGhost(
      settings,
      {},
      vi.fn().mockResolvedValue(response([{ ...post(), visibility: "paid" }])),
    ),
  ).rejects.toThrow();
  await expect(
    loadGhost(
      settings,
      {},
      vi.fn().mockResolvedValue(response([{ ...post(), canonical_url: "https://other.org/copy" }])),
    ),
  ).rejects.toThrow("canonical");
  expect(
    await loadGhost({ ...settings, allowEmpty: true }, {}, vi.fn().mockResolvedValue(response([]))),
  ).toEqual([]);
});
it("carries explicit rename aliases and removes them with withdrawal", async () => {
  const original = post();
  const renamed = {
    ...original,
    slug: "new-guide",
    url: "https://cms.example.org/new-guide/",
    html: "<p>Updated guide.</p>",
  };
  const loaded = await loadGhost(
    settings,
    { [original.id]: { aliases: [original.slug] } },
    vi.fn().mockResolvedValue(response([renamed])),
  );
  expect(publicationInventory(loaded).redirects).toEqual([
    { from: "/guides/remote-guide", to: "/guides/new-guide/" },
  ]);
  const withdrawn = await loadGhost(
    { ...settings, allowEmpty: true },
    {},
    vi.fn().mockResolvedValue(response([])),
  );
  expect(publicationInventory(withdrawn).redirects).toEqual([]);
});
it("removes clobbering attributes and unsafe image sources", () => {
  const html = sanitizeGhostHtml(
    '<form id="main"><input name="location"></form><img src="data:text/html,hi"><a id="main" href="#main">x</a><svg><script>x</script></svg>',
    settings.url,
    new Map(),
  );
  expect(html).not.toMatch(/<form|<input|data:|<svg|<script/);
  expect(html).toContain('id="ghost-main"');
  expect(html).toContain('href="#ghost-main"');
});
it("bounds hung requests and does not disclose credentials in timeout errors", async () => {
  vi.useFakeTimers();
  try {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener(
            "abort",
            () => reject(new Error(`private ${settings.key}`)),
            { once: true },
          );
        }),
    );
    // AbortSignal.timeout uses the runtime timer rather than Vitest's fake clock.
    const timeout = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), ms);
      return controller.signal;
    });
    const pending = loadGhost(settings, {}, fetcher).catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(20_001);
    const result = await pending;
    expect(result).toBeInstanceOf(Error);
    const message = result instanceof Error ? result.message : "";
    expect(message).toContain("snapshot failed");
    expect(message).not.toContain(settings.key);
    expect(fetcher).toHaveBeenCalledTimes(2);
    timeout.mockRestore();
  } finally {
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
