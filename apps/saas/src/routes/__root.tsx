import { getSeoContext } from "#/lib/seo-server";
import { pageHead } from "#/lib/public-seo";
import { getBlogPage, getPost } from "#/lib/blog";
import { siteConfig } from "@sextant/site-config";
import {
  HeadContent,
  Scripts,
  createRootRoute,
  Outlet,
  useLoaderData,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import appCss from "../styles.css?url";
import { AccountBoundary } from "#/lib/private-query";
import { BrowserAnalytics } from "#/components/browser-analytics";
import { SupportChat } from "#/components/support-chat";
import { LocaleProvider } from "#/lib/i18n";
import { getDocumentLocale, getRequestLocale } from "#/lib/i18n-server";

import { themeBootstrap } from "#/lib/theme";

const themeInitScript = themeBootstrap();

export const Route = createRootRoute({
  head: ({ matches, loaderData }) => {
    const path = matches.at(-1)?.pathname ?? "/";
    const search = matches.at(-1)?.search;
    const requestedPage =
      search && "page" in search && typeof search.page === "number" ? search.page : 1;
    const blogPage =
      path.replace(/\/+$/, "") === "/blog" ? getBlogPage(requestedPage).currentPage : 1;
    const article =
      path.startsWith("/blog/") && siteConfig.blog?.enabled !== false
        ? getPost(path.slice(6))
        : undefined;
    const seo = pageHead(
      path,
      loaderData?.seo ?? { origin: null, noIndex: true },
      article,
      siteConfig.blog?.enabled !== false,
      blogPage,
    );
    return {
      scripts: seo.scripts,
      meta: [
        { charSet: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        ...seo.meta,
      ],
      links: [
        { rel: "stylesheet", href: appCss },
        ...(siteConfig.seo.saasIcon ? [{ rel: "icon", href: siteConfig.seo.saasIcon }] : []),
        ...seo.links,
      ],
    };
  },
  loader: async () => ({ locale: await getRequestLocale(), seo: await getSeoContext() }),
  shellComponent: RootDocument,
  component: RootComponent,
});

/**
 * Scroll-reveal observer: adds `.is-visible` to `.reveal` elements as they
 * enter the viewport. One shared IntersectionObserver, unobserved after first
 * reveal so each element animates once. Re-scans on route change because the
 * Outlet swaps children without a remount of this component.
 */
function useRevealObserver(dep: unknown) {
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    const scan = () => {
      document.querySelectorAll(".reveal:not(.is-visible)").forEach((el) => io.observe(el));
    };
    scan();
    // Catch nodes mounted after this effect (client navigations, lazy chunks).
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [dep]);
}

function RootComponent() {
  const [queryClient] = useState(() => new QueryClient());
  const { locale } = useLoaderData({ from: "__root__" });
  useRevealObserver(locale);
  return (
    <QueryClientProvider client={queryClient}>
      <LocaleProvider locale={locale}>
        <BrowserAnalytics />
        <AccountBoundary>
          <Outlet />
        </AccountBoundary>
        {siteConfig.widgets.chat && <SupportChat />}
      </LocaleProvider>
    </QueryClientProvider>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  // The root route's own useLoaderData is typed to its loader return, so this
  // reads `{ locale }` directly without the loose strict:false union. On the
  // client the cookie is re-read so <html lang> always matches the locale the
  // copy was rendered in.
  const { locale } = Route.useLoaderData();
  const lang = getDocumentLocale(locale);
  return (
    <html lang={lang}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <HeadContent />
      </head>
      <body className="bg-page text-ink-1 antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}
