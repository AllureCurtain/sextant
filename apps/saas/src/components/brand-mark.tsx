import { siteConfig } from "@sextant/site-config";

/** Keep a readable accessible name even when a configured asset cannot load. */
export function BrandMark({ darkSurface = false }: { darkSurface?: boolean }) {
  const light = siteConfig.brand.logoLight ?? siteConfig.brand.logoDark;
  const dark = siteConfig.brand.logoDark ?? siteConfig.brand.logoLight;
  const hasCustomLogo = Boolean(light || dark);

  const logo = (src: string | null | undefined, className: string) =>
    src ? (
      <img
        src={src}
        alt=""
        className={`h-7 max-w-28 object-contain ${className}`}
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
    ) : null;

  return (
    <span className="inline-flex items-center gap-2.5">
      {hasCustomLogo ? (
        darkSurface ? (
          logo(dark, "")
        ) : (
          <>
            {logo(light, "dark:hidden")}
            {logo(dark, "hidden dark:block")}
          </>
        )
      ) : (
        <span
          aria-hidden="true"
          className={`inline-flex h-7 w-7 items-center justify-center rounded-xl border ${
            darkSurface
              ? "border-white/15 bg-white/10 text-white"
              : "border-border bg-panel text-ink-1 shadow-xs dark:bg-panel-2 dark:text-white"
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none">
            <path
              d="M5.5 16.5A9 9 0 0 1 18.2 7.2"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              d="M12 5.5 7.5 17.5h9L12 5.5Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <circle cx="17.5" cy="6.5" r="1.6" className="fill-coral-500" />
          </svg>
        </span>
      )}
      <span className="font-bold tracking-[-0.03em]">{siteConfig.brand.name}</span>
    </span>
  );
}
