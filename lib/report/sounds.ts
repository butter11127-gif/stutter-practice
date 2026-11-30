// 「容易卡住的音」：每個字開頭的注音符號（聲母；沒有聲母的字算第一個注音，例如「我」算ㄨ）。

import { pinyin } from "pinyin-pro";

const DIGIT_HAN = "零一二三四五六七八九";

const INITIALS: [string, string][] = [
  ["zh", "ㄓ"], ["ch", "ㄔ"], ["sh", "ㄕ"],
  ["b", "ㄅ"], ["p", "ㄆ"], ["m", "ㄇ"], ["f", "ㄈ"], ["d", "ㄉ"], ["t", "ㄊ"], ["n", "ㄋ"], ["l", "ㄌ"],
  ["g", "ㄍ"], ["k", "ㄎ"], ["h", "ㄏ"], ["j", "ㄐ"], ["q", "ㄑ"], ["x", "ㄒ"], ["r", "ㄖ"],
  ["z", "ㄗ"], ["c", "ㄘ"], ["s", "ㄙ"],
];
// 沒有聲母時，由長到短比對
const FINALS: [string, string][] = [
  ["ang", "ㄤ"], ["eng", "ㄥ"], ["ai", "ㄞ"], ["ao", "ㄠ"], ["an", "ㄢ"], ["ei", "ㄟ"], ["en", "ㄣ"],
  ["er", "ㄦ"], ["ou", "ㄡ"], ["a", "ㄚ"], ["o", "ㄛ"], ["e", "ㄜ"],
];

/** 一段文字的讀音（不含聲調），只留中文字和數字（數字先換成國字），用來比對兩段文字是不是同樣的話 */
export function syllables(text: string): string[] {
  const han = [...text]
    .map((c) => (/[0-9]/.test(c) ? DIGIT_HAN[Number(c)] : c))
    .filter((c) => /[㐀-鿿]/.test(c))
    .join("");
  return han ? pinyin(han, { toneType: "none", type: "array" }) : [];
}

/** 一個字開頭的注音符號；不是中文字或數字回傳 null */
export function firstSound(ch: string): string | null {
  const c = /[0-9]/.test(ch) ? DIGIT_HAN[Number(ch)] : ch;
  if (!/[㐀-鿿]/.test(c)) return null;
  const s = pinyin(c, { toneType: "none" }).toLowerCase();
  if (!/^[a-zü]+$/.test(s)) return null;
  for (const [p, z] of INITIALS) if (s.startsWith(p)) return z;
  if (s.startsWith("y")) return /^(yu|yong)/.test(s) ? "ㄩ" : "ㄧ";
  if (s.startsWith("w")) return "ㄨ";
  for (const [p, z] of FINALS) if (s.startsWith(p)) return z;
  return null;
}

export type SoundCount = { symbol: string; count: number; examples: string[] };

/** 統計開頭的音，次數多的在前，最多 n 個 */
export function topSounds(chars: string[], n: number): SoundCount[] {
  const map = new Map<string, SoundCount>();
  for (const ch of chars) {
    const symbol = firstSound(ch);
    if (!symbol) continue;
    const s = map.get(symbol) ?? { symbol, count: 0, examples: [] };
    s.count++;
    s.examples.push(ch);
    map.set(symbol, s);
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, n);
}
