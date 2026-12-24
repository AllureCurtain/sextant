import * as React from "react";
import { cn } from "#/lib/utils";

export interface AreaSparklinePoint {
  label: string;
  value: number;
}

export interface AreaSparklineProps {
  data: Array<{ label: string; value: number }>;
  valueFormatter?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}

export type GroupedBarTone = "brass" | "up" | "down" | "muted";

export interface GroupedBarSeriesItem {
  key: string;
  label: string;
  value: number;
  tone: GroupedBarTone;
}

export interface GroupedBarGroup {
  label: string;
  series: Array<{
    key: string;
    label: string;
    value: number;
    tone: GroupedBarTone;
  }>;
}

export interface GroupedBarChartProps {
  data: GroupedBarGroup[];
  valueFormatter?: (v: number) => string;
  height?: number;
  ariaLabel: string;
}

export type SegmentedBarTone = "brass" | "up" | "down" | "warn" | "muted";

export interface HorizontalSegmentedBarSegment {
  label: string;
  value: number;
  tone: SegmentedBarTone;
}

export interface HorizontalSegmentedBarProps {
  segments: HorizontalSegmentedBarSegment[];
  ariaLabel: string;
}

const TONE_FILL: Record<SegmentedBarTone, string> = {
  brass: "var(--color-coral-500)",
  up: "var(--color-up)",
  down: "var(--color-down)",
  warn: "var(--color-warn)",
  muted: "var(--color-ink-3)",
};

const TONE_DOT_CLASS: Record<SegmentedBarTone, string> = {
  brass: "bg-coral-500",
  up: "bg-up",
  down: "bg-down",
  warn: "bg-warn",
  muted: "bg-ink-3",
};

function defaultFormatter(value: number): string {
  return Number.isInteger(value) ? value.toLocaleString("en-US") : value.toFixed(2);
}

/** Zero-dependency SVG instrument sparkline with brass gradient area and live point readout. */
export function AreaSparkline({
  data,
  valueFormatter = defaultFormatter,
  height = 148,
  ariaLabel,
}: AreaSparklineProps) {
  const gradientId = React.useId();
  const [activeIndex, setActiveIndex] = React.useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-border bg-panel-2/40 text-xs text-ink-3"
      >
        No data recorded
      </div>
    );
  }

  const width = 480;
  const padX = 14;
  const padTop = 14;
  const padBottom = 16;
  const plotW = width - padX * 2;
  const plotH = Math.max(height - padTop - padBottom, 40);

  const values = data.map((point) => (Number.isFinite(point.value) ? point.value : 0));
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const minVal = rawMin > 0 ? 0 : rawMin;
  const maxVal = rawMax === minVal ? minVal + 1 : rawMax;
  const span = maxVal - minVal;

  const coords = data.map((point, index) => {
    const x = data.length === 1 ? padX + plotW / 2 : padX + (index / (data.length - 1)) * plotW;
    const normalized = ((Number.isFinite(point.value) ? point.value : 0) - minVal) / span;
    const y = padTop + plotH - normalized * plotH;
    return { x, y, point };
  });

  const linePath = coords
    .map((coord, idx) => `${idx === 0 ? "M" : "L"}${coord.x.toFixed(2)},${coord.y.toFixed(2)}`)
    .join(" ");

  const baselineY = padTop + plotH;
  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const areaPath =
    coords.length === 1
      ? `M${(firstCoord.x - 16).toFixed(2)},${baselineY.toFixed(2)} L${(firstCoord.x - 16).toFixed(2)},${firstCoord.y.toFixed(2)} L${(firstCoord.x + 16).toFixed(2)},${firstCoord.y.toFixed(2)} L${(firstCoord.x + 16).toFixed(2)},${baselineY.toFixed(2)} Z`
      : `${linePath} L${lastCoord.x.toFixed(2)},${baselineY.toFixed(2)} L${firstCoord.x.toFixed(2)},${baselineY.toFixed(2)} Z`;

  const resolvedIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < coords.length
      ? activeIndex
      : coords.length - 1;
  const focused = coords[resolvedIndex];

  const midIndex = Math.floor((data.length - 1) / 2);

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="truncate text-ink-3">{focused.point.label}</span>
        <span className="font-mono font-semibold text-ink-1 tabular-nums">
          {valueFormatter(focused.point.value)}
        </span>
      </div>

      <div className="relative w-full" style={{ height }} onMouseLeave={() => setActiveIndex(null)}>
        <svg
          role="img"
          aria-label={ariaLabel}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
        >
          <title>{ariaLabel}</title>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-coral-500)" stopOpacity="0.26" />
              <stop offset="100%" stopColor="var(--color-coral-500)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + plotH * ratio;
            return (
              <line
                key={ratio}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray={ratio === 1 ? undefined : "3 4"}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}

          <path d={areaPath} fill={`url(#${gradientId})`} />

          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--color-coral-500)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          <line
            x1={focused.x}
            x2={focused.x}
            y1={padTop}
            y2={baselineY}
            stroke="var(--color-coral-500)"
            strokeOpacity="0.35"
            strokeWidth="1"
            strokeDasharray="2 3"
            vectorEffect="non-scaling-stroke"
          />

          {coords.map((coord, idx) => {
            const sliceWidth = data.length === 1 ? plotW : plotW / data.length;
            const xStart = data.length === 1 ? padX : Math.max(padX, coord.x - sliceWidth / 2);
            return (
              <rect
                key={`${coord.point.label}-${idx}`}
                x={xStart}
                y={0}
                width={sliceWidth}
                height={height}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setActiveIndex(idx)}
                onFocus={() => setActiveIndex(idx)}
                tabIndex={0}
                aria-label={`${coord.point.label}: ${valueFormatter(coord.point.value)}`}
              />
            );
          })}
        </svg>

        <span
          aria-hidden="true"
          style={{
            left: `${(focused.x / width) * 100}%`,
            top: `${(focused.y / height) * 100}%`,
          }}
          className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel bg-coral-500 ring-4 ring-coral-500/20"
        />
      </div>

      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-ink-3 tabular-nums">
        <span className="truncate">{data[0]?.label}</span>
        {data.length > 2 && <span className="truncate">{data[midIndex]?.label}</span>}
        {data.length > 1 && <span className="truncate">{data[data.length - 1]?.label}</span>}
      </div>
    </div>
  );
}

/** Zero-dependency SVG grouped vertical bar chart with legend and per-group readout. */
export function GroupedBarChart({
  data,
  valueFormatter = defaultFormatter,
  height = 196,
  ariaLabel,
}: GroupedBarChartProps) {
  const [activeGroup, setActiveGroup] = React.useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div
        role="img"
        aria-label={ariaLabel}
        style={{ height }}
        className="flex items-center justify-center rounded-2xl border border-border bg-panel-2/40 text-xs text-ink-3"
      >
        No series data available
      </div>
    );
  }

  const legendMap = new Map<string, { label: string; tone: GroupedBarTone }>();
  let maxVal = 0;
  for (const group of data) {
    for (const item of group.series) {
      if (!legendMap.has(item.key)) {
        legendMap.set(item.key, { label: item.label, tone: item.tone });
      }
      if (Number.isFinite(item.value) && item.value > maxVal) {
        maxVal = item.value;
      }
    }
  }
  const safeMax = maxVal > 0 ? maxVal : 1;
  const legendEntries = Array.from(legendMap.entries());

  const width = 560;
  const padLeft = 48;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = Math.max(height - padTop - padBottom, 60);
  const groupBand = plotW / data.length;

  const inspected =
    activeGroup !== null && activeGroup >= 0 && activeGroup < data.length
      ? data[activeGroup]
      : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {legendEntries.map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5 text-ink-2">
              <span
                className={cn("h-2 w-2 rounded-full", TONE_DOT_CLASS[meta.tone])}
                aria-hidden="true"
              />
              <span>{meta.label}</span>
            </span>
          ))}
        </div>

        {inspected && (
          <div className="flex flex-wrap items-center gap-2.5 font-mono text-[11px] tabular-nums">
            <span className="font-sans font-medium text-ink-3">{inspected.label}</span>
            {inspected.series.map((item) => (
              <span key={item.key} className="text-ink-1">
                {item.label}:{" "}
                <strong className="font-semibold">{valueFormatter(item.value)}</strong>
              </span>
            ))}
          </div>
        )}
      </div>

      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        onMouseLeave={() => setActiveGroup(null)}
      >
        <title>{ariaLabel}</title>

        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + plotH * (1 - ratio);
          const tickVal = maxVal * ratio;
          return (
            <g key={ratio}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth="1"
                strokeDasharray={ratio === 0 ? undefined : "3 4"}
              />
              <text
                x={padLeft - 8}
                y={y + 3}
                textAnchor="end"
                fill="var(--color-ink-3)"
                fontSize="10"
                className="font-mono tabular-nums"
              >
                {valueFormatter(Math.round(tickVal))}
              </text>
            </g>
          );
        })}

        {data.map((group, groupIdx) => {
          const x0 = padLeft + groupIdx * groupBand;
          const innerPad = Math.min(groupBand * 0.18, 12);
          const usableW = Math.max(groupBand - innerPad * 2, 6);
          const count = Math.max(group.series.length, 1);
          const barGap = count > 1 ? 4 : 0;
          const barW = Math.max((usableW - barGap * (count - 1)) / count, 4);
          const isHighlighted = activeGroup === groupIdx;

          return (
            <g
              key={`${group.label}-${groupIdx}`}
              onMouseEnter={() => setActiveGroup(groupIdx)}
              onFocus={() => setActiveGroup(groupIdx)}
              tabIndex={0}
              className="cursor-pointer outline-none"
              aria-label={`${group.label}: ${group.series.map((s) => `${s.label} ${valueFormatter(s.value)}`).join(", ")}`}
            >
              <rect
                x={x0 + 2}
                y={padTop}
                width={Math.max(groupBand - 4, 4)}
                height={plotH}
                rx="6"
                fill="var(--color-panel-2)"
                fillOpacity={isHighlighted ? "0.65" : "0"}
                className="transition-opacity duration-150 motion-reduce:transition-none"
              />

              {group.series.map((item, sIdx) => {
                const safeVal = Number.isFinite(item.value) ? Math.max(item.value, 0) : 0;
                const barH = (safeVal / safeMax) * plotH;
                const x = x0 + innerPad + sIdx * (barW + barGap);
                const y = padTop + plotH - barH;
                return (
                  <rect
                    key={item.key}
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(barH, safeVal > 0 ? 2 : 0)}
                    rx="3"
                    fill={TONE_FILL[item.tone]}
                    fillOpacity={activeGroup === null || isHighlighted ? 0.92 : 0.45}
                    className="transition-opacity duration-150 motion-reduce:transition-none"
                  />
                );
              })}

              <text
                x={x0 + groupBand / 2}
                y={height - 6}
                textAnchor="middle"
                fill="var(--color-ink-3)"
                fontSize="10"
                className="font-mono"
              >
                {group.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Zero-dependency SVG proportional horizontal segmented bar with tabular percentage legend. */
export function HorizontalSegmentedBar({ segments, ariaLabel }: HorizontalSegmentedBarProps) {
  const clipId = React.useId();
  const normalized = segments.map((segment) => ({
    ...segment,
    value: Number.isFinite(segment.value) ? Math.max(segment.value, 0) : 0,
  }));
  const total = normalized.reduce((sum, segment) => sum + segment.value, 0);

  const nonZero = normalized.filter((segment) => segment.value > 0);
  const trackWidth = 400;
  const trackHeight = 12;
  const gap = nonZero.length > 1 ? 3 : 0;
  const availableWidth = Math.max(trackWidth - gap * Math.max(nonZero.length - 1, 0), 1);

  let cursorX = 0;
  const rects = nonZero.map((segment, index) => {
    const width = total > 0 ? (segment.value / total) * availableWidth : 0;
    const x = cursorX;
    cursorX += width + (index < nonZero.length - 1 ? gap : 0);
    return { segment, x, width };
  });

  return (
    <div className="space-y-3">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${trackWidth} ${trackHeight}`}
        preserveAspectRatio="none"
        className="h-3 w-full overflow-hidden rounded-full"
      >
        <title>{ariaLabel}</title>
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width={trackWidth} height={trackHeight} rx={trackHeight / 2} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <rect x="0" y="0" width={trackWidth} height={trackHeight} fill="var(--color-panel-2)" />
          {rects.map(({ segment, x, width }, idx) => (
            <rect
              key={`${segment.label}-${idx}`}
              x={x}
              y="0"
              width={Math.max(width, 2)}
              height={trackHeight}
              fill={TONE_FILL[segment.tone]}
            />
          ))}
        </g>
      </svg>

      {normalized.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {normalized.map((segment, idx) => {
            const pct = total > 0 ? Math.round((segment.value / total) * 100) : 0;
            return (
              <div key={`${segment.label}-${idx}`} className="inline-flex items-center gap-1.5">
                <span
                  className={cn("h-2 w-2 shrink-0 rounded-full", TONE_DOT_CLASS[segment.tone])}
                  aria-hidden="true"
                />
                <span className="text-ink-2">{segment.label}</span>
                <span className="font-mono font-semibold text-ink-1 tabular-nums">
                  {defaultFormatter(segment.value)}
                </span>
                <span className="font-mono text-[11px] text-ink-3 tabular-nums">({pct}%)</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
