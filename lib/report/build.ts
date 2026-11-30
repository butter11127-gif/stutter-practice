// 把一通練習整理成報告的數字、容易卡住的音、有狀況的句子（不含 AI 回饋）。
// 標記優先用 AI 的結果；AI 沒有結果或標錯的那一行，改用規則版（並記「簡易算法」）。

import { ANALYSIS_SETTINGS as ANALYSIS_DEFAULTS, analyzeFrames } from "../audio/analysis.ts";
import { COUNTABLE, countChars, insertPauses, parseListened, parseTagged, ruleMark, type Piece, type Word } from "./pieces.ts";
import { topSounds, type SoundCount } from "./sounds.ts";

/** 一句話中間安靜超過幾秒算長停頓 */
export const LONG_PAUSE_SEC = 1.5;
/** 被打斷的規則：對方下一句很短，而且是「請你繼續說」的話（例如「嗯？」「喂？還在嗎？」） */
const SHORT_PROMPT_CHARS = 8;
const PROMPT_WORDS = /嗯|喂|還在嗎|聽得到|慢慢|請說|您說|你說|不急/;
/** 通話中每塊音量紀錄的長度（秒） */
const FRAME_SEC = 0.04;

export type LineIn = { id: number; who: "ai" | "user"; text: string };

/** 使用者的一段話 */
export type TurnSource = {
  lineId: number;
  /** 報告用的逐字稿（再轉一次的結果；失敗時是通話中的逐字稿） */
  text: string;
  /** 每個字的時間；轉文字失敗時是 null */
  words: Word[] | null;
  /** 每 0.04 秒一個音量（dB） */
  chunkDb: number[];
  /** 這段是因為安靜夠久才結束（不是說太久或掛斷） */
  endedBySilence: boolean;
  /** 「會聽聲音的 AI」的標記（可以標延長音、卡住）；沒有或失敗是 null */
  listened?: string | null;
};

export type ReportInput = {
  /** 整通對話，依順序；使用者那幾行已經換成報告逐字稿 */
  lines: LineIn[];
  turns: TurnSource[];
  /** AI 的標記（行編號 → 加了標記的句子）；AI 失敗時是 null */
  tagged: Record<number, string> | null;
  /** AI 判斷「被打斷、下一段接著說完」的行編號；AI 失敗時是 null */
  cutLineIds: number[] | null;
};

export type IssuePart =
  | { who: "context" | "ai"; lineId: number; text: string }
  | { who: "user"; lineId: number; pieces: Piece[]; pausesNoPosition: number };

/** 有狀況的一項（被打斷的句子會包含前後兩段） */
export type Issue = { parts: IssuePart[] };

export type ReportNumbers = {
  speakingSec: number;
  charsPerMin: number;
  longPauses: number;
  repeats: number;
  fillers: number;
  /** 延長音（例如「不——好意思」） */
  prolongs: number;
};

export type ReportCore = {
  numbers: ReportNumbers;
  sounds: SoundCount[];
  issues: Issue[];
  /** 你每一行話在報告裡顯示的文字（聽聲音的 AI 採用時，會包含「嗯」「不——」這些） */
  userText: Record<number, string>;
  /** 有用到規則版（AI 沒結果） */
  simplified: boolean;
};

export function isCutByRule(endedBySilence: boolean, nextAiText: string | undefined, hasNextUser: boolean): boolean {
  return (
    endedBySilence &&
    hasNextUser &&
    nextAiText !== undefined &&
    countChars(nextAiText) <= SHORT_PROMPT_CHARS &&
    PROMPT_WORDS.test(nextAiText)
  );
}

/** 一段話有聲音的秒數 */
export function turnSpeakingSec(chunkDb: number[]): number {
  return volume(chunkDb).speakingSec;
}

function volume(chunkDb: number[]) {
  const frames = chunkDb.map((db, i) => ({ t: i * FRAME_SEC, db }));
  return analyzeFrames(frames, FRAME_SEC, chunkDb.length * FRAME_SEC, {
    ...ANALYSIS_DEFAULTS,
    longPauseSec: LONG_PAUSE_SEC,
  });
}

/** 有狀況的一項轉成純文字：停頓寫成⏸，對方的話放在括號裡，前情提要不放 */
export function issueToText(issue: Issue): string {
  return issue.parts
    .map((p) => {
      if (p.who !== "user") return p.who === "ai" ? `（對方：${p.text}）` : "";
      return p.pieces.map((x) => (x.kind === "pause" ? "⏸" : x.text)).join("") + "⏸".repeat(p.pausesNoPosition);
    })
    .join("");
}

function firstCountable(text: string): string | null {
  for (const ch of text) if (COUNTABLE.test(ch)) return ch;
  return null;
}

export function buildReport(input: ReportInput): ReportCore {
  const { lines } = input;
  const turnOf = new Map(input.turns.map((t) => [t.lineId, t]));
  const userLines = lines.filter((l) => l.who === "user");

  // 1. 每一行使用者的話切成片段
  const piecesOf = new Map<number, Piece[]>();
  const noPosPauses = new Map<number, number>();
  let usedRules = input.tagged === null || input.cutLineIds === null;
  for (const l of userLines) {
    const turn = turnOf.get(l.id);
    const tagged = input.tagged?.[l.id];
    // 優先用「會聽聲音的 AI」（抓得到延長音、卡住）；它被判定為編造時，改用文字標記，再不行用規則
    const listened = turn?.listened ? parseListened(turn.listened, l.text) : null;
    if (listened) {
      piecesOf.set(l.id, listened);
      noPosPauses.set(l.id, 0);
      continue;
    }
    const fromAi = tagged !== undefined ? parseTagged(tagged, l.text) : null;
    if (!fromAi) usedRules = true;
    const marked = fromAi ?? ruleMark(l.text);
    piecesOf.set(l.id, insertPauses(marked, turn?.words ?? null, LONG_PAUSE_SEC));
    noPosPauses.set(l.id, turn && !turn.words ? volume(turn.chunkDb).longPauses.length : 0);
  }

  // 2. 被打斷、下一段接著說完的句子
  const nextUserAfter = (i: number) => (lines[i + 1]?.who === "ai" && lines[i + 2]?.who === "user" ? lines[i + 2] : null);
  const cut = new Map<number, { ai: LineIn; next: LineIn }>();
  lines.forEach((l, i) => {
    if (l.who !== "user") return;
    const next = nextUserAfter(i);
    if (!next) return;
    const isCut = input.cutLineIds
      ? input.cutLineIds.includes(l.id)
      : isCutByRule(turnOf.get(l.id)?.endedBySilence ?? false, lines[i + 1].text, true);
    if (isCut) cut.set(l.id, { ai: lines[i + 1], next });
  });

  // 3. 數字和卡住的字
  let repeats = 0;
  let fillers = 0;
  let prolongs = 0;
  let pauses = 0;
  const stuckChars: string[] = [];
  for (const l of userLines) {
    const pieces = piecesOf.get(l.id) ?? [];
    // 被長停頓切開的同一段重複（例如「訂⏸訂訂」）算同一處，卡住的音也只算一次
    const insideRepeat = (k: number) =>
      pieces[k - 1]?.kind === "repeat" && pieces[k + 1]?.kind === "repeat";
    pieces.forEach((p, k) => {
      if (p.kind === "repeat") {
        if (pieces[k - 1]?.kind === "pause" && insideRepeat(k - 1)) return;
        repeats++;
        const ch = firstCountable(p.text);
        if (ch) stuckChars.push(ch);
      } else if (p.kind === "filler") fillers++;
      else if (p.kind === "prolong") {
        prolongs++;
        const ch = firstCountable(p.text);
        if (ch) stuckChars.push(ch);
      }
      else if (p.kind === "pause") {
        pauses++;
        if (insideRepeat(k)) return;
        const ch = firstCountable(pieces.slice(k + 1).map((x) => x.text).join(""));
        if (ch) stuckChars.push(ch);
      }
    });
    pauses += noPosPauses.get(l.id) ?? 0;
    const c = cut.get(l.id);
    if (c) {
      pauses++;
      const ch = firstCountable(c.next.text);
      if (ch) stuckChars.push(ch);
    }
  }
  const speakingSec = input.turns.reduce((s, t) => s + volume(t.chunkDb).speakingSec, 0);
  const userText: Record<number, string> = {};
  for (const l of userLines) userText[l.id] = (piecesOf.get(l.id) ?? []).map((p) => p.text).join("") || l.text;
  const chars = userLines.reduce((s, l) => s + countChars(userText[l.id]), 0);
  const charsPerMin = speakingSec > 0 ? Math.round(chars / (speakingSec / 60)) : 0;

  // 4. 有狀況的句子
  const userPart = (l: LineIn): IssuePart => ({
    who: "user",
    lineId: l.id,
    pieces: piecesOf.get(l.id) ?? [{ text: l.text }],
    pausesNoPosition: noPosPauses.get(l.id) ?? 0,
  });
  const hasMark = (id: number) =>
    (piecesOf.get(id) ?? []).some((p) => p.kind) || (noPosPauses.get(id) ?? 0) > 0;
  const issues: Issue[] = [];
  const consumed = new Set<number>();
  lines.forEach((l, i) => {
    if (l.who !== "user" || consumed.has(l.id)) return;
    const c = cut.get(l.id);
    if (!c && !hasMark(l.id)) return;
    const parts: IssuePart[] = [];
    const prev = lines[i - 1];
    if (prev?.who === "ai") parts.push({ who: "context", lineId: prev.id, text: prev.text });
    parts.push(userPart(l));
    let cur = l;
    let cc = c;
    // 連續被打斷：一路接下去
    while (cc) {
      parts.push({ who: "ai", lineId: cc.ai.id, text: cc.ai.text });
      parts.push(userPart(cc.next));
      consumed.add(cc.next.id);
      cur = cc.next;
      cc = cut.get(cur.id);
    }
    issues.push({ parts });
  });

  return {
    numbers: { speakingSec, charsPerMin, longPauses: pauses, repeats, fillers, prolongs },
    sounds: topSounds(stuckChars, 3),
    issues,
    userText,
    simplified: usedRules,
  };
}
