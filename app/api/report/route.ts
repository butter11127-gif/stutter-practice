// 練習報告的 AI：action "mark" 標記逐字稿、"feedback" 寫回饋、"fallback" 拿通用回饋。
// 檢查 Demo 通行碼。只收文字和數字，不收錄音。

import { NextResponse } from "next/server";
import { aiErrorBody, checkPasscode, classifyAiError, errorResponse } from "@/lib/server/http";
import { fallbackFeedback, markTranscript, writeFeedback, type FeedbackInput, type MarkLine } from "@/lib/server/report";

const MAX_LINES = 60;
const MAX_TEXT = 500;

function cleanLines(x: unknown): MarkLine[] | null {
  if (!Array.isArray(x) || x.length === 0 || x.length > MAX_LINES) return null;
  const out: MarkLine[] = [];
  for (const l of x) {
    if (typeof l !== "object" || l === null) return null;
    const { id, who, text } = l as Record<string, unknown>;
    if (typeof id !== "number" || (who !== "ai" && who !== "user") || typeof text !== "string") return null;
    out.push({ id, who, text: text.slice(0, MAX_TEXT) });
  }
  return out;
}

const strings = (x: unknown, max: number): string[] =>
  Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").slice(0, max).map((s) => s.slice(0, MAX_TEXT)) : [];
const num = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

/** 回饋的輸入：只收需要的欄位，並限制長度（避免有人塞一大堆文字進來） */
function cleanFeedbackInput(x: unknown): FeedbackInput | null {
  if (typeof x !== "object" || x === null) return null;
  const i = x as Record<string, unknown>;
  const n = (i.numbers ?? {}) as Record<string, unknown>;
  const sounds = Array.isArray(i.sounds) ? i.sounds.slice(0, 5) : [];
  return {
    scenario: String(i.scenario ?? "").slice(0, 50),
    level: String(i.level ?? "").slice(0, 20),
    numbers: {
      speakingSec: num(n.speakingSec),
      charsPerMin: num(n.charsPerMin),
      longPauses: num(n.longPauses),
      repeats: num(n.repeats),
      fillers: num(n.fillers),
      prolongs: num(n.prolongs),
    },
    sounds: sounds
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => ({ symbol: String(s.symbol ?? "").slice(0, 2), count: num(s.count), examples: strings(s.examples, 5) })),
    issues: strings(i.issues, 20),
    userLines: strings(i.userLines, MAX_LINES),
  };
}

export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return errorResponse("ai-error");
  }

  try {
    if (body.action === "fallback") return NextResponse.json(await fallbackFeedback());
    if (body.action === "mark") {
      const lines = cleanLines(body.lines);
      if (!lines) return errorResponse("ai-error");
      return NextResponse.json(await markTranscript(String(body.scenario ?? "").slice(0, 50), lines));
    }
    if (body.action === "feedback") {
      const input = cleanFeedbackInput(body.input);
      if (!input) return errorResponse("ai-error");
      return NextResponse.json(await writeFeedback(input));
    }
    return errorResponse("ai-error");
  } catch (e) {
    const code = classifyAiError(e);
    console.error("[report] failed:", body.action, code, e instanceof Error ? e.message : e, aiErrorBody(e).slice(0, 300));
    return errorResponse(code);
  }
}
