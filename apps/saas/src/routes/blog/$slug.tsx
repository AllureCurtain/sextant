import { siteConfig } from "@sextant/site-config";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { getAvailablePostLocales, getPost, formatPostDate } from "#/lib/blog";
import { LOCALE_LABELS, useLocale, useSetLocale, useT } from "#/lib/i18n";

export const Route = createFileRoute("/blog/$slug")({
  loader: ({ params }) => {
    if (siteConfig.blog?.enabled === false) throw notFound();
    const post = getPost(params.slug);
    if (!post) throw notFound();
    return post;
  },
  component: BlogPost,
});

function BlogPost() {
  const locale = useLocale();
  const setLocale = useSetLocale();
  const t = useT();
  const initialPost = Route.useLoaderData();
  const post = getPost(initialPost.slug, locale) ?? initialPost;
  const availableLocales = getAvailablePostLocales(initialPost.slug);
  const isFallback = post.locale !== locale;

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/blog"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
          >
            &larr; {t("blog.allPosts")}
          </Link>

          {availableLocales.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
              <span>{t("blog.availableIn")}</span>
              {availableLocales.map((code) => {
                const active = post.locale === code && locale === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLocale(code)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                      active
                        ? "bg-ink-1 text-page"
                        : "border border-border bg-panel text-ink-2 hover:text-ink-1"
                    }`}
                  >
                    {LOCALE_LABELS[code].label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {isFallback && (
          <p
            role="status"
            className="glass-surface mt-5 rounded-2xl px-4 py-2.5 text-xs text-ink-2"
          >
            {t("blog.fallbackNotice")}
          </p>
        )}

        <article className="mt-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-3">
            {post.category && (
              <span className="font-semibold text-coral-600 dark:text-coral-500">
                {post.category}
              </span>
            )}
            <time dateTime={post.date}>{formatPostDate(post.date, locale)}</time>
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
          <h1 className="display-type mt-3.5 text-3xl font-extrabold text-ink-1 sm:text-4xl">
            {post.title}
          </h1>
          <p className="mt-2.5 text-sm text-ink-3">{post.author}</p>
          {post.image && (
            <img
              src={post.image}
              alt={post.imageAlt ?? ""}
              className="mt-7 aspect-video w-full rounded-[22px] border border-border object-cover"
            />
          )}
          <div className="post-body mt-8" dangerouslySetInnerHTML={{ __html: post.html }} />
        </article>
      </main>
    </div>
  );
}
