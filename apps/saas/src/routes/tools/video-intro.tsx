import { createFileRoute, Link } from "@tanstack/react-router";
import { siteConfig } from "@sextant/site-config";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Download, ImageDown, Pause, Play, Video } from "lucide-react";
import { SiteHeader } from "#/components/site-header";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";

export const Route = createFileRoute("/tools/video-intro")({ component: VideoIntroTool });

type IntroThemeKey = "obsidian" | "alabaster" | "maritime";
type MotionStyle = "arc-sweep" | "editorial-rise" | "instrument-grid";

interface IntroPalette {
  label: string;
  bg: string;
  bgSecondary: string;
  ink: string;
  muted: string;
  brass: string;
  ring: string;
  pillBg: string;
}

const PALETTES: Record<IntroThemeKey, IntroPalette> = {
  obsidian: {
    label: "Pure Obsidian",
    bg: "#050506",
    bgSecondary: "#121215",
    ink: "#fafafa",
    muted: "#a0a0aa",
    brass: "#e8a855",
    ring: "rgba(255, 255, 255, 0.11)",
    pillBg: "rgba(255, 255, 255, 0.07)",
  },
  alabaster: {
    label: "Alabaster Ceramic",
    bg: "#fafaf9",
    bgSecondary: "#efeee9",
    ink: "#09090b",
    muted: "#585860",
    brass: "#c26d1f",
    ring: "rgba(9, 9, 11, 0.09)",
    pillBg: "rgba(9, 9, 11, 0.05)",
  },
  maritime: {
    label: "Smoked Brass",
    bg: "#0c0b09",
    bgSecondary: "#1d1710",
    ink: "#fdfaf5",
    muted: "#c8bca9",
    brass: "#f2be76",
    ring: "rgba(232, 168, 85, 0.18)",
    pillBg: "rgba(232, 168, 85, 0.12)",
  },
};

const WIDTH = 1280;
const HEIGHT = 720;

function easeOutCubic(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeOutSpring(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  if (t === 0 || t === 1) return t;
  return 1 - Math.pow(2, -9 * t) * Math.cos(t * Math.PI * 1.6);
}

interface FrameConfig {
  badge: string;
  headline: string;
  accentPhrase: string;
  domain: string;
  theme: IntroThemeKey;
  motion: MotionStyle;
}

function drawIntroFrame(
  ctx: CanvasRenderingContext2D,
  progress: number,
  config: FrameConfig,
): void {
  const palette = PALETTES[config.theme];
  ctx.save();

  // 1. Base background + soft atmospheric radial glow
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowProgress = easeOutCubic(progress * 1.4);
  const radial = ctx.createRadialGradient(
    WIDTH * (0.5 + 0.08 * Math.sin(progress * Math.PI)),
    HEIGHT * 0.28,
    40,
    WIDTH * 0.5,
    HEIGHT * 0.45,
    WIDTH * 0.62,
  );
  radial.addColorStop(
    0,
    config.theme === "alabaster"
      ? `rgba(194, 109, 31, ${(0.12 * glowProgress).toFixed(3)})`
      : `rgba(232, 168, 85, ${(0.16 * glowProgress).toFixed(3)})`,
  );
  radial.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Background geometric choreography
  if (config.motion === "instrument-grid") {
    ctx.strokeStyle = palette.ring;
    ctx.lineWidth = 1;
    const step = 64;
    const shift = (progress * 28) % step;
    for (let x = -step + shift; x < WIDTH + step; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  } else {
    // Sextant 60-degree navigational arcs
    const sweep = easeOutCubic(Math.min(1, progress * 1.55));
    const cx = WIDTH * 0.5;
    const cy = HEIGHT * 0.56;
    for (const [radius, alphaScale] of [
      [250, 1],
      [350, 0.7],
      [460, 0.4],
    ] as const) {
      ctx.beginPath();
      const startAngle = -Math.PI * 0.83;
      const endAngle = startAngle + Math.PI * 0.66 * sweep;
      ctx.arc(cx, cy, radius, startAngle, endAngle);
      ctx.strokeStyle = alphaScale === 1 ? palette.brass : palette.ring;
      ctx.globalAlpha = alphaScale === 1 ? 0.35 * sweep : alphaScale;
      ctx.lineWidth = alphaScale === 1 ? 2 : 1.25;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Outer concentrically framed card border
  const frameInset = 36;
  ctx.strokeStyle = palette.ring;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(frameInset, frameInset, WIDTH - frameInset * 2, HEIGHT - frameInset * 2, 28);
  ctx.stroke();

  // 3. Top status badge pill
  if (config.badge.trim()) {
    const badgeReveal = easeOutSpring(Math.min(1, progress / 0.35));
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, progress / 0.2));
    ctx.translate(0, (1 - badgeReveal) * 18);

    ctx.font = '600 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    const text = config.badge.trim().toUpperCase();
    const metrics = ctx.measureText(text);
    const pillW = metrics.width + 52;
    const pillH = 40;
    const pillX = (WIDTH - pillW) / 2;
    const pillY = 178;

    ctx.fillStyle = palette.pillBg;
    ctx.strokeStyle = palette.ring;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = palette.brass;
    ctx.beginPath();
    ctx.arc(pillX + 20, pillY + pillH / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = palette.ink;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, pillX + 34, pillY + pillH / 2 + 1);
    ctx.restore();
  }

  // 4. Primary headline (Plus Jakarta Sans Bold)
  const titleProgress = easeOutSpring(Math.max(0, (progress - 0.08) / 0.45));
  const titleAlpha = easeOutCubic(Math.max(0, (progress - 0.06) / 0.25));
  ctx.save();
  ctx.globalAlpha = titleAlpha;
  ctx.translate(0, (1 - titleProgress) * 28);
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '700 72px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const headlineText = config.headline.trim() || siteConfig.brand.name;
  ctx.fillText(headlineText.slice(0, 44), WIDTH / 2, 316, WIDTH - 180);
  ctx.restore();

  // 5. Editorial serif italic contrast line (Instrument Serif)
  if (config.accentPhrase.trim()) {
    const subProgress = easeOutSpring(Math.max(0, (progress - 0.2) / 0.45));
    const subAlpha = easeOutCubic(Math.max(0, (progress - 0.18) / 0.28));
    ctx.save();
    ctx.globalAlpha = subAlpha;
    ctx.translate(0, (1 - subProgress) * 24);
    ctx.fillStyle = palette.brass;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = 'italic 400 58px "Instrument Serif", Georgia, serif';
    ctx.fillText(config.accentPhrase.trim().slice(0, 56), WIDTH / 2, 404, WIDTH - 200);
    ctx.restore();
  }

  // 6. Bottom calibration bar & domain label
  const footerAlpha = easeOutCubic(Math.max(0, (progress - 0.32) / 0.3));
  ctx.save();
  ctx.globalAlpha = footerAlpha;
  const barW = 180;
  const barX = (WIDTH - barW) / 2;
  const barY = 514;
  ctx.fillStyle = palette.ring;
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, 3, 99);
  ctx.fill();

  const fillW = barW * easeOutCubic(Math.max(0, (progress - 0.32) / 0.58));
  ctx.fillStyle = palette.brass;
  ctx.beginPath();
  ctx.roundRect(barX, barY, Math.max(6, fillW), 3, 99);
  ctx.fill();

  if (config.domain.trim()) {
    ctx.fillStyle = palette.muted;
    ctx.font = "400 21px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(config.domain.trim().slice(0, 48), WIDTH / 2, 558);
  }
  ctx.restore();

  ctx.restore();
}

function pickSupportedRecorderMime(): string | null {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") return null;
  const candidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "";
}

function VideoIntroTool() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [badge, setBadge] = useState("Cloudflare Workers · Production Stack");
  const [headline, setHeadline] = useState(`Ship with ${siteConfig.brand.name}`);
  const [accentPhrase, setAccentPhrase] = useState("Precision instruments for modern SaaS.");
  const [domain, setDomain] = useState("sextant.dev");
  const [theme, setTheme] = useState<IntroThemeKey>("obsidian");
  const [motion, setMotion] = useState<MotionStyle>("arc-sweep");
  const [durationSec, setDurationSec] = useState<number>(3);

  const [playing, setPlaying] = useState(true);
  const [recording, setRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [recordError, setRecordError] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [waitlistState, setWaitlistState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [waitlistError, setWaitlistError] = useState<string | null>(null);

  const renderAt = useCallback(
    (progress: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      drawIntroFrame(ctx, progress, {
        badge,
        headline,
        accentPhrase,
        domain,
        theme,
        motion,
      });
    },
    [badge, headline, accentPhrase, domain, theme, motion],
  );

  // Live preview loop (respects reduced-motion automatically by showing settled frame when paused)
  useEffect(() => {
    if (recording) return;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!playing || reducedMotion) {
      renderAt(0.88);
      return;
    }
    let frameId = 0;
    const durationMs = durationSec * 1000;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) % (durationMs + 700);
      const progress = Math.min(1, elapsed / durationMs);
      renderAt(progress);
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [playing, recording, durationSec, renderAt]);

  function exportPosterPng() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderAt(0.92);
    const url = canvas.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "video-intro-poster.png";
    anchor.click();
  }

  async function recordWebmClip() {
    const canvas = canvasRef.current;
    if (!canvas || recording) return;
    setRecordError(null);

    const mimeType = pickSupportedRecorderMime();
    if (mimeType === null || typeof canvas.captureStream !== "function") {
      setRecordError(
        "Your browser does not support HTML5 Canvas MediaRecorder capture. Use Poster PNG export or try Chromium / Firefox.",
      );
      return;
    }

    setRecording(true);
    setRecordProgress(0);
    const stream = canvas.captureStream(60);
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
        : new MediaRecorder(stream);
    } catch {
      setRecording(false);
      setRecordError("Could not initialize video encoder in this browser.");
      return;
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };

    const finished = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
    });

    recorder.start(100);
    const durationMs = durationSec * 1000;
    const startedAt = performance.now();

    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const elapsed = now - startedAt;
        const progress = Math.min(1, elapsed / durationMs);
        renderAt(progress);
        setRecordProgress(Math.round(progress * 100));
        if (elapsed < durationMs) {
          window.requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      window.requestAnimationFrame(step);
    });

    recorder.stop();
    await finished;
    for (const track of stream.getTracks()) track.stop();

    const extension = mimeType.includes("mp4") ? "mp4" : "webm";
    const blob = new Blob(chunks, { type: mimeType || "video/webm" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = `product-intro-720p.${extension}`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);

    setRecording(false);
    setRecordProgress(0);
  }

  async function saveInterest(e: React.FormEvent) {
    e.preventDefault();
    setWaitlistState("busy");
    setWaitlistError(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), source: "tool-video-intro" }),
      });
      const data = await res.json<{ ok?: boolean; error?: string }>();
      if (!res.ok) {
        setWaitlistError(data.error ?? "Something went wrong");
        setWaitlistState("error");
        return;
      }
      setWaitlistState("done");
    } catch {
      setWaitlistError("Something went wrong");
      setWaitlistState("error");
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <Link
          to="/tools"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 transition-colors hover:text-ink-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All tools
        </Link>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="display-type text-3xl font-extrabold text-ink-1 sm:text-4xl">
              Video intro generator
            </h1>
            <p className="mt-2 max-w-2xl text-base leading-relaxed text-ink-2">
              Compose an animated 1280×720 60fps title card and record a clean WebM video clip or
              high-resolution poster PNG directly in your browser. Zero uploads or server credits.
            </p>
          </div>
          <span className="glass-pill rounded-full px-3.5 py-1.5 font-mono text-xs font-semibold text-ink-2 tabular-nums">
            1280 × 720 · 60 FPS · Local Canvas
          </span>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[380px_1fr]">
          {/* Controls */}
          <Card className="glass-surface">
            <CardHeader>
              <CardTitle>Title card controls</CardTitle>
              <CardDescription>
                Customize copy, palette, choreography, and duration.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="intro-badge">Top eyebrow pill</Label>
                <Input
                  id="intro-badge"
                  value={badge}
                  maxLength={48}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="Release 2.0 · Edge Native"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intro-headline">Primary headline</Label>
                <Input
                  id="intro-headline"
                  value={headline}
                  maxLength={44}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Ship your SaaS faster"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intro-accent">Editorial italic accent</Label>
                <Input
                  id="intro-accent"
                  value={accentPhrase}
                  maxLength={56}
                  onChange={(e) => setAccentPhrase(e.target.value)}
                  placeholder="Precision instruments for modern teams."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="intro-domain">Footer URL or command</Label>
                <Input
                  id="intro-domain"
                  value={domain}
                  maxLength={48}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="pnpm create sextant"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Surface theme</Label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(Object.keys(PALETTES) as IntroThemeKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={theme === key}
                      onClick={() => setTheme(key)}
                      className={`cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        theme === key
                          ? "border-coral-500 bg-coral-100 text-ink-1 dark:text-coral-500"
                          : "border-border bg-panel-2/60 text-ink-2 hover:text-ink-1"
                      }`}
                    >
                      {PALETTES[key].label.split(" ")[1]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-ink-2">
                  Backdrop motion
                  <select
                    aria-label="Backdrop motion"
                    value={motion}
                    onChange={(e) => setMotion(e.target.value as MotionStyle)}
                    className="select-control mt-1.5 block w-full text-xs"
                  >
                    <option value="arc-sweep">60° Sextant arcs</option>
                    <option value="instrument-grid">Instrument grid</option>
                    <option value="editorial-rise">Minimal glow</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink-2">
                  Clip duration
                  <select
                    aria-label="Clip duration"
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="select-control mt-1.5 block w-full text-xs"
                  >
                    <option value={2}>2.0 seconds</option>
                    <option value={3}>3.0 seconds</option>
                    <option value={4}>4.0 seconds</option>
                    <option value={5}>5.0 seconds</option>
                  </select>
                </label>
              </div>
            </CardContent>
          </Card>

          {/* Live Stage & Export Actions */}
          <div className="space-y-5">
            <div className="glass-surface rounded-[28px] p-3.5 sm:p-4">
              <div className="overflow-hidden rounded-[20px] border border-border bg-[#050506] shadow-inner">
                <canvas
                  ref={canvasRef}
                  width={WIDTH}
                  height={HEIGHT}
                  aria-label="Animated 1280 by 720 video intro preview"
                  className="aspect-video h-auto w-full block"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={recording}
                    onClick={() => setPlaying((prev) => !prev)}
                  >
                    {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playing ? "Pause loop" : "Play loop"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={recording}
                    onClick={exportPosterPng}
                  >
                    <ImageDown className="h-3.5 w-3.5" />
                    Poster PNG
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="primary"
                  disabled={recording}
                  onClick={() => void recordWebmClip()}
                >
                  {recording ? (
                    <>
                      <Video className="h-4 w-4 animate-pulse" />
                      Recording {recordProgress}%…
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      Record &amp; download video ({durationSec}s)
                    </>
                  )}
                </Button>
              </div>

              {recordError && (
                <p role="alert" className="mt-3 px-1 text-sm text-down">
                  {recordError}
                </p>
              )}
            </div>

            {siteConfig.widgets.waitlist && (
              <div className="glass-surface rounded-[22px] p-5">
                {waitlistState === "done" ? (
                  <p
                    role="status"
                    className="flex items-center gap-2 text-sm font-semibold text-up"
                  >
                    <Check className="h-4 w-4" /> Your interest in multi-scene timelines is saved.
                    No email was sent.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink-1">
                        Want multi-scene voiceover &amp; 4K MP4 cloud rendering?
                      </p>
                      <p className="mt-0.5 text-xs text-ink-3">
                        Leave your email to register interest with the site owner.
                      </p>
                    </div>
                    <form
                      onSubmit={(e) => {
                        void saveInterest(e);
                      }}
                      className="flex gap-2"
                    >
                      <label htmlFor="video-interest-email" className="sr-only">
                        Email address
                      </label>
                      <Input
                        id="video-interest-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="h-9 w-48 rounded-full px-3.5 text-xs"
                      />
                      <Button
                        type="submit"
                        variant="outline"
                        size="sm"
                        disabled={waitlistState === "busy" || !email.trim()}
                      >
                        {waitlistState === "busy" ? "Saving…" : "Notify me"}
                      </Button>
                    </form>
                  </div>
                )}
                {waitlistError && <p className="mt-2 text-xs text-down">{waitlistError}</p>}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
