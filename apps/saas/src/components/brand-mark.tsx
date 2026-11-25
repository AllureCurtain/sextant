import { siteConfig } from "@sextant/site-config";

/** Keep a readable accessible name even when a configured asset cannot load. */
export function BrandMark({ darkSurface = false }: { darkSurface?: boolean }) {
  const light = siteConfig.brand.logoLight ?? siteConfig.brand.logoDark;
  const dark = siteConfig.brand.logoDark ?? siteConfig.brand.logoLight;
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
    <span className="inline-flex items-center gap-2">
      {darkSurface ? (
        logo(dark, "")
      ) : (
        <>
          {logo(light, "dark:hidden")}
          {logo(dark, "hidden dark:block")}
        </>
      )}
      <span>{siteConfig.brand.name}</span>
    </span>
  );
}
