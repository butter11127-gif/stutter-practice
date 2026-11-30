// 語音轉文字的 API：瀏覽器把錄音送到這裡，伺服器再轉送給 AI。
// AI 金鑰只在伺服器上，瀏覽器看不到。錄音不會存在我們的伺服器。

import { NextResponse } from "next/server";
import {
  aiErrorBody,
  checkPasscode,
  classifyAiError,
  errorResponse,
} from "@/lib/server/http";
import { listenAudio } from "@/lib/server/listen";
import { transcribeAudio } from "@/lib/server/transcribe";

// 60 秒的錄音大約 0.5～1 MB，這裡留很多餘裕
const MAX_BYTES = 8 * 1024 * 1024;

export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return errorResponse("no-audio");
  }

  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("no-audio");
  }
  if (file.size > MAX_BYTES) return errorResponse("too-large");

  try {
    const audio = Buffer.from(await file.arrayBuffer());
    // words=1：連每個字的時間一起回傳；listen=1：同時請「會聽聲音的 AI」標記（練習報告用）
    const listen = form.get("listen") === "1" && file.type.startsWith("audio/wav");
    const [result, listened] = await Promise.all([
      transcribeAudio(audio, file.type, { words: form.get("words") === "1" }),
      listen ? listenAudio(audio, "audio/wav") : Promise.resolve(null),
    ]);
    return NextResponse.json(listen ? { ...result, listened } : result);
  } catch (e) {
    const code = classifyAiError(e);
    // 只記錄錯誤種類和 Google 的錯誤說明，不記錄錄音內容
    console.error(
      "[transcribe] failed:",
      code,
      e instanceof Error ? e.message : e,
      aiErrorBody(e).slice(0, 500),
    );
    return errorResponse(code);
  }
}
