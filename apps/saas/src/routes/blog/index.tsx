import { siteConfig } from "@sextant/site-config";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { getBlogPage, formatPostDate } from "#/lib/blog";
import { LOCALE_LABELS, useLocale, useT } from "#/lib/i18n";

export const Route = createFileRoute("/blog/")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => ({
    page:
      Number.isSafeInteger(Number(search.page)) && Number(search.page) > 1
        ? Number(search.page)
        : undefined,
  }),

  beforeLoad: () => {
    if (siteConfig.blog?.enabled === false) throw notFound();
  },
  component: BlogIndex,
});

function BlogIndex() {
  const locale = useLocale();
  const t = useT();
  const { page } = Route.useSearch();
  const { posts, currentPage, totalPages } = getBlogPage(page ?? 1, locale);
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <div className="mb-10">
          <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
            {t("blog.heading")}
          </h1>
          <p className="rise stagger-1 mt-3 text-base leading-relaxed text-ink-2">
            {t("blog.subtitle", { brand: siteConfig.brand.name })}
          </p>
        </div>
        <ul className="space-y-5">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                to="/blog/$slug"
                params={{ slug: post.slug }}
                className="glass-surface group block rounded-[24px] p-6 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                {post.image && (
                  <img
                    src={post.image}
                    alt={post.imageAlt ?? ""}
                    loading="lazy"
                    className="mb-5 aspect-video w-full rounded-[16px] object-cover"
                  />
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-ink-3">
                  {post.category && (
                    <span className="font-semibold text-coral-600 dark:text-coral-500">
                      {post.category}
                    </span>
                  )}
                  <time dateTime={post.date}>{formatPostDate(post.date, locale)}</time>
                  {locale !== "en" && post.locale !== locale && (
                    <span className="rounded-full border border-border bg-panel-2 px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-3">
                      {LOCALE_LABELS[post.locale].code}
                    </span>
                  )}
                  {post.tags.length > 0 && (
                    <span className="flex flex-wrap items-center gap-1.5">
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-2"
                        >
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <h2 className="display-type mt-3 text-xl font-bold text-ink-1 transition-colors duration-150 group-hover:text-coral-600 dark:group-hover:text-coral-500">
                  {post.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{post.excerpt}</p>
                <p className="mt-4 text-xs font-medium text-ink-3">{post.author}</p>
              </Link>
            </li>
          ))}
        </ul>
        {posts.length === 0 && <p className="text-sm text-ink-3">{t("blog.empty")}</p>}
        {totalPages > 1 && (
          <nav
            aria-label="Blog pagination"
            className="mt-12 flex items-center justify-between border-t border-border pt-6 text-sm"
          >
            {currentPage > 1 ? (
              <Link
                to="/blog"
                search={{ page: currentPage - 1 > 1 ? currentPage - 1 : undefined }}
                className="inline-flex h-9 items-center rounded-full border border-border-strong bg-panel px-4 font-medium text-ink-1 transition-colors hover:bg-panel-2"
              >
                &larr; Newer
              </Link>
            ) : (
              <span />
            )}
            <span className="font-mono text-xs text-ink-3 tabular-nums">
              Page {currentPage} of {totalPages}
            </span>
            {currentPage < totalPages ? (
              <Link
                to="/blog"
                search={{ page: currentPage + 1 }}
                className="inline-flex h-9 items-center rounded-full border border-border-strong bg-panel px-4 font-medium text-ink-1 transition-colors hover:bg-panel-2"
              >
                Older &rarr;
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </main>
    </div>
  );
}
