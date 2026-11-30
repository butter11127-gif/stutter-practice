// 「載入範例資料」：6 筆明顯標示「範例」的練習紀錄，呈現逐漸進步的趨勢（比賽展示用）。
// 想改內容改這個檔案。範例沒有錄音。

import type { Issue } from "./build.ts";
import type { PracticeReport } from "./types.ts";

type Seed = {
  daysAgo: number;
  scenarioId: "restaurant" | "client-call";
  sec: number;
  rate: number;
  pauses: number;
  repeats: number;
  fillers: number;
  prolongs: number;
  sounds: [string, number, string[]][];
  good: string;
  tip: string;
  issue: string;
};

// 每分鐘不流暢：12.0 → 10.0 → 8.0 → 6.6 → 5.3 → 4.0
const SEEDS: Seed[] = [
  { daysAgo: 13, scenarioId: "restaurant", sec: 60, rate: 128, pauses: 4, repeats: 4, fillers: 3, prolongs: 1, sounds: [["ㄉ", 3, ["訂", "點", "多"]], ["ㄨ", 2, ["我", "五"]]], good: "第一次挑戰「真實」難度就完整練完了。", tip: "ㄉ 開頭的字，第一個字輕輕地說。", issue: "我我我想訂位" },
  { daysAgo: 11, scenarioId: "client-call", sec: 72, rate: 135, pauses: 3, repeats: 4, fillers: 3, prolongs: 2, sounds: [["ㄉ", 2, ["訂", "單"]], ["ㄐ", 2, ["交", "就"]]], good: "被對方催促時，你還是把數量完整說出來了。", tip: "開口前先輕輕吐一口氣。", issue: "那個，交貨日期是禮——拜五" },
  { daysAgo: 8, scenarioId: "restaurant", sec: 60, rate: 140, pauses: 2, repeats: 3, fillers: 2, prolongs: 1, sounds: [["ㄉ", 2, ["訂", "點"]]], good: "對方猜錯日期時，你馬上說「不是，是禮拜六」。", tip: "卡住時先停一下、吸口氣，再重新開始。", issue: "我想訂，訂這個禮拜六" },
  { daysAgo: 6, scenarioId: "client-call", sec: 82, rate: 146, pauses: 2, repeats: 3, fillers: 3, prolongs: 1, sounds: [["ㄕ", 2, ["數", "是"]]], good: "主動說明「請給我一點時間」，對方也願意等你。", tip: "句子開頭不用急著接「嗯」，可以安靜一下再說。", issue: "嗯，數量是五十箱" },
  { daysAgo: 3, scenarioId: "restaurant", sec: 68, rate: 152, pauses: 1, repeats: 2, fillers: 2, prolongs: 1, sounds: [["ㄉ", 1, ["點"]], ["ㄙ", 1, ["四"]]], good: "電話號碼一次就說完整，很清楚。", tip: "一句話分成短短幾段說，比較不容易卡住。", issue: "晚上七——點，四個人" },
  { daysAgo: 1, scenarioId: "client-call", sec: 75, rate: 158, pauses: 1, repeats: 1, fillers: 2, prolongs: 1, sounds: [["ㄍ", 1, ["公"]]], good: "被打斷後，你接著把自己的話說完了。", tip: "第一個字輕輕地、慢慢地說。", issue: "我是，公司的業務" },
];

function issueOf(text: string, id: number): Issue {
  return { parts: [{ who: "user", lineId: id, pieces: [{ text }], pausesNoPosition: 0 }] };
}

export function makeSampleReports(now: Date): PracticeReport[] {
  return SEEDS.map((s, i) => {
    const at = new Date(now.getTime() - s.daysAgo * 86400000);
    at.setHours(20, 10 + i * 7, 0, 0);
    return {
      id: `sample-${i + 1}`,
      createdAt: at.toISOString(),
      scenarioId: s.scenarioId,
      levelId: "realistic",
      sample: true,
      numbers: { speakingSec: s.sec, charsPerMin: s.rate, longPauses: s.pauses, repeats: s.repeats, fillers: s.fillers, prolongs: s.prolongs },
      sounds: s.sounds.map(([symbol, count, examples]) => ({ symbol, count, examples })),
      issues: [issueOf(s.issue, 2)],
      userText: { 2: s.issue },
      simplified: false,
      feedback: { good: [s.good], tip: s.tip },
      lines: [{ id: 2, who: "user", text: s.issue }],
    };
  });
}
