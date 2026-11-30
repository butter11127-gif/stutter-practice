// 練習報告的計算規則。跑法：npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { countChars, insertPauses, parseListened, parseTagged, plausibleTranscript, ruleMark, type Piece } from "./pieces.ts";
import { firstSound, topSounds } from "./sounds.ts";
import { buildReport, isCutByRule, issueToText, type ReportInput } from "./build.ts";
import { wordsFromInteraction } from "./words.ts";
import { pcmToWav } from "./wav.ts";

test("錄音包成 WAV：檔頭 44 bytes、16kHz、單聲道、16-bit", async () => {
  const blob = pcmToWav(new Int16Array([1, -1, 300]), 16000);
  assert.equal(blob.type, "audio/wav");
  const v = new DataView(await blob.arrayBuffer());
  assert.equal(v.byteLength, 44 + 6);
  const tag = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((k) => v.getUint8(o + k)));
  assert.equal(tag(0), "RIFF");
  assert.equal(tag(8), "WAVE");
  assert.equal(v.getUint16(22, true), 1);
  assert.equal(v.getUint32(24, true), 16000);
  assert.equal(v.getUint16(34, true), 16);
  assert.equal(v.getUint32(40, true), 6);
  assert.equal(v.getInt16(46, true), -1);
});

test("轉文字回傳的字時間：去標點、轉繁體、秒數轉數字", () => {
  const result = {
    steps: [
      {
        content: [
          {
            text: "恩，我想定。这个",
            annotations: [
              { type: "word_info", text: "恩，", start_offset: "0.200s", end_offset: "0.500s" },
              { type: "word_info", text: "我", start_offset: "0.600s", end_offset: "0.700s" },
              { type: "word_info", text: "定。", start_offset: "1s", end_offset: "1.400s" },
              { type: "word_info", text: "这", start_offset: "4.200s", end_offset: "4.400s" },
              { type: "other", text: "x" },
            ],
          },
        ],
      },
    ],
  };
  const toTw = (s: string) => s.replace("这", "這");
  assert.deepEqual(wordsFromInteraction(result, toTw), [
    { text: "恩", start: 0.2, end: 0.5 },
    { text: "我", start: 0.6, end: 0.7 },
    { text: "定", start: 1, end: 1.4 },
    { text: "這", start: 4.2, end: 4.4 },
  ]);
  assert.deepEqual(wordsFromInteraction({}, toTw), []);
});

const kinds = (ps: Piece[]) => ps.filter((p) => p.kind).map((p) => `${p.kind}:${p.text}`);
const joined = (ps: Piece[]) => ps.map((p) => p.text).join("");

test("字數：只算中文字和數字，不算標點和空白", () => {
  assert.equal(countChars("嗯，我想訂 7 點。"), 6);
  assert.equal(countChars("0912345678"), 10);
});

test("規則版：連續重複的字算一處，中間有逗號也算", () => {
  assert.deepEqual(kinds(ruleMark("我我我想要訂位")), ["repeat:我我我"]);
  assert.deepEqual(kinds(ruleMark("我想定，定，定這個")), ["repeat:定，定，定"]);
  assert.deepEqual(kinds(ruleMark("那個那個我想訂位")).filter((k) => k.startsWith("repeat")), ["repeat:那個那個"]);
});

test("規則版：正常疊字不算重複", () => {
  assert.deepEqual(kinds(ruleMark("謝謝，我想看看菜單")), []);
});

test("規則版：贅字", () => {
  assert.deepEqual(kinds(ruleMark("嗯，那個，就是，我想訂位")), ["filler:嗯", "filler:那個", "filler:就是"]);
  assert.deepEqual(kinds(ruleMark("恩，呃，欸")), ["filler:恩", "filler:呃", "filler:欸"]);
});

test("規則版：切出來的片段接回去要跟原文一樣", () => {
  const t = "嗯，我我我想訂，訂這個禮拜六";
  assert.equal(joined(ruleMark(t)), t);
});

test("AI 標記：解析重複和贅字", () => {
  const ps = parseTagged("[贅字:嗯]，我想[重複:訂訂訂]這個", "嗯，我想訂訂訂這個");
  assert.ok(ps);
  assert.deepEqual(kinds(ps), ["filler:嗯", "repeat:訂訂訂"]);
  assert.equal(joined(ps), "嗯，我想訂訂訂這個");
});

test("AI 標記：拿掉標記後跟原文不一樣就不採用", () => {
  assert.equal(parseTagged("[重複:我我]想要訂位", "我我我想要訂位"), null);
});

test("長停頓：字和字之間超過 1.5 秒，插在後面那個字前面", () => {
  const words = [
    { text: "我", start: 0.6, end: 0.7 },
    { text: "想", start: 0.7, end: 1.0 },
    { text: "訂", start: 1.0, end: 1.4 },
    { text: "這", start: 4.2, end: 4.4 },
    { text: "個", start: 4.4, end: 4.5 },
  ];
  const ps = insertPauses([{ text: "我想訂。這個" }], words, 1.5);
  assert.deepEqual(ps.map((p) => p.kind ?? p.text), ["我想訂。", "pause", "這個"]);
});

test("長停頓：1.5 秒以內不算", () => {
  const words = [
    { text: "我", start: 0, end: 0.2 },
    { text: "想", start: 1.6, end: 1.8 },
  ];
  assert.deepEqual(insertPauses([{ text: "我想" }], words, 1.5), [{ text: "我想" }]);
});

test("長停頓插在標記片段中間時，會把片段切開", () => {
  const words = [
    { text: "訂", start: 0, end: 0.3 },
    { text: "訂", start: 2.0, end: 2.3 },
  ];
  const ps = insertPauses([{ text: "訂訂", kind: "repeat" }], words, 1.5);
  assert.deepEqual(
    ps.map((p) => `${p.kind ?? ""}:${p.text}`),
    ["repeat:訂", "pause:", "repeat:訂"],
  );
});

test("開頭的音：聲母；沒有聲母的字算第一個注音；數字先換成國字", () => {
  assert.equal(firstSound("訂"), "ㄉ");
  assert.equal(firstSound("這"), "ㄓ");
  assert.equal(firstSound("我"), "ㄨ");
  assert.equal(firstSound("一"), "ㄧ");
  assert.equal(firstSound("用"), "ㄩ");
  assert.equal(firstSound("安"), "ㄢ");
  assert.equal(firstSound("兒"), "ㄦ");
  assert.equal(firstSound("4"), "ㄙ");
  assert.equal(firstSound("，"), null);
});

test("容易卡住的音：依次數排，附例字", () => {
  assert.deepEqual(topSounds(["訂", "點", "這", "訂"], 3), [
    { symbol: "ㄉ", count: 3, examples: ["訂", "點", "訂"] },
    { symbol: "ㄓ", count: 1, examples: ["這"] },
  ]);
});

test("被打斷（規則版）：因安靜結束、對方回很短、後面還有你的話", () => {
  assert.equal(isCutByRule(true, "嗯？", true), true);
  assert.equal(isCutByRule(true, "好的，請問總共幾位用餐呢？", true), false);
  assert.equal(isCutByRule(true, "請問哪一天？", true), false);
  assert.equal(isCutByRule(true, "喂？還在嗎？", true), true);
  assert.equal(isCutByRule(true, "嗯，您慢慢說。", true), true);
  assert.equal(isCutByRule(false, "嗯？", true), false);
  assert.equal(isCutByRule(true, "嗯？", false), false);
});

const silent = (sec: number) => Array.from({ length: Math.round(sec / 0.04) }, () => -80);
const loud = (sec: number) => Array.from({ length: Math.round(sec / 0.04) }, () => -20);

function sampleInput(): ReportInput {
  return {
    lines: [
      { id: 1, who: "ai", text: "您好，請問有什麼需要？" },
      { id: 2, who: "user", text: "我我我想訂位" },
      { id: 3, who: "ai", text: "請問哪一天？" },
      { id: 4, who: "user", text: "禮拜" },
      { id: 5, who: "ai", text: "嗯？" },
      { id: 6, who: "user", text: "禮拜六晚上七點" },
      { id: 7, who: "ai", text: "好的，幾位？" },
      { id: 8, who: "user", text: "四個人" },
    ],
    turns: [
      { lineId: 2, text: "我我我想訂位", words: null, chunkDb: [...silent(0.4), ...loud(3), ...silent(1.5)], endedBySilence: true },
      { lineId: 4, text: "禮拜", words: null, chunkDb: [...silent(0.4), ...loud(1), ...silent(1.5)], endedBySilence: true },
      { lineId: 6, text: "禮拜六晚上七點", words: null, chunkDb: [...silent(0.4), ...loud(2), ...silent(1.5)], endedBySilence: true },
      { lineId: 8, text: "四個人", words: null, chunkDb: [...silent(0.4), ...loud(1), ...silent(1.5)], endedBySilence: true },
    ],
    tagged: null,
    cutLineIds: null,
  };
}

test("報告：數字（規則版）", () => {
  const r = buildReport(sampleInput());
  assert.equal(r.simplified, true);
  assert.equal(r.numbers.repeats, 1);
  assert.equal(r.numbers.fillers, 0);
  assert.equal(r.numbers.longPauses, 1); // 「禮拜」被打斷、接著說完
  assert.ok(Math.abs(r.numbers.speakingSec - 7) < 0.3);
  // 6+2+7+3 = 18 字，7 秒 → 約 154 字／分鐘
  assert.ok(Math.abs(r.numbers.charsPerMin - 154) <= 6);
});

test("報告：被打斷的句子跟後半段算同一項，順序是 你／對方／你", () => {
  const r = buildReport(sampleInput());
  assert.equal(r.issues.length, 2);
  const cut = r.issues[1].parts.filter((p) => p.who !== "context");
  assert.deepEqual(cut.map((p) => `${p.who}:${p.lineId}`), ["user:4", "ai:5", "user:6"]);
  assert.deepEqual(r.sounds.map((s) => s.symbol).sort(), ["ㄌ", "ㄨ"]);
});

test("報告：AI 標記不一致的那行退回規則", () => {
  const input = sampleInput();
  input.tagged = { 2: "[重複:我我]想訂位", 6: "禮拜六晚上七點", 8: "四個人", 4: "禮拜" };
  input.cutLineIds = [4];
  const r = buildReport(input);
  assert.equal(r.numbers.repeats, 1); // 第 2 行不一致 → 規則版仍抓到「我我我」
});

test("有狀況的一項轉成純文字（給 AI 寫回饋用）：停頓用⏸，對方的話加括號", () => {
  const r = buildReport(sampleInput());
  assert.equal(issueToText(r.issues[1]), "禮拜（對方：嗯？）禮拜六晚上七點");
  assert.equal(issueToText({ parts: [{ who: "user", lineId: 1, pieces: [{ text: "我想" }, { text: "", kind: "pause" }, { text: "訂" }], pausesNoPosition: 0 }] }), "我想⏸訂");
});

test("審查修正：重複中間有長停頓，仍然算 1 次重複、卡住的音只算 1 次", () => {
  const input = sampleInput();
  input.lines = [{ id: 1, who: "ai", text: "請問哪一天？" }, { id: 2, who: "user", text: "訂訂訂這個" }];
  input.turns = [{
    lineId: 2, text: "訂訂訂這個", endedBySilence: true, chunkDb: loud(3),
    words: [
      { text: "訂", start: 0, end: 0.3 }, { text: "訂", start: 2.0, end: 2.3 }, { text: "訂", start: 2.3, end: 2.6 },
      { text: "這", start: 2.6, end: 2.8 }, { text: "個", start: 2.8, end: 3.0 },
    ],
  }];
  const r = buildReport(input);
  assert.equal(r.numbers.repeats, 1);
  assert.equal(r.numbers.longPauses, 1);
  assert.deepEqual(r.sounds, [{ symbol: "ㄉ", count: 1, examples: ["訂"] }]);
});

test("審查修正：字的寫法跟句子對不上時，不會憑空多出長停頓", () => {
  const words = [
    { text: "我", start: 0, end: 0.2 }, { text: "剪", start: 0.2, end: 0.5 }, { text: "頭", start: 0.5, end: 0.9 },
    { text: "發", start: 0.9, end: 3.0 }, { text: "了", start: 3.1, end: 3.3 },
  ];
  assert.deepEqual(insertPauses([{ text: "我剪頭髮了" }], words, 1.5), [{ text: "我剪頭髮了" }]);
});

test("審查修正：規則版不把電話號碼、金額裡的重複數字當成重複", () => {
  assert.deepEqual(kinds(ruleMark("電話是0912334455")), []);
  assert.deepEqual(kinds(ruleMark("一共100元")), []);
});

test("審查修正：AI 有回應、但某一行標錯退回規則時，也要標「簡易算法」", () => {
  const input = sampleInput();
  input.tagged = { 2: "[重複:我我]想訂位", 4: "禮拜", 6: "禮拜六晚上七點", 8: "四個人" };
  input.cutLineIds = [4];
  assert.equal(buildReport(input).simplified, true);
  input.tagged[2] = "[重複:我我我]想訂位";
  assert.equal(buildReport(input).simplified, false);
});

test("審查修正：相鄰的兩個標記分開算", () => {
  const ps = parseTagged("[重複:我我][重複:那個那個]", "我我那個那個");
  assert.deepEqual(kinds(ps ?? []), ["repeat:我我", "repeat:那個那個"]);
});

test("聽聲音標記：延長音、卡住、停頓都能解析（卡住、停頓都當長停頓）", () => {
  const ps = parseListened("[延長:欸——][延長:不——]好意思，[卡住][贅字:呃]，大概四位吧。", "不好意思，大概四位吧。");
  assert.ok(ps);
  assert.deepEqual(kinds(ps), ["filler:欸——", "prolong:不——", "pause:", "filler:呃"]);
  assert.equal(joined(ps), "欸——不——好意思，呃，大概四位吧。");
});

test("聽聲音標記：跟轉文字結果的讀音差太多（編出沒說過的話）就不採用", () => {
  assert.equal(parseListened("[卡住]我[重複:我我]想[延長:要——]吃[贅字:那個]滷肉飯。", ""), null);
  assert.equal(parseListened("訂單 35175573", "093517573。"), null);
  assert.ok(parseListened("[贅字:嗯]你好，我想要定位。", "你好，我想要定位。"));
  // 數字寫法不同（7／七）也算同一個音
  assert.ok(parseListened("[重複:我我]我想要預約11月30號的晚上7點。", "我，我，我想要預約 11月 30號的晚上七點。"));
});

test("聽聲音標記：輸出異常地長（例如一直重複同一個字）就不採用", () => {
  assert.equal(parseListened("欸".repeat(300) + "對的，沒有錯。", "對的，沒有錯。"), null);
});

test("報告：有聽聲音標記時用它（含延長音），不再用字的時間另外插停頓", () => {
  const input = sampleInput();
  input.lines = [{ id: 1, who: "ai", text: "幾位？" }, { id: 2, who: "user", text: "不好意思，大概四位吧。" }];
  input.turns = [{
    lineId: 2, text: "不好意思，大概四位吧。", endedBySilence: true, chunkDb: loud(3),
    words: [{ text: "不", start: 0, end: 0.2 }, { text: "大", start: 2.5, end: 2.7 }],
    listened: "[延長:不——]好意思，[卡住]大概四位吧。",
  }];
  input.tagged = { 2: "不好意思，大概四位吧。" };
  input.cutLineIds = [];
  const r = buildReport(input);
  assert.equal(r.numbers.prolongs, 1);
  assert.equal(r.numbers.longPauses, 1);
  assert.equal(r.userText[2], "不——好意思，大概四位吧。");
  assert.deepEqual(r.sounds.map((s) => s.symbol).sort(), ["ㄅ", "ㄉ"]);
});

test("聽聲音標記：[卡] 也算卡住；沒標到的「呃」「嗯」算贅字；拉長的「欸——」「呃——」算贅字不算延長音", () => {
  const ps = parseListened("[延長:欸——][卡]不好意思[卡住]呃大概[延長:四——]位吧", "不好意思，大概四位吧。");
  assert.ok(ps);
  assert.deepEqual(kinds(ps), ["filler:欸——", "pause:", "pause:", "filler:呃", "prolong:四——"]);
});

test("轉文字結果太長（比實際說話時間能說的字多太多）就不相信", () => {
  assert.equal(plausibleTranscript("誒".repeat(300) + "對的，沒有錯。", 3), false);
  assert.equal(plausibleTranscript("對的，沒有錯。", 3), true);
  assert.equal(plausibleTranscript("嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯嗯對", 5), false); // 同一個字連續太多次
});

test("規則版：中間有逗號的重複要 3 次以上才算（「我姓甄，甄國藩的甄」不算）", () => {
  assert.deepEqual(kinds(ruleMark("我姓甄，甄國藩的甄")), []);
  assert.deepEqual(kinds(ruleMark("我想定，定，定這個")), ["repeat:定，定，定"]);
  assert.deepEqual(kinds(ruleMark("我我想訂")), ["repeat:我我"]);
});

test("報告：沒有狀況時 issues 是空的", () => {
  const input = sampleInput();
  input.lines = input.lines.filter((l) => l.id <= 3 || l.id >= 7).map((l) => (l.id === 2 ? { ...l, text: "我想訂位" } : l));
  input.turns = [{ ...input.turns[0], text: "我想訂位" }, input.turns[3]];
  input.tagged = { 2: "我想訂位", 8: "四個人" };
  input.cutLineIds = [];
  assert.deepEqual(buildReport(input).issues, []);
});
