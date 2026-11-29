import { BrandMark } from "#/components/brand-mark";
import { siteConfig, visibleSiteLinks } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { AccountMenu } from "#/components/account-menu";
import { authClient } from "#/lib/auth-client";
import { ThemeToggle } from "#/components/theme-toggle";
import { useT } from "#/lib/i18n";
import { useHydrated } from "#/lib/use-hydrated";
import { isTemplateSite } from "#/lib/site-mode";

const NAV_LINKS = visibleSiteLinks(siteConfig.navigation.public, siteConfig);

/**
 * Shared top navigation for the public site — borderless glass bar like
 * tanstarter.dev: high-contrast links, two icon buttons, outlined Log-in pill,
 * solid Get-started pill. `Commits`/`About` live in the footer. Below `md`
 * the links collapse into a hamburger menu.
 */
export function SiteHeader() {
  const t = useT();
  const hydrated = useHydrated();
  const { data: session, isPending } = authClient.useSession();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Transparent at the very top (merges into the hero glow); frosted once the
  // page scrolls, like tanstarter's `transition-all` sticky header.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu when the viewport grows back to desktop.
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-colors duration-300 ${
        scrolled || open ? "bg-page/80 backdrop-blur-md" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4">
        <Link
          to="/"
          className="text-[15px] font-semibold tracking-tight text-ink-1 transition-colors hover:opacity-70"
        >
          <BrandMark />
        </Link>

        {/* Desktop nav */}
        <nav
          aria-label="Public navigation"
          className="ml-auto hidden items-center gap-6 text-sm md:flex"
        >
          {NAV_LINKS.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              data-template-action={isTemplateSite && l.to === "/docs" ? "setup" : undefined}
              className="text-ink-2 transition-colors hover:text-ink-1"
            >
              {isTemplateSite && l.to === "/pricing" ? "Demo pricing" : l.label}
            </Link>
          ))}
          {siteConfig.widgets.themeToggle && <ThemeToggle />}
          {!session && !isPending && (
            <>
              <Link
                to="/login"
                className="inline-flex h-8 items-center justify-center rounded-full border border-border-strong px-4 text-sm font-medium text-ink-1 transition-colors hover:bg-panel-2"
              >
                {isTemplateSite ? "Demo log in" : t("nav.login")}
              </Link>
              <Link
                to={isTemplateSite ? "/docs" : "/signup"}
                data-template-action={isTemplateSite ? "setup" : undefined}
                className="inline-flex h-8 items-center justify-center rounded-full bg-ink-1 px-4 text-sm font-semibold text-page shadow-xs transition-all duration-150 hover:opacity-85"
              >
                {isTemplateSite ? "Create a project" : t("nav.getStarted")}
              </Link>
            </>
          )}
        </nav>

        {/* One account trigger remains mounted across viewport changes. */}
        <div className={`flex items-center gap-1 ${session ? "" : "md:hidden"}`}>
          {session && <AccountMenu key={session.user.id} email={session.user.email} />}
          <div className="flex items-center gap-1 md:hidden">
            {siteConfig.widgets.themeToggle && <ThemeToggle />}
            <button
              type="button"
              disabled={!hydrated}
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
            >
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu panel */}
      {open && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-border bg-page px-4 py-3 md:hidden"
        >
          <ul className="space-y-1">
            {NAV_LINKS.map((l) => (
              <li key={l.to}>
                <Link
                  to={l.to}
                  data-template-action={isTemplateSite && l.to === "/docs" ? "setup" : undefined}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2 text-[15px] text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                >
                  {isTemplateSite && l.to === "/pricing" ? "Demo pricing" : l.label}
                </Link>
              </li>
            ))}
            {!isPending && !session && (
              <>
                <li>
                  <Link
                    to="/login"
                    onClick={() => setOpen(false)}
                    className="block rounded-lg px-3 py-2 text-[15px] text-ink-2 transition-colors hover:bg-panel-2 hover:text-ink-1"
                  >
                    {isTemplateSite ? "Demo log in" : t("nav.login")}
                  </Link>
                </li>
                <li className="px-3 pt-2 pb-1">
                  <Link
                    to={isTemplateSite ? "/docs" : "/signup"}
                    data-template-action={isTemplateSite ? "setup" : undefined}
                    onClick={() => setOpen(false)}
                    className="inline-flex h-10 w-full items-center justify-center rounded-full bg-ink-1 px-4 text-sm font-semibold text-page shadow-xs transition-all duration-150 hover:opacity-85"
                  >
                    {isTemplateSite ? "Create a project" : t("nav.getStarted")}
                  </Link>
                </li>
              </>
            )}
          </ul>
        </nav>
      )}
    </header>
  );
}
