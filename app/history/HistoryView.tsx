"use client";

// 練習紀錄：折線圖（三種切換）＋過去每次練習的列表＋範例資料。

import { ChevronRightIcon, ScenarioIcon } from "@/components/icons";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import LineChart, { type Series } from "@/components/LineChart";
import { chartPoints, totalSounds, type ChartKind } from "@/lib/report/history";
import { addSampleReports, clearSampleReports, listReports } from "@/lib/report/storage";
import type { PracticeReport } from "@/lib/report/types";
import { findScenario } from "@/lib/scenarios";

const CHARTS: { kind: ChartKind; label: string; unit: string; series: Series[] }[] = [
  { kind: "pauses", label: "長停頓", unit: "次", series: [{ key: "longPauses", label: "長停頓", color: "#c46f4c" }] },
  {
    kind: "marks",
    label: "重複／贅字／延長音",
    unit: "次",
    series: [
      { key: "repeats", label: "重複", color: "#c46a1c" },
      { key: "fillers", label: "贅字", color: "#3b78c4" },
      { key: "prolongs", label: "延長音", color: "#3a9a64" },
    ],
  },
];

function when(iso: string) {
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 最近 20 次練習加起來，最容易卡住的開頭音 */
function SoundsCard({ reports }: { reports: PracticeReport[] }) {
  const sounds = totalSounds(reports, 5);
  const recent = Math.min(reports.length, 20);
  return (
    <section className="card mt-6 p-4 sm:p-6" aria-label="容易卡住的音">
      <h2 className="font-bold">容易卡住的音</h2>
      <p className="text-sm text-muted">最近 {recent} 次練習加起來（重複、卡住、延長音的那個字開頭的音）</p>
      {sounds.length ? (
        <ul className="mt-3 space-y-2">
          {sounds.map((s) => (
            <li key={s.symbol} className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-2xl font-bold">
                {s.symbol}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-bold">{s.count} 次</span>
                <span className="ml-2 text-sm text-muted">{s.examples.join("、")}</span>
                <span className="mt-1 block h-1.5 rounded-full bg-background">
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${(s.count / sounds[0].count) * 100}%` }}
                  />
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-muted">目前還沒有特別容易卡住的音。</p>
      )}
    </section>
  );
}

export default function HistoryView() {
  const [reports, setReports] = useState<PracticeReport[] | null>(null);
  const [kind, setKind] = useState<ChartKind>("pauses");
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    listReports()
      .then((ps) => setReports(ps.map((p) => p.report)))
      .catch(() => {
        setFailed(true);
        setReports([]);
      });
  }, []);
  useEffect(load, [load]);

  if (!reports) return <p className="mt-6 text-muted">讀取中…</p>;
  const chart = CHARTS.find((c) => c.kind === kind)!;
  const points = chartPoints(reports, kind);
  const hasSample = reports.some((r) => r.sample);
  const btn = "rounded-full border-2 border-line bg-surface px-4 py-2 text-sm font-bold transition-colors hover:border-accent/50";

  return (
    <>
      {failed && <p className="mt-4 text-sm text-muted">這個瀏覽器不能讀取練習紀錄（例如無痕模式）。</p>}
      {reports.length === 0 ? (
        <div className="card mt-6 p-6 text-center">
          <svg viewBox="0 0 24 24" className="mx-auto h-14 w-14 text-muted" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
            <path d="M14 3v5h5M9 13h6M9 17h6" />
          </svg>
          <p className="mt-3 text-lg font-bold">目前尚無練習紀錄</p>
          <p className="mt-1 text-muted">完成一次練習後，紀錄將會顯示在這裡。</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/" className="rounded-full bg-accent px-6 py-3 text-lg font-bold text-white hover:bg-accent-strong">
              去練習
            </Link>
            <button type="button" className={btn} onClick={() => void addSampleReports().then(load)}>
              載入範例資料
            </button>
          </div>
        </div>
      ) : (
        <>
          <SoundsCard reports={reports} />

          <section className="card mt-4 p-4 sm:p-6" aria-label="變化趨勢">
            <div className="flex flex-wrap gap-1.5">
              {CHARTS.map((c) => (
                <button
                  key={c.kind}
                  type="button"
                  aria-pressed={c.kind === kind}
                  onClick={() => setKind(c.kind)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors ${
                    c.kind === kind ? "bg-accent-strong text-white" : "bg-background text-muted hover:text-foreground"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <div className="mt-4">
              {points.length ? (
                <LineChart points={points} series={chart.series} unit={chart.unit} />
              ) : (
                <p className="py-8 text-center text-muted">還沒有可以畫的資料。</p>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">
              最近 {points.length} 次練習。
              {hasSample && "空心圈是範例資料。"}
            </p>
          </section>

          <h2 className="mt-8 text-xl font-bold">每一次練習</h2>
          <ul className="mt-3 space-y-3">
            {[...reports]
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((r) => {
                const s = findScenario(r.scenarioId);
                const top = r.sounds?.[0];
                return (
                  <li key={r.id}>
                    <Link href={`/history/${encodeURIComponent(r.id)}`} className="card flex items-center gap-4 p-4 transition-transform hover:-translate-y-0.5">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-brand">
                        <ScenarioIcon id={s?.id} className="h-6 w-6" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-bold">{s?.title ?? "練習"}</span>
                          {r.sample && <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted">範例</span>}
                          <span className="text-sm text-muted">{when(r.createdAt)}</span>
                        </span>
                        <span className="mt-0.5 block text-sm text-muted">
                          長停頓 {r.numbers.longPauses}・重複 {r.numbers.repeats}・贅字 {r.numbers.fillers}・延長音 {r.numbers.prolongs ?? 0}
                          {top && `・容易卡住：${top.symbol}（${top.examples.slice(0, 3).join("、")}）`}
                        </span>
                      </span>
                      <ChevronRightIcon className="h-6 w-6 shrink-0 text-muted" />
                    </Link>
                  </li>
                );
              })}
          </ul>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className={btn} onClick={() => void addSampleReports().then(load)}>
              載入範例資料
            </button>
            {hasSample && (
              <button type="button" className={btn} onClick={() => void clearSampleReports().then(load)}>
                清除範例資料
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
