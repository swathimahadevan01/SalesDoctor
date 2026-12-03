import { useState } from "react";
import type { MonthlyMetric } from "../lib/salesEngine";

interface MonthlyTrendChartProps {
  series: MonthlyMetric[];
  baselineMonth: string;
  targetMonth: string;
  onSelectTargetMonth: (monthKey: string) => void;
}

function fmtCompactMoney(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}₹${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}₹${(abs / 1_000).toFixed(1)}K`;
  return `${sign}₹${abs.toFixed(0)}`;
}

function fmtFullMoney(n: number): string {
  const abs = Math.abs(n);
  const formatted = abs.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return n < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

export function MonthlyTrendChart({
  series,
  baselineMonth,
  targetMonth,
  onSelectTargetMonth,
}: MonthlyTrendChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (series.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
        No monthly records available to plot.
      </div>
    );
  }

  const width = 720;
  const height = 270;
  const padL = 62;
  const padR = 24;
  const padT = 24;
  const padB = 46;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const revenues = series.map((d) => d.revenue);
  const maxRev = Math.max(...revenues) * 1.12;
  const minRev = Math.max(0, Math.min(...revenues) * 0.72);
  const span = Math.max(1, maxRev - minRev);

  const xAt = (i: number) =>
    series.length === 1 ? padL + plotW / 2 : padL + (i / (series.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - ((val - minRev) / span) * plotH;

  const points = series.map((d, i) => ({ x: xAt(i), y: yAt(d.revenue), data: d, i }));
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minRev + t * span);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Monthly Revenue Trajectory
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Click any month node to inspect its month-over-month drop attribution
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-900 inline-block" />
            Baseline
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-600 inline-block" />
            Selected Target
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="Monthly Revenue Trajectory Chart"
        >
          <defs>
            <linearGradient id="sd-rev-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Gridlines & Y-Axis Labels */}
          {yTicks.map((val, idx) => {
            const y = yAt(val);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={idx === 0 ? undefined : "3 3"}
                  strokeWidth={1}
                />
                <text
                  x={padL - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[11px] font-mono tabular-nums"
                >
                  {fmtCompactMoney(val)}
                </text>
              </g>
            );
          })}

          {/* Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#sd-rev-area)" />}
          <path
            d={linePath}
            fill="none"
            stroke="#1E293B"
            strokeWidth={2.25}
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* Interactive Segment Highlight between Baseline and Target */}
          {points.map((p) => {
            const isTarget = p.data.monthKey === targetMonth;
            const isBaseline = p.data.monthKey === baselineMonth;
            const isNegative = (p.data.momDeltaDollar ?? 0) < 0;
            const isHovered = hoveredIdx === p.i;

            return (
              <g
                key={p.data.monthKey}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(p.i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => {
                  if (p.i > 0) onSelectTargetMonth(p.data.monthKey);
                }}
              >
                {/* Vertical guide on hover or target */}
                {(isTarget || isHovered) && (
                  <line
                    x1={p.x}
                    y1={padT}
                    x2={p.x}
                    y2={padT + plotH}
                    stroke={isTarget ? "#DC2626" : "#94A3B8"}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}

                {/* Invisible wider hit target */}
                <circle cx={p.x} cy={p.y} r={16} fill="transparent" />

                {/* Node */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isTarget || isBaseline || isHovered ? 5.5 : 4}
                  fill={
                    isTarget
                      ? "#DC2626"
                      : isBaseline
                        ? "#0F172A"
                        : isNegative
                          ? "#EF4444"
                          : "#2563EB"
                  }
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />

                {/* X-Axis Month Label */}
                <text
                  x={p.x}
                  y={padT + plotH + 18}
                  textAnchor="middle"
                  className={`text-[11px] font-mono tabular-nums ${
                    isTarget
                      ? "fill-red-600 font-semibold"
                      : isBaseline
                        ? "fill-slate-900 font-semibold"
                        : "fill-slate-500"
                  }`}
                >
                  {p.data.monthLabel.split(" ")[0]}
                </text>

                {/* MoM % under month */}
                {p.data.momDeltaPct !== null && (
                  <text
                    x={p.x}
                    y={padT + plotH + 33}
                    textAnchor="middle"
                    className={`text-[10px] font-mono tabular-nums ${
                      p.data.momDeltaPct < 0 ? "fill-red-600" : "fill-emerald-600"
                    }`}
                  >
                    {p.data.momDeltaPct >= 0 ? "+" : ""}
                    {p.data.momDeltaPct.toFixed(1)}%
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {activePoint && (
          <div
            className="pointer-events-none absolute top-2 right-2 bg-slate-900 text-white rounded-lg px-3 py-2 text-xs shadow-sm border border-slate-800"
          >
            <div className="font-semibold text-slate-100">
              {activePoint.data.monthLabel}
            </div>
            <div className="mt-1 space-y-0.5 font-mono tabular-nums text-[11px] text-slate-300">
              <div>Revenue: {fmtFullMoney(activePoint.data.revenue)}</div>
              <div>Units: {activePoint.data.units.toLocaleString()}</div>
              {activePoint.data.momDeltaDollar !== null && (
                <div
                  className={
                    activePoint.data.momDeltaDollar < 0
                      ? "text-red-300"
                      : "text-emerald-300"
                  }
                >
                  MoM: {fmtFullMoney(activePoint.data.momDeltaDollar)} (
                  {activePoint.data.momDeltaPct! >= 0 ? "+" : ""}
                  {activePoint.data.momDeltaPct}%)
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
