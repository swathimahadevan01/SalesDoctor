import type { DropDiagnostics } from "../lib/salesEngine";

interface DropWaterfallChartProps {
  diagnostics: DropDiagnostics;
}

function fmtCompactMoney(n: number): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : n > 0 ? "+" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

function fmtAbsoluteMoney(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(abs / 1_000).toFixed(1)}K`;
  return `$${abs.toFixed(0)}`;
}

export function DropWaterfallChart({ diagnostics }: DropWaterfallChartProps) {
  const steps = diagnostics.waterfallSteps;
  const width = 640;
  const height = 270;
  const padL = 56;
  const padR = 18;
  const padT = 32;
  const padB = 50;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allYValues = steps.flatMap((s) => [s.start, s.end, 0]);
  const maxVal = Math.max(...allYValues, 1) * 1.12;
  const minVal = Math.min(0, ...allYValues);
  const span = Math.max(1, maxVal - minVal);

  const yAt = (val: number) => padT + plotH - ((val - minVal) / span) * plotH;
  const colW = plotW / Math.max(1, steps.length);
  const barW = Math.min(54, colW * 0.58);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + t * span);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">
            Revenue Drop Bridge
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Exact dollar attribution from {diagnostics.baselineLabel} to{" "}
            {diagnostics.targetLabel} by top SKU drivers
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-600">
          Volume:{" "}
          <span
            className={
              diagnostics.volumeEffectDollar < 0
                ? "text-red-600 font-semibold"
                : "text-emerald-600 font-semibold"
            }
          >
            {fmtCompactMoney(diagnostics.volumeEffectDollar)}
          </span>
          <span className="mx-1.5 text-slate-300">·</span>
          Price/Mix:{" "}
          <span
            className={
              diagnostics.priceMixEffectDollar < 0
                ? "text-red-600 font-semibold"
                : "text-emerald-600 font-semibold"
            }
          >
            {fmtCompactMoney(diagnostics.priceMixEffectDollar)}
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="Revenue Drop Waterfall Bridge"
      >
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
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {fmtAbsoluteMoney(val)}
              </text>
            </g>
          );
        })}

        {steps.map((step, i) => {
          const cx = padL + i * colW + colW / 2;
          const x = cx - barW / 2;
          const topVal = Math.max(step.start, step.end);
          const botVal = Math.min(step.start, step.end);
          const yTop = yAt(topVal);
          const yBot = yAt(botVal);
          const rectH = Math.max(3, yBot - yTop);

          const fill =
            step.kind === "baseline"
              ? "#0F172A"
              : step.kind === "target"
                ? "#334155"
                : step.kind === "negative"
                  ? "#DC2626"
                  : "#16A34A";

          const nextStep = steps[i + 1];
          const connectorY = yAt(step.end);

          const valueLabel =
            step.kind === "baseline" || step.kind === "target"
              ? fmtAbsoluteMoney(step.value)
              : fmtCompactMoney(step.value);

          const words = step.label.split(" ");
          const line1 = words.slice(0, 2).join(" ");
          const line2 = words.slice(2).join(" ");

          return (
            <g key={i}>
              {nextStep && nextStep.kind !== "target" && (
                <line
                  x1={x + barW}
                  y1={connectorY}
                  x2={padL + (i + 1) * colW + colW / 2 - barW / 2}
                  y2={connectorY}
                  stroke="#CBD5E1"
                  strokeDasharray="2 2"
                  strokeWidth={1}
                />
              )}

              <rect
                x={x}
                y={yTop}
                width={barW}
                height={rectH}
                rx={3}
                fill={fill}
              />

              <text
                x={cx}
                y={yTop - 7}
                textAnchor="middle"
                className={`text-[11px] font-mono tabular-nums font-semibold ${
                  step.kind === "negative"
                    ? "fill-red-600"
                    : step.kind === "positive"
                      ? "fill-emerald-600"
                      : "fill-slate-800"
                }`}
              >
                {valueLabel}
              </text>

              <text
                x={cx}
                y={padT + plotH + 17}
                textAnchor="middle"
                className="fill-slate-600 text-[10.5px]"
              >
                {line1}
              </text>
              {line2 && (
                <text
                  x={cx}
                  y={padT + plotH + 30}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px]"
                >
                  {line2}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
