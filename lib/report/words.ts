// 從 gemini-3.5-transcribe 的回傳裡取出每個字的時間（官方文件：verbatim 模式加 timestamp_granularities: ["word"]）。
// 結果在 steps[].content[].annotations[]，type 是 "word_info"，時間是 "1.400s" 這種字串。

import type { Word } from "./pieces.ts";

type Annotation = { type?: string; text?: string; start_offset?: string; end_offset?: string };

function seconds(s: string | undefined): number {
  const n = parseFloat((s ?? "").replace(/s$/, ""));
  return Number.isFinite(n) ? n : 0;
}

/** toTw：簡體轉台灣繁體（逐字轉，不改字數） */
export function wordsFromInteraction(result: unknown, toTw: (s: string) => string): Word[] {
  const steps = (result as { steps?: { content?: { annotations?: Annotation[] }[] }[] })?.steps ?? [];
  const words: Word[] = [];
  for (const step of steps)
    for (const c of step.content ?? [])
      for (const a of c.annotations ?? []) {
        if (a.type !== "word_info") continue;
        const text = toTw((a.text ?? "").replace(/[\s\p{P}]/gu, ""));
        if (!text) continue;
        words.push({ text, start: seconds(a.start_offset), end: seconds(a.end_offset) });
      }
  return words;
}
