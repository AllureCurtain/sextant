import { siteConfig } from "@sextant/site-config";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Download, ArrowLeft } from "lucide-react";
import { SiteHeader } from "#/components/site-header";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";

export const Route = createFileRoute("/tools/logo-icon")({ component: LogoIconTool });

const SIZE = 512;

const SHAPES = {
  circle: {
    label: "Circle",
    path: (accent: string) => `<circle cx="256" cy="256" r="220" fill="${accent}"/>`,
  },
  square: {
    label: "Rounded",
    path: (accent: string) =>
      `<rect x="36" y="36" width="440" height="440" rx="108" fill="${accent}"/>`,
  },
  hexagon: {
    label: "Hexagon",
    path: (accent: string) => {
      const r = 230;
      const cx = 256;
      const cy = 256;
      const points = Array.from({ length: 6 }, (_, i) => {
        const angle = (Math.PI / 3) * i - Math.PI / 6;
        return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
      }).join(" ");
      return `<polygon points="${points}" fill="${accent}"/>`;
    },
  },
} as const;

const COLORS = {
  obsidian: { label: "Obsidian", value: "#111113" },
  brass: { label: "Brass", value: "#c26d1f" },
  teal: { label: "Teal", value: "#176c6b" },
} as const;

type ShapeId = keyof typeof SHAPES;
type ColorId = keyof typeof COLORS;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function buildSvg(company: string, initials: string, shape: ShapeId, color: ColorId): string {
  const mark = initials || initialsOf(company);
  const accent = COLORS[color].value;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  ${SHAPES[shape].path(accent)}
  <text x="256" y="312" text-anchor="middle" font-family="ui-sans-serif, system-ui, sans-serif" font-size="168" font-weight="800" letter-spacing="-5" fill="#ffffff">${escapeXml(mark)}</text>
</svg>`;
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

function LogoIconTool() {
  const [company, setCompany] = useState(siteConfig.brand.name);
  const [initials, setInitials] = useState("");
  const [shape, setShape] = useState<ShapeId>("square");
  const [color, setColor] = useState<ColorId>("obsidian");
  const [error, setError] = useState<string | null>(null);

  const svg = useMemo(
    () => buildSvg(company, initials.trim(), shape, color),
    [company, initials, shape, color],
  );
  const dataUri = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    [svg],
  );

  function downloadSvg() {
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `${(initials || initialsOf(company)).toLowerCase()}-icon.svg`);
    URL.revokeObjectURL(url);
  }

  async function downloadPng() {
    setError(null);
    try {
      const img = new Image();
      const loaded = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not rasterize the preview"));
      });
      img.src = dataUri;
      await loaded;
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is not available in this browser");
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/png"),
      );
      if (!blob) throw new Error("PNG export failed");
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `${(initials || initialsOf(company)).toLowerCase()}-icon.png`);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "PNG export failed");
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
            Logo icon generator
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-2">
            A clean monogram icon for a side project or placeholder brand. Pick a shape and an
            accent color, then download SVG or PNG.
          </p>
        </div>

        <div className="grid items-start gap-8 lg:grid-cols-[330px_1fr]">
          <div className="glass-surface space-y-5 rounded-[24px] p-6">
            <div className="space-y-1.5">
              <Label htmlFor="logo-company">Company name</Label>
              <Input
                id="logo-company"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                maxLength={40}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="logo-initials">
                Initials <span className="font-normal text-ink-3">(blank = derived)</span>
              </Label>
              <Input
                id="logo-initials"
                value={initials}
                onChange={(e) => setInitials(e.target.value)}
                maxLength={3}
                placeholder={initialsOf(company)}
              />
            </div>
            <div>
              <span className="mb-2 block text-sm font-medium text-ink-2">Shape</span>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(SHAPES) as ShapeId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setShape(id)}
                    className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                      shape === id
                        ? "border-coral-500/45 bg-panel-2 text-ink-1 shadow-2xs"
                        : "border-border-strong bg-panel text-ink-3 hover:text-ink-1"
                    }`}
                  >
                    {SHAPES[id].label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-2 block text-sm font-medium text-ink-2">Accent color</span>
              <div className="flex gap-2.5">
                {(Object.keys(COLORS) as ColorId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setColor(id)}
                    aria-label={COLORS[id].label}
                    className={`h-9 flex-1 cursor-pointer rounded-full border-2 transition-[border-color,box-shadow] duration-150 ${
                      color === id
                        ? "border-coral-500 ring-2 ring-coral-500/30"
                        : "border-transparent hover:border-border-strong"
                    }`}
                    style={{ backgroundColor: COLORS[id].value }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={downloadSvg} className="flex-1">
                <Download className="h-4 w-4" /> SVG
              </Button>
              <Button
                type="button"
                onClick={() => {
                  void downloadPng();
                }}
                className="flex-1"
              >
                <Download className="h-4 w-4" /> PNG
              </Button>
            </div>
            {error && <p className="text-sm text-down">{error}</p>}
          </div>

          <div>
            <div className="glass-surface flex items-center justify-center overflow-hidden rounded-[26px] p-12">
              <img src={dataUri} alt="Logo icon preview" className="h-56 w-56 drop-shadow-md" />
            </div>
            <p className="mt-3 text-center text-xs text-ink-3 tabular-nums">
              Live preview — {SIZE}×{SIZE} pixels on export.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
