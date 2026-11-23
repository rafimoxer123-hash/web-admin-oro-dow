import { useId } from "react";

export interface ChartSeries {
  data: readonly number[];
  color: string;
  fill?: boolean;
}

interface Props {
  series: ChartSeries[];
  xLabels: readonly string[];
  yLabels: readonly string[];
  max: number;
  ariaLabel: string;
}

const W = 640;
const H = 190;
const PAD_L = 62;
const PAD_R = 4;
const PAD_T = 6;
const PAD_B = 6;

// Kurva halus (Catmull-Rom → Bézier)
function smooth(pts: [number, number][]) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

export function AreaChart({ series, xLabels, yLabels, max, ariaLabel }: Props) {
  const uid = useId().replace(/:/g, "");
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const n = xLabels.length;
  const x = (i: number) => PAD_L + (plotW * i) / (n - 1);
  const y = (v: number) => PAD_T + plotH - (v / max) * plotH;

  return (
    <svg viewBox={`0 0 ${W} ${H + 26}`} role="img" aria-label={ariaLabel} className="h-auto w-full">
      <defs>
        {series.map((s, i) => (
          <linearGradient key={i} id={`${uid}-g${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.color} stopOpacity="0.14" />
            <stop offset="100%" stopColor={s.color} stopOpacity="0" />
          </linearGradient>
        ))}
      </defs>

      {yLabels.map((l, i) => {
        const gy = PAD_T + (plotH * i) / (yLabels.length - 1);
        return (
          <g key={l}>
            <line x1={PAD_L} x2={W - PAD_R} y1={gy} y2={gy} stroke="#e6e9e7" />
            <text x={PAD_L - 12} y={gy + 4} textAnchor="end" fontSize="11" fill="#6b7770">
              {l}
            </text>
          </g>
        );
      })}

      {series.map((s, i) => {
        const pts = s.data.map((v, k) => [x(k), y(v)] as [number, number]);
        const line = smooth(pts);
        return (
          <g key={i}>
            {s.fill && <path d={`${line}L${x(n - 1)},${PAD_T + plotH}L${x(0)},${PAD_T + plotH}Z`} fill={`url(#${uid}-g${i})`} />}
            <path d={line} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" />
          </g>
        );
      })}

      {xLabels.map((l, i) => (
        <text key={l} x={x(i)} y={H + 18} textAnchor="middle" fontSize="11" fill="#6b7770">
          {l}
        </text>
      ))}
    </svg>
  );
}
