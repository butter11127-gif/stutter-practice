import "server-only";

// 練習報告的 AI：分兩步。
// 1. 標記：在使用者的逐字稿上標出重複、贅字，並找出「被打斷、下一段接著說完」的句子。
// 2. 回饋：拿到算好的數字後，寫「做得好」和「下次可以試」。
// 說明文字在 prompts/report.md，可以自己改。

import { GoogleGenAI } from "@google/genai";
import { AppError } from "@/lib/server/http";
import { promptSection } from "@/lib/server/prompts";

/** 用跟編情境一樣的快速模型（2026-11-30 價格：每 100 萬 token 輸入 0.30、輸出 2.50 美元） */
const REPORT_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 8000;
const BANNED = /治療|診斷|病|嚴重/;

export type MarkLine = { id: number; who: "ai" | "user"; text: string };
export type MarkResult = { tagged: Record<number, string>; cutLineIds: number[] };
export type FeedbackInput = {
  scenario: string;
  level: string;
  numbers: { speakingSec: number; charsPerMin: number; longPauses: number; repeats: number; fillers: number; prolongs: number };
  sounds: { symbol: string; count: number; examples: string[] }[];
  /** 有狀況的句子（純文字） */
  issues: string[];
  /** 使用者說的每一句（純文字），看得出做到了什麼 */
  userLines: string[];
};
export type Feedback = { good: string[]; tip: string };

async function askJson<T>(prompt: string, schema: object): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AppError("key-missing");
  const ai = new GoogleGenAI({ apiKey });
  const call = ai.models.generateContent({
    model: REPORT_MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.3 },
  });
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS));
  const res = await Promise.race([call, timeout]);
  return JSON.parse(res.text ?? "") as T;
}

export async function markTranscript(scenario: string, lines: MarkLine[]): Promise<MarkResult> {
  const transcript = lines.map((l) => `${l.id}｜${l.who === "user" ? "你" : "對方"}｜${l.text}`).join("\n");
  const prompt = [
    await promptSection("report.md", "標記"),
    `情境：${scenario}`,
    "逐字稿（編號｜誰｜內容）：",
    transcript,
  ].join("\n\n");
  const json = await askJson<{ lines?: { id?: unknown; tagged?: unknown }[]; cut_ids?: unknown[] }>(prompt, {
    type: "object",
    properties: {
      lines: {
        type: "array",
        description: "「你」說的每一行，加上標記後的內容",
        items: {
          type: "object",
          properties: { id: { type: "integer" }, tagged: { type: "string" } },
          required: ["id", "tagged"],
        },
      },
      cut_ids: { type: "array", description: "被打斷的句子（前半段）的編號", items: { type: "integer" } },
    },
    required: ["lines", "cut_ids"],
  });
  const userIds = new Set(lines.filter((l) => l.who === "user").map((l) => l.id));
  const tagged: Record<number, string> = {};
  for (const l of json.lines ?? [])
    if (typeof l.id === "number" && userIds.has(l.id) && typeof l.tagged === "string") tagged[l.id] = l.tagged;
  const cutLineIds = (json.cut_ids ?? []).filter((id): id is number => typeof id === "number" && userIds.has(id));
  return { tagged, cutLineIds };
}

export async function writeFeedback(input: FeedbackInput): Promise<Feedback> {
  const n = input.numbers;
  const prompt = [
    await promptSection("report.md", "回饋"),
    `情境：${input.scenario}（${input.level}）`,
    `這次的結果：說話 ${Math.round(n.speakingSec)} 秒、語速每分鐘 ${n.charsPerMin} 字、長停頓 ${n.longPauses} 次、重複 ${n.repeats} 次、贅字 ${n.fillers} 次、延長音 ${n.prolongs} 次。`,
    input.sounds.length
      ? `容易卡住的音：${input.sounds.map((s) => `${s.symbol}（${s.count} 次，例如${s.examples.slice(0, 3).join("、")}）`).join("、")}`
      : "這次沒有特別容易卡住的音。",
    input.issues.length ? `有狀況的句子：\n${input.issues.join("\n")}` : "這次沒有發現重複、贅字、延長音或長停頓。",
    `使用者說的話：\n${input.userLines.join("\n")}`,
  ].join("\n\n");
  const json = await askJson<{ good?: unknown[]; tip?: unknown }>(prompt, {
    type: "object",
    properties: {
      good: { type: "array", items: { type: "string" }, description: "做得好的地方，1～2 點" },
      tip: { type: "string", description: "下次可以試的一個小技巧" },
    },
    required: ["good", "tip"],
  });
  const good = (json.good ?? []).filter((g): g is string => typeof g === "string" && g.trim() !== "").slice(0, 2);
  const tip = typeof json.tip === "string" ? json.tip.trim() : "";
  if (good.length === 0 || !tip || BANNED.test(good.join("") + tip)) throw new Error("bad feedback");
  return { good, tip };
}

/** AI 沒辦法回覆時的通用回饋（prompts/report.md 的「通用回饋」段落） */
export async function fallbackFeedback(): Promise<Feedback> {
  const lines = (await promptSection("report.md", "通用回饋"))
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("（"));
  return {
    good: [lines[0] ?? "你完整練完了一次對話，願意開口練習就是很棒的一步。"],
    tip: lines[1] ?? "開口前先輕輕吐一口氣，第一個字輕輕地、慢慢地說。",
  };
}
