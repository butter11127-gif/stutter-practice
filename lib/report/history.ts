// 練習紀錄頁的計算：每分鐘不流暢次數、折線圖的資料。

import type { ReportNumbers } from "./build.ts";
import type { SoundCount } from "./sounds.ts";
import type { PracticeReport } from "./types.ts";

/** 每分鐘不流暢次數＝（長停頓＋重複＋贅字＋延長音）÷ 說話分鐘；沒說話回傳 null */
export function disfluencyPerMin(n: ReportNumbers): number | null {
  if (!n.speakingSec || n.speakingSec <= 0) return null;
  const total = n.longPauses + n.repeats + n.fillers + (n.prolongs ?? 0);
  return Math.round((total / (n.speakingSec / 60)) * 10) / 10;
}

/** 最近 recent 次練習的「容易卡住的音」加總，次數多的在前，最多 n 個；例字去掉重複、最多 6 個 */
export function totalSounds(reports: PracticeReport[], n: number, recent = 20): SoundCount[] {
  const latest = [...reports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, recent);
  const map = new Map<string, SoundCount>();
  for (const r of latest)
    for (const s of r.sounds ?? []) {
      const t = map.get(s.symbol) ?? { symbol: s.symbol, count: 0, examples: [] };
      t.count += s.count;
      for (const ex of s.examples) if (!t.examples.includes(ex) && t.examples.length < 6) t.examples.push(ex);
      map.set(s.symbol, t);
    }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, n);
}

export type ChartKind = "perMin" | "pauses" | "marks";
export type ChartPoint = { id: string; createdAt: string; sample: boolean; values: Record<string, number> };

/** 折線圖資料：由舊到新，最多最近 max 筆 */
export function chartPoints(reports: PracticeReport[], kind: ChartKind, max = 20): ChartPoint[] {
  const points: ChartPoint[] = [];
  for (const r of [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const n = r.numbers;
    let values: Record<string, number>;
    if (kind === "perMin") {
      const v = disfluencyPerMin(n);
      if (v === null) continue;
      values = { perMin: v };
    } else if (kind === "pauses") values = { longPauses: n.longPauses };
    else values = { repeats: n.repeats, fillers: n.fillers, prolongs: n.prolongs ?? 0 };
    points.push({ id: r.id, createdAt: r.createdAt, sample: !!r.sample, values });
  }
  return points.slice(-max);
}
