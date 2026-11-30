// 練習紀錄的計算和範例資料。跑法：npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { chartPoints, disfluencyPerMin, totalSounds } from "./history.ts";
import { makeSampleReports } from "./samples.ts";
import type { PracticeReport } from "./types.ts";

const nums = (o: Partial<PracticeReport["numbers"]>): PracticeReport["numbers"] => ({
  speakingSec: 60, charsPerMin: 150, longPauses: 0, repeats: 0, fillers: 0, prolongs: 0, ...o,
});

function report(createdAt: string, n: Partial<PracticeReport["numbers"]>, sample = false): PracticeReport {
  return {
    id: createdAt, createdAt, scenarioId: "restaurant", levelId: "realistic", sample,
    numbers: nums(n), sounds: [], issues: [], userText: {}, simplified: false,
    feedback: { good: [], tip: "" }, lines: [],
  };
}

test("每分鐘不流暢：四種加起來除以說話分鐘", () => {
  assert.equal(disfluencyPerMin(nums({ speakingSec: 30, longPauses: 1, repeats: 2, fillers: 1, prolongs: 1 })), 10);
});

test("每分鐘不流暢：沒說話回傳 null；舊紀錄沒有延長音當 0", () => {
  assert.equal(disfluencyPerMin(nums({ speakingSec: 0, repeats: 3 })), null);
  const old = { speakingSec: 60, charsPerMin: 1, longPauses: 1, repeats: 1, fillers: 1 } as PracticeReport["numbers"];
  assert.equal(disfluencyPerMin(old), 3);
});

test("圖表資料：由舊到新、最多最近 20 筆、帶範例標記", () => {
  const rs = Array.from({ length: 25 }, (_, i) =>
    report(new Date(Date.UTC(2026, 10, 1 + i)).toISOString(), { longPauses: i }, i % 2 === 0),
  ).reverse();
  const pts = chartPoints(rs, "pauses");
  assert.equal(pts.length, 20);
  assert.equal(pts[0].values.longPauses, 5);
  assert.equal(pts[19].values.longPauses, 24);
  assert.equal(pts[19].sample, true);
});

test("圖表資料：重複／贅字／延長音三條線；每分鐘不流暢跳過沒說話的紀錄", () => {
  const rs = [
    report("2026-11-02T00:00:00Z", { repeats: 2, fillers: 1, prolongs: 3 }),
    report("2026-11-01T00:00:00Z", { speakingSec: 0, repeats: 1 }),
  ];
  assert.deepEqual(chartPoints(rs, "marks").at(-1)?.values, { repeats: 2, fillers: 1, prolongs: 3 });
  assert.equal(chartPoints(rs, "perMin").length, 1);
});

test("容易卡住的音：把最近幾次練習加總，次數多的在前，例字不重複", () => {
  const a = report("2026-11-01T00:00:00Z", {});
  a.sounds = [{ symbol: "ㄉ", count: 2, examples: ["訂", "點"] }, { symbol: "ㄨ", count: 1, examples: ["我"] }];
  const b = report("2026-11-02T00:00:00Z", {});
  b.sounds = [{ symbol: "ㄉ", count: 3, examples: ["訂", "多", "訂"] }];
  const c = report("2026-11-03T00:00:00Z", {});
  delete (c as Partial<PracticeReport>).sounds; // 舊紀錄可能沒有
  assert.deepEqual(totalSounds([a, b, c], 5), [
    { symbol: "ㄉ", count: 5, examples: ["訂", "多", "點"] }, // 例字從最近一次的開始
    { symbol: "ㄨ", count: 1, examples: ["我"] },
  ]);
});

test("容易卡住的音：只算最近 max 次", () => {
  const old = report("2026-10-01T00:00:00Z", {});
  old.sounds = [{ symbol: "ㄅ", count: 9, examples: ["不"] }];
  const now = report("2026-11-01T00:00:00Z", {});
  now.sounds = [{ symbol: "ㄉ", count: 1, examples: ["訂"] }];
  assert.deepEqual(totalSounds([old, now], 5, 1).map((s) => s.symbol), ["ㄉ"]);
});

test("範例資料：6 筆、都標範例、每分鐘不流暢逐漸減少", () => {
  const s = makeSampleReports(new Date("2026-12-01T12:00:00Z"));
  assert.equal(s.length, 6);
  assert.ok(s.every((r) => r.sample));
  const per = chartPoints(s, "perMin").map((p) => p.values.perMin);
  for (let i = 1; i < per.length; i++) assert.ok(per[i] < per[i - 1], `第 ${i} 筆要比前一筆少`);
  assert.ok(s.every((r) => r.scenarioId === "restaurant" || r.scenarioId === "client-call"));
});
