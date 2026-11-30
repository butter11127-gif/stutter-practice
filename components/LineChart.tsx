"use client";

// 簡單的折線圖（自己畫的 SVG）：橫軸是每次練習（依時間），滑鼠或手指移上去看那一次的數字。
// 範例資料的點用空心圈。兩條線以上才顯示圖例。

import { useState } from "react";
import type { ChartPoint } from "@/lib/report/history";

export type Series = { key: string; label: string; color: string };

const W = 480;
const H = 250;
const PAD = { left: 34, right: 14, top: 14, bottom: 30 };

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const step = v <= 10 ? 2 : v <= 20 ? 5 : 10;
  return Math.ceil(v / step) * step;
}

const md = (iso: string) => {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};

export default function LineChart({ points, series, unit }: { points: ChartPoint[]; series: Series[]; unit: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...points.flatMap((p) => series.map((s) => p.values[s.key] ?? 0))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const labelIdx = points.length <= 1 ? [0] : [0, points.length - 1];

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((_, i) => {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    });
    setHover(best);
  }

  const hp = hover !== null ? points[hover] : null;
  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full touch-none"
          role="img"
          aria-label={`${series.map((s) => s.label).join("、")}的變化（${unit}）`}
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize={14} fill="var(--muted)">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {labelIdx.map((i) => (
            <text key={i} x={x(i)} y={H - 8} textAnchor={points.length > 1 ? (i === 0 ? "start" : "end") : "middle"} fontSize={14} fill="var(--muted)">
              {md(points[i].createdAt)}
            </text>
          ))}
          {hp && <line x1={x(hover!)} x2={x(hover!)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--muted)" strokeWidth={1} strokeDasharray="3 3" />}
          {series.map((s) => (
            <g key={s.key}>
              {points.length > 1 && (
                <polyline
                  points={points.map((p, i) => `${x(i)},${y(p.values[s.key] ?? 0)}`).join(" ")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {points.map((p, i) => (
                <circle
                  key={p.id}
                  cx={x(i)}
                  cy={y(p.values[s.key] ?? 0)}
                  r={hover === i ? 6 : 4.5}
                  fill={p.sample ? "var(--surface)" : s.color}
                  stroke={p.sample ? s.color : "var(--surface)"}
                  strokeWidth={2}
                />
              ))}
            </g>
          ))}
        </svg>
        {hp && (
          <div
            className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-line bg-surface px-3 py-2 text-sm shadow-lg"
            style={{ left: `${(x(hover!) / W) * 100}%` }}
          >
            <p className="font-bold">
              {md(hp.createdAt)}
              {hp.sample && <span className="ml-1 text-xs font-normal text-muted">範例</span>}
            </p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center gap-1.5 whitespace-nowrap">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} aria-hidden />
                {s.label} {hp.values[s.key] ?? 0} {unit}
              </p>
            ))}
          </div>
        )}
      </div>
      <table className="sr-only">
        <caption>{series.map((s) => s.label).join("、")}</caption>
        <thead>
          <tr>
            <th>日期</th>
            {series.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.id}>
              <td>{md(p.createdAt)}{p.sample ? "（範例）" : ""}</td>
              {series.map((s) => (
                <td key={s.key}>{p.values[s.key] ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
