import { useEffect, useState, type MouseEvent } from "react";
import { Moon, Sun } from "lucide-react";
import { useHydrated } from "#/lib/use-hydrated";
import { cn } from "#/lib/utils";

import { THEME_STORAGE_KEY, type Theme } from "#/lib/theme";

function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * Sun/moon toggle cycling light <-> dark using a circular View Transitions
 * reveal anchored at the button when supported, falling back cleanly under
 * reduced motion or older browsers.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const hydrated = useHydrated();
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const sync = () => setTheme(currentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  function applyTheme(next: Theme) {
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private mode / blocked storage — the toggle still works for the session.
    }
    setTheme(next);
  }

  function toggle(e: MouseEvent<HTMLButtonElement>) {
    const next: Theme = currentTheme() === "dark" ? "light" : "dark";
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startVT =
      typeof document !== "undefined"
        ? (
            document as Document & {
              startViewTransition?: (cb: () => void) => { finished: Promise<void> };
            }
          ).startViewTransition
        : undefined;

    if (!reduced && typeof startVT === "function") {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const root = document.documentElement;
      root.style.setProperty("--vt-x", `${x}px`);
      root.style.setProperty("--vt-y", `${y}px`);
      root.classList.add("theme-transitioning");
      const transition = startVT.call(document, () => {
        applyTheme(next);
      });
      transition.finished.finally(() => {
        root.classList.remove("theme-transitioning");
      });
      return;
    }

    applyTheme(next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!hydrated}
      aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
      className={cn(
        "glass-pill group inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-2 transition-[transform,color,border-color] duration-200 hover:scale-105 hover:text-ink-1 active:scale-95",
        className,
      )}
    >
      {theme === "dark" ? (
        <Sun className="h-4 w-4 transition-transform duration-300 group-hover:rotate-45" />
      ) : (
        <Moon className="h-4 w-4 transition-transform duration-300 group-hover:-rotate-12" />
      )}
    </button>
  );
}
