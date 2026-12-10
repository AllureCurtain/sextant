import { Globe } from "lucide-react";
import {
  getActiveLocales,
  isEnabledLocale,
  LOCALE_LABELS,
  useLocale,
  useSetLocale,
} from "#/lib/i18n";
import { useHydrated } from "#/lib/use-hydrated";

export function LocaleSwitcher() {
  const hydrated = useHydrated();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const locales = getActiveLocales();

  // Automatically hide switcher when a downstream product configures a single locale.
  if (locales.length <= 1) return null;

  return (
    <div className="glass-pill relative inline-flex h-9 shrink-0 items-center rounded-full px-2.5 text-xs font-semibold text-ink-2 transition-colors hover:text-ink-1">
      <Globe aria-hidden="true" className="mr-1 h-3.5 w-3.5 shrink-0 text-coral-500" />
      <select
        aria-label="Language"
        title={LOCALE_LABELS[locale].label}
        disabled={!hydrated}
        value={locale}
        onChange={(event) => {
          const next = event.target.value;
          if (isEnabledLocale(next)) setLocale(next);
        }}
        className="max-w-[2.4rem] cursor-pointer appearance-none truncate bg-transparent pr-0.5 font-mono text-xs font-semibold text-ink-1 focus:outline-none disabled:cursor-default sm:max-w-none"
      >
        {locales.map((code) => (
          <option key={code} value={code} className="bg-panel text-ink-1">
            {LOCALE_LABELS[code].code} · {LOCALE_LABELS[code].label}
          </option>
        ))}
      </select>
    </div>
  );
}
