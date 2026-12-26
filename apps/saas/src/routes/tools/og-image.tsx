import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, ArrowLeft } from "lucide-react";
import { SiteHeader } from "#/components/site-header";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";

export const Route = createFileRoute("/tools/og-image")({ component: OgImageTool });

const WIDTH = 1200;
const HEIGHT = 630;

const THEMES = {
  obsidian: {
    label: "Obsidian",
    bg0: "#050506",
    bg1: "#141417",
    accent: "#e8a855",
    title: "#fafafa",
    subtitle: "#b4b4bb",
  },
  alabaster: {
    label: "Alabaster",
    bg0: "#fafaf9",
    bg1: "#f0efec",
    accent: "#c26d1f",
    title: "#09090b",
    subtitle: "#44444a",
  },
  teal: {
    label: "Teal",
    bg0: "#0d3837",
    bg1: "#176c6b",
    accent: "#82bab8",
    title: "#f1f5f4",
    subtitle: "#b5d8d7",
  },
  coral: {
    label: "Brass",
    bg0: "#542a0e",
    bg1: "#9f5414",
    accent: "#fbf0e1",
    title: "#ffffff",
    subtitle: "#f5e3cc",
  },
} as const;

type ThemeId = keyof typeof THEMES;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildSvg(title: string, subtitle: string, theme: ThemeId): string {
  const t = THEMES[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${t.bg0}"/>
      <stop offset="1" stop-color="${t.bg1}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0" r="0.9">
      <stop offset="0" stop-color="${t.accent}" stop-opacity="0.24"/>
      <stop offset="1" stop-color="${t.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
  <rect x="48" y="48" width="${WIDTH - 96}" height="${HEIGHT - 96}" rx="28" fill="none" stroke="${t.accent}" stroke-opacity="0.35" stroke-width="2"/>
  <text x="84" y="122" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" letter-spacing="4" fill="${t.accent}">SEXTANT</text>
  <text x="84" y="${HEIGHT / 2 - 18}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="64" font-weight="800" letter-spacing="-1.8" fill="${t.title}">${escapeXml(title)}</text>
  <text x="84" y="${HEIGHT / 2 + 52}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="30" fill="${t.subtitle}">${escapeXml(subtitle)}</text>
  <circle cx="${WIDTH - 112}" cy="${HEIGHT - 112}" r="34" fill="none" stroke="${t.accent}" stroke-width="3"/>
  <line x1="${WIDTH - 112}" y1="${HEIGHT - 112}" x2="${WIDTH - 88}" y2="${HEIGHT - 136}" stroke="${t.accent}" stroke-width="3"/>
</svg>`;
}

function OgImageTool() {
  const [title, setTitle] = useState("Ship your SaaS on the edge");
  const [subtitle, setSubtitle] = useState("Auth, billing, and database already wired up");
  const [theme, setTheme] = useState<ThemeId>("obsidian");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const svg = useMemo(() => buildSvg(title, subtitle, theme), [title, subtitle, theme]);
  const previewUri = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    [svg],
  );

  async function downloadPng() {
    setBusy(true);
    setError(null);
    try {
      const img = new Image();
      const loaded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not rasterize the preview"));
      });
      img.src = previewUri;
      await loaded;
      const canvas = document.createElement("canvas");
      canvas.width = WIDTH;
      canvas.height = HEIGHT;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is not available in this browser");
      ctx.drawImage(img, 0, 0, WIDTH, HEIGHT);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png"),
      );
      if (!blob) throw new Error("PNG export failed");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `og-image-${theme}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PNG export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-5xl flex-1 px-4 py-16 sm:px-6">
        <Link
          to="/tools"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 transition-colors hover:text-ink-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All tools
        </Link>
        <div className="mt-5 mb-9">
          <h1 className="display-type text-3xl font-extrabold text-ink-1 sm:text-4xl">
            OG image generator
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-2">
            Compose a 1200×630 social card and download it as a PNG. Nothing is uploaded — the image
            is drawn on a local canvas.
          </p>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[330px_1fr]">
          <div className="glass-surface space-y-5 rounded-[24px] p-6">
            <div className="space-y-1.5">
              <Label htmlFor="og-title">Title</Label>
              <Input
                id="og-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={60}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="og-subtitle">Subtitle</Label>
              <Input
                id="og-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                maxLength={90}
              />
            </div>
            <div>
              <span className="mb-2 block text-sm font-medium text-ink-2">Theme</span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(THEMES) as ThemeId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTheme(id)}
                    className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                      theme === id
                        ? "border-coral-500/45 bg-panel-2 text-ink-1 shadow-2xs"
                        : "border-border-strong bg-panel text-ink-3 hover:text-ink-1"
                    }`}
                  >
                    {THEMES[id].label}
                  </button>
                ))}
              </div>
            </div>
            <Button
              type="button"
              onClick={() => {
                void downloadPng();
              }}
              disabled={busy}
              className="w-full"
            >
              <Download className="h-4 w-4" />
              {busy ? "Rendering…" : "Download PNG"}
            </Button>
            {error && <p className="text-sm text-down">{error}</p>}
          </div>

          <div>
            <div className="glass-surface overflow-hidden rounded-[26px] p-2.5">
              <img
                src={previewUri}
                alt="OG image preview"
                className="block aspect-[1200/630] w-full rounded-[18px]"
              />
            </div>
            <p className="mt-3 text-xs text-ink-3 tabular-nums">
              Live preview — {WIDTH}×{HEIGHT} pixels.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
