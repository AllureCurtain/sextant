import { siteConfig } from "@sextant/site-config";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { getBlogPage, formatPostDate } from "#/lib/blog";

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
  const { page } = Route.useSearch();
  const { posts, currentPage, totalPages } = getBlogPage(page ?? 1);
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-3xl flex-1 px-4 py-16">
        <div className="mb-10">
          <p className="rise label-caps text-signal">Blog</p>
          <h1 className="rise stagger-1 mt-2 text-3xl font-semibold tracking-tight text-ink-1 sm:text-4xl">
            Notes from the build
          </h1>
          <p className="rise stagger-2 mt-3 text-ink-2">
            Announcements, engineering notes, and the thinking behind {siteConfig.brand.name}.
          </p>
        </div>
        <ul className="space-y-5">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                to="/blog/$slug"
                params={{ slug: post.slug }}
                className="group block rounded-xl border border-border bg-panel p-6 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
              >
                {post.image && (
                  <img
                    src={post.image}
                    alt={post.imageAlt ?? ""}
                    loading="lazy"
                    className="mb-4 aspect-video w-full rounded-lg object-cover"
                  />
                )}
                <div className="flex flex-wrap items-center gap-3 text-xs text-ink-3">
                  {post.category && <span>{post.category}</span>}
                  <time dateTime={post.date}>{formatPostDate(post.date)}</time>
                  {post.tags.length > 0 && (
                    <span className="flex items-center gap-1.5">
                      {post.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                <h2 className="mt-2.5 text-lg font-semibold tracking-tight text-ink-1 transition-colors group-hover:text-accent-700">
                  {post.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{post.excerpt}</p>
                <p className="mt-3 text-xs font-medium text-ink-3">{post.author}</p>
              </Link>
            </li>
          ))}
        </ul>
        {posts.length === 0 && <p>No posts published yet.</p>}
        <nav
          aria-label="Blog pages"
          className="mt-8 flex items-center justify-between gap-4 text-sm"
        >
          {currentPage > 1 ? (
            <Link to="/blog" search={{ page: currentPage > 2 ? currentPage - 1 : undefined }}>
              Previous posts
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {currentPage} of {totalPages}
          </span>
          {currentPage < totalPages ? (
            <Link to="/blog" search={{ page: currentPage + 1 }}>
              Next posts
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </main>
    </div>
  );
}
