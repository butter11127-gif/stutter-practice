import "server-only";

// 「會聽聲音的 AI」：直接聽一段話，標出重複、延長音、卡住、停頓、贅字。
// 轉文字工具會把這些抹掉（2026-11-30 用使用者手機錄音實測），所以報告改用這個標記。
// 它偶爾會編出沒說過的話，報告端會拿轉文字的結果比對讀音，差太多就不採用（lib/report/pieces.ts 的 parseListened）。

import { GoogleGenAI } from "@google/genai";
import { Converter } from "opencc-js";
import { promptSection } from "@/lib/server/prompts";

/** 2026-11-30 實測：一段話約 1.3～1.8 秒；價格每 100 萬 token 輸入 0.30、輸出 2.50 美元 */
const LISTEN_MODEL = "gemini-3.5-flash-lite";
const TIMEOUT_MS = 10000;
const toTraditional = Converter({ from: "cn", to: "tw" });

/** 回傳標記後的句子；失敗或逾時回傳 null（報告會改用其他方式） */
export async function listenAudio(audio: Buffer, mime: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    const ai = new GoogleGenAI({ apiKey });
    const call = ai.models.generateContent({
      model: LISTEN_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { text: await promptSection("report.md", "聽聲音標記") },
            { inlineData: { mimeType: mime, data: audio.toString("base64") } },
          ],
        },
      ],
      config: { temperature: 0, maxOutputTokens: 400 },
    });
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS));
    const res = await Promise.race([call, timeout]);
    // 去掉中文字之間多出來的空白（例如「不 好 意 思」），英文數字之間的空白保留
    const text = (res.text ?? "")
      .trim()
      .replace(/\s+/g, (m, at: number, s: string) =>
        /[A-Za-z0-9]/.test(s[at - 1] ?? "") && /[A-Za-z0-9]/.test(s[at + m.length] ?? "") ? " " : "",
      );
    return text ? toTraditional(text) : null;
  } catch (e) {
    console.warn("[listen] failed:", e instanceof Error ? e.message : e);
    return null;
  }
}
