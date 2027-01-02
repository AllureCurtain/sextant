import { ChevronDown, Globe } from "lucide-react";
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
    <div className="glass-pill relative inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold text-ink-2 transition-colors focus-within:ring-2 focus-within:ring-coral-500/40 hover:text-ink-1">
      <Globe aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-coral-500" />
      <span
        aria-hidden="true"
        className="font-mono text-xs leading-none font-semibold tracking-tight text-ink-1 uppercase"
      >
        {LOCALE_LABELS[locale].code}
      </span>
      <ChevronDown aria-hidden="true" className="h-3 w-3 shrink-0 text-ink-3" />
      <select
        aria-label="Language"
        title={LOCALE_LABELS[locale].label}
        disabled={!hydrated}
        value={locale}
        onChange={(event) => {
          const next = event.target.value;
          if (isEnabledLocale(next)) setLocale(next);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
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
