// 把一句話切成「片段」：一般文字、重複、贅字、長停頓（停頓是空字串的記號）。
// 切出來的片段接回去，一定跟原文一字不差。
// 這個資料夾的檔案不能 import「@/」開頭的路徑，才能直接用 npm test 測試。

import { syllables } from "./sounds.ts";

export type Word = { text: string; start: number; end: number };
export type PieceKind = "repeat" | "filler" | "pause" | "prolong";
export type Piece = { text: string; kind?: PieceKind };

/** 中文字和數字（算字數、找「卡住的字」用） */
export const COUNTABLE = /[㐀-鿿0-9]/;

export function countChars(text: string): number {
  let n = 0;
  for (const ch of text) if (COUNTABLE.test(ch)) n++;
  return n;
}

/** 一秒最多大概說幾個字（超過就是轉文字出錯，例如一直輸出同一個字） */
const MAX_CHARS_PER_SEC = 8;
const MAX_SAME_CHAR_RUN = 12;

/** 轉文字的結果合不合理：字數不能比說話時間能說的多太多，也不能同一個字連續出現太多次 */
export function plausibleTranscript(text: string, speakingSec: number): boolean {
  if (countChars(text) > speakingSec * MAX_CHARS_PER_SEC + 6) return false;
  let run = 0;
  let prev = "";
  for (const ch of text) {
    run = ch === prev ? run + 1 : 1;
    prev = ch;
    if (run > MAX_SAME_CHAR_RUN) return false;
  }
  return true;
}

/** 正常疊字，不算重複 */
const REDUPLICATION = new Set(
  "謝謝 看看 常常 媽媽 爸爸 哥哥 姐姐 弟弟 妹妹 慢慢 剛剛 試試 想想 等等 天天 人人 星星 寶寶".split(" "),
);
const FILLERS = ["那個", "就是", "嗯", "恩", "呃", "額", "欸"];
const SEP = /[，、,\s]/;

/** 相鄰的一般文字合併（有標記的片段各自獨立，兩個相鄰的重複算兩處） */
function merge(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of pieces) {
    const last = out.at(-1);
    if (!p.kind && last && !last.kind) last.text += p.text;
    else if (p.text || p.kind === "pause") out.push({ ...p });
  }
  return out;
}

/** 從 i 開始，同一個單位（1 或 2 個字）連續出現幾次；中間可以夾逗號、空白。回傳結束位置，沒有重複回傳 -1 */
function repeatEnd(chars: string[], i: number, size: number): number {
  const unit = chars.slice(i, i + size).join("");
  // 只看中文字：數字（電話號碼、金額）裡的重複不算
  if (unit.length !== size || ![...unit].every((c) => /[㐀-鿿]/.test(c))) return -1;
  let end = i + size;
  let times = 1;
  let separated = false;
  for (;;) {
    let j = end;
    while (j < chars.length && SEP.test(chars[j])) j++;
    if (chars.slice(j, j + size).join("") !== unit) break;
    if (j > end) separated = true;
    end = j + size;
    times++;
  }
  if (times < 2) return -1;
  // 中間有逗號的（例如「我姓甄，甄國藩的甄」）可能是正常說法，要 3 次以上才算
  if (separated && times < 3) return -1;
  if (times === 2 && size === 1 && REDUPLICATION.has(unit + unit)) return -1;
  return end;
}

/** 規則版標記（AI 失敗或標錯時用） */
export function ruleMark(text: string): Piece[] {
  const chars = [...text];
  const out: Piece[] = [];
  let i = 0;
  while (i < chars.length) {
    const rest = chars.slice(i).join("");
    const filler = FILLERS.find((f) => rest.startsWith(f));
    const end2 = repeatEnd(chars, i, 2);
    const end1 = repeatEnd(chars, i, 1);
    if (end2 > 0) {
      out.push({ text: chars.slice(i, end2).join(""), kind: "repeat" });
      i = end2;
    } else if (end1 > 0) {
      out.push({ text: chars.slice(i, end1).join(""), kind: "repeat" });
      i = end1;
    } else if (filler) {
      out.push({ text: filler, kind: "filler" });
      i += filler.length;
    } else {
      out.push({ text: chars[i] });
      i++;
    }
  }
  return merge(out);
}

// [重複:…] [贅字:…] [延長:…] 包住文字；[卡住] [停頓] 是位置記號（算長停頓）
const TAG = /\[(重複|贅字|延長)[:：]([^\]]*)\]|\[(卡住?|停頓?)\]/g;
const TAG_KIND: Record<string, PieceKind> = { 重複: "repeat", 贅字: "filler", 延長: "prolong" };

function parseTags(tagged: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of tagged.matchAll(TAG)) {
    out.push({ text: tagged.slice(last, m.index) });
    out.push(m[3] ? { text: "", kind: "pause" } : { text: m[2], kind: TAG_KIND[m[1]] });
    last = (m.index ?? 0) + m[0].length;
  }
  out.push({ text: tagged.slice(last) });
  return merge(out);
}

/** 解析 AI 的標記，例如「[贅字:嗯]，我想[重複:訂訂訂]」。拿掉標記後跟原文不一樣，回傳 null */
export function parseTagged(tagged: string, original: string): Piece[] | null {
  const pieces = parseTags(tagged);
  return pieces.map((p) => p.text).join("") === original ? pieces : null;
}

/** 長度一樣的兩串讀音，最長共同子序列的長度 */
function lcs(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (const x of a) {
    const cur = [0];
    for (let j = 0; j < b.length; j++) cur.push(x === b[j] ? prev[j] + 1 : Math.max(prev[j + 1], cur[j]));
    prev = cur;
  }
  return prev[b.length];
}

/** 跟轉文字結果的讀音要有多像，才相信「聽聲音的 AI」沒有編造內容 */
export const LISTEN_MIN_MATCH = 0.75;
const FILLER_CHARS = /[嗯恩呃額欸誒诶]/g;

const FILLER_CHAR = /[嗯恩呃額欸誒诶]/;

/** 聽聲音的 AI 沒標到的「呃」「嗯」補標成贅字；拉長的贅字（「欸——」）算贅字，不算延長音 */
function fixListenedFillers(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of pieces) {
    if (p.kind === "prolong" && FILLER_CHAR.test(p.text) && countChars(p.text.replace(FILLER_CHAR, "")) === 0) {
      out.push({ ...p, kind: "filler" });
    } else if (!p.kind) {
      let buf = "";
      for (const ch of p.text) {
        if (FILLER_CHAR.test(ch)) {
          if (buf) out.push({ text: buf });
          out.push({ text: ch, kind: "filler" });
          buf = "";
        } else buf += ch;
      }
      if (buf) out.push({ text: buf });
    } else out.push(p);
  }
  return out;
}

/**
 * 解析「會聽聲音的 AI」的標記（可以有延長、卡住、停頓）。
 * 它偶爾會編出沒說過的話，所以拿轉文字的結果（reference）比對讀音：
 * 兩邊去掉贅字後，共同的讀音要佔各自的 75% 以上；輸出異常地長也不採用。不採用回傳 null。
 */
export function parseListened(tagged: string, reference: string): Piece[] | null {
  const ref = syllables(reference);
  if (ref.length === 0) return null;
  const pieces = fixListenedFillers(parseTags(tagged));
  const plain = pieces.map((p) => p.text).join("");
  if (countChars(plain) > ref.length * 3 + 10) return null;
  const core = syllables(
    pieces
      .filter((p) => p.kind !== "filler")
      .map((p) => p.text)
      .join("")
      .replace(FILLER_CHARS, ""),
  );
  if (core.length === 0) return null;
  const common = lcs(core, ref);
  return common / ref.length >= LISTEN_MIN_MATCH && common / core.length >= LISTEN_MIN_MATCH ? pieces : null;
}

/** 依字的時間，在「相鄰兩個字之間超過 minGapSec 秒」的地方插入長停頓記號 */
export function insertPauses(pieces: Piece[], words: Word[] | null, minGapSec: number): Piece[] {
  if (!words || words.length < 2) return pieces;
  const text = pieces.map((p) => p.text).join("");
  // 找出每個字在原文的位置，記下要插停頓的位置
  const cuts: number[] = [];
  let cursor = 0;
  let prevEnd: number | null = null;
  for (const w of words) {
    // 只在目前位置附近找（跳過標點），找不到（例如簡繁寫法不同）就不插停頓，但時間照樣往前走
    const found = w.text ? text.indexOf(w.text, cursor) : -1;
    const at = found >= 0 && found - cursor <= 3 ? found : -1;
    if (at >= 0) {
      if (prevEnd !== null && w.start - prevEnd > minGapSec) cuts.push(at);
      cursor = at + w.text.length;
    } else if (w.text) {
      cursor += w.text.length;
    }
    prevEnd = w.end;
  }
  if (cuts.length === 0) return pieces;
  const out: Piece[] = [];
  const done = new Set<number>();
  let pos = 0;
  for (const p of pieces) {
    const start = pos;
    const end = pos + p.text.length;
    let from = start;
    for (const c of cuts) {
      if (done.has(c) || c < start || c >= end) continue;
      if (c > from) out.push({ ...p, text: text.slice(from, c) });
      out.push({ text: "", kind: "pause" });
      from = c;
      done.add(c);
    }
    if (end > from) out.push({ ...p, text: text.slice(from, end) });
    pos = end;
  }
  return out;
}
