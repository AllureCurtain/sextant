import { BrandMark } from "#/components/brand-mark";
import { LocaleSwitcher } from "#/components/locale-switcher";
import { siteConfig, visibleSiteLinks } from "@sextant/site-config";
import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { AccountMenu } from "#/components/account-menu";
import { authClient } from "#/lib/auth-client";
import { ThemeToggle } from "#/components/theme-toggle";
import { translateSiteLinkLabel, useLocale, useT } from "#/lib/i18n";
import { useHydrated } from "#/lib/use-hydrated";
import { isTemplateSite } from "#/lib/site-mode";

const NAV_LINKS = visibleSiteLinks(siteConfig.navigation.public, siteConfig);

/**
 * Shared top navigation for the public site — transparent at y=0 on atmospheric
 * hero-overlay routes, settling into a high-opacity frosted bar on scroll or
 * standard content routes so underlying text never bleeds through.
 */
export function SiteHeader() {
  const locale = useLocale();
  const t = useT();
  const hydrated = useHydrated();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isHeroOverlay = pathname === "/" || pathname === "/pricing";
  const { data: session, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const loginLabel = isTemplateSite
    ? locale === "en"
      ? "Demo log in"
      : t("nav.demoLogin")
    : t("nav.login");
  const ctaLabel = isTemplateSite
    ? locale === "en"
      ? "Create a project"
      : t("nav.createProject")
    : t("nav.getStarted");

  return (
    <header
      className={`sticky top-0 z-40 isolate transition-[background-color,border-color,box-shadow] duration-300 ${
        scrolled || open || !isHeroOverlay
          ? "border-b border-border bg-page/95 shadow-xs backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/"
          className="shrink-0 text-base font-bold tracking-[-0.03em] text-ink-1 transition-opacity duration-200 hover:opacity-80"
        >
          <BrandMark />
        </Link>

        {/* Desktop nav */}
        <nav
          aria-label="Public navigation"
          className="ml-auto hidden items-center gap-4 text-sm md:flex"
        >
          {NAV_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              data-template-action={isTemplateSite && l.to === "/docs" ? "setup" : undefined}
              className="whitespace-nowrap font-medium text-ink-2 transition-colors duration-200 hover:text-ink-1"
            >
              {translateSiteLinkLabel(
                l.to,
                l.label,
                locale,
                t,
                isTemplateSite && l.to === "/pricing",
              )}
            </Link>
          ))}
          {siteConfig.widgets.localeSwitcher !== false && <LocaleSwitcher />}
          {siteConfig.widgets.themeToggle && <ThemeToggle />}
          {!session && !isPending && (
            <>
              <Link
                to="/login"
                className="inline-flex h-9 items-center justify-center rounded-full border border-border-strong bg-panel/60 px-4 text-sm font-medium whitespace-nowrap text-ink-1 backdrop-blur-sm transition-[background-color,border-color] duration-200 hover:bg-panel"
              >
                {loginLabel}
              </Link>
              <Link
                to={isTemplateSite ? "/docs" : "/signup"}
                data-template-action={isTemplateSite ? "setup" : undefined}
                className="inline-flex h-9 items-center justify-center rounded-full bg-ink-1 px-4.5 text-sm font-semibold whitespace-nowrap text-page shadow-sm transition-[transform,opacity] duration-200 hover:-translate-y-px hover:opacity-90"
              >
                {ctaLabel}
              </Link>
            </>
          )}
        </nav>

        {/* One account trigger remains mounted across viewport changes. */}
        <div className={`flex items-center gap-1.5 ${session ? "" : "md:hidden"}`}>
          {session && <AccountMenu key={session.user.id} email={session.user.email} />}
          <div className="flex items-center gap-1.5 md:hidden">
            {siteConfig.widgets.localeSwitcher !== false && <LocaleSwitcher />}
            {siteConfig.widgets.themeToggle && <ThemeToggle />}
            <button
              type="button"
              disabled={!hydrated}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="glass-pill inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:text-ink-1"
            >
              {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu panel */}
      {open && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-border bg-page/95 px-4 py-4 backdrop-blur-xl md:hidden"
        >
          <ul className="space-y-1">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  data-template-action={isTemplateSite && l.to === "/docs" ? "setup" : undefined}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                >
                  {translateSiteLinkLabel(
                    l.to,
                    l.label,
                    locale,
                    t,
                    isTemplateSite && l.to === "/pricing",
                  )}
                </Link>
              </li>
            ))}
            {!isPending && !session && (
              <>
                <li>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="block rounded-xl px-3.5 py-2.5 text-[15px] font-medium text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                  >
                    {loginLabel}
                  </Link>
                </li>
                <li className="px-2 pt-2 pb-1">
                  <Link
                    to={isTemplateSite ? "/docs" : "/signup"}
                    data-template-action={isTemplateSite ? "setup" : undefined}
                    onClick={() => setOpen(false)}
                    className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink-1 px-4 text-sm font-semibold text-page shadow-sm transition-opacity duration-200 hover:opacity-90"
                  >
                    {ctaLabel}
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      )}
      <span
        aria-hidden="true"
        className="scroll-progress-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-ink-1 via-coral-500 to-coral-600 dark:from-white/85 dark:via-coral-500 dark:to-coral-600"
      />
    </header>
  );
}
