import "server-only";

// 語音轉文字：把錄音送到 Google Gemini，拿回逐字稿。
// 用法依照官方文件（aistudio.google.com/docs/transcribe，2026-11-29 查證）。

import { GoogleGenAI } from "@google/genai";
import { Converter } from "opencc-js";
import type { Word } from "@/lib/report/pieces";
import { wordsFromInteraction } from "@/lib/report/words";
import { AppError } from "./http";

/** 轉文字用的模型 */
export const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";

// 模型輸出的中文是簡體（官方語言表只有 cmn-Hans-CN），這裡轉成台灣繁體。
// 用「字」對字轉換，不改用詞，這樣字數不變，語速才算得準。
const toTraditional = Converter({ from: "cn", to: "tw" });

let client: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AppError("key-missing");
  if (!client) {
    client = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
  }
  return client;
}

/** 瀏覽器的錄音格式，換成 Gemini 認得的格式名稱 */
export function toGeminiMime(browserType: string): string | null {
  const base = browserType.split(";")[0].trim().toLowerCase();
  switch (base) {
    case "audio/webm": // 電腦版 Chrome
      return "audio/webm";
    case "audio/ogg":
      return "audio/ogg";
    case "audio/mp4": // iPhone Safari：官方清單沒有 mp4，先當成 m4a 送（還沒實測）
    case "audio/x-m4a":
    case "audio/m4a":
      return "audio/m4a";
    case "audio/aac":
      return "audio/aac";
    case "audio/wav":
    case "audio/x-wav":
      return "audio/wav";
    case "audio/mpeg":
    case "audio/mp3":
      return "audio/mp3";
    default:
      return null;
  }
}

export type TranscribeResult = {
  /** 轉成繁體後的逐字稿 */
  text: string;
  /** 模型原本的輸出（除錯用） */
  rawText: string;
  model: string;
  /** 每個字的時間（要求時才有；練習報告找長停頓用） */
  words?: Word[];
};

export async function transcribeAudio(
  audio: Buffer,
  browserMime: string,
  opts: { words?: boolean } = {},
): Promise<TranscribeResult> {
  const mime = toGeminiMime(browserMime);
  if (!mime) throw new AppError("unsupported-format");

  const ai = getClient();
  const result = await ai.interactions.create({
    model: TRANSCRIBE_MODEL,
    input: [
      { type: "audio", data: audio.toString("base64"), mime_type: mime },
    ],
    generation_config: {
      transcription_config: {
        // 逐字模式：保留重複、贅字、說到一半重來（例如「我我我」「嗯」）
        // 要字的時間時加 timestamp_granularities（2026-11-30 實測可用；不能跟自訂詞彙一起用）
        mode: opts.words ? { type: "verbatim", timestamp_granularities: ["word"] } : { type: "verbatim" },
        language_codes: ["cmn-Hans-CN"],
      },
    },
    // 不讓 Google 保存這次的請求和結果（錄音只在處理當下送出去）
    store: false,
  });

  const rawText = (result.output_text ?? "").trim();
  return {
    text: toTraditional(rawText),
    rawText,
    model: TRANSCRIBE_MODEL,
    ...(opts.words ? { words: wordsFromInteraction(result, toTraditional) } : {}),
  };
}
