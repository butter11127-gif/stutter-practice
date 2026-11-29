// 即時對話的臨時通行證：檢查 Demo 通行碼後，發一張只能用一次的臨時通行證給瀏覽器。
// 通行證本身不會記錄在任何地方。

import { NextResponse } from "next/server";
import {
  aiErrorBody,
  checkPasscode,
  classifyAiError,
  errorResponse,
} from "@/lib/server/http";
import { createLiveToken } from "@/lib/server/live";
import { isVoiceName, type VoiceName } from "@/lib/live/voices";
import type { LevelId } from "@/lib/scenarios";

const LEVEL_IDS: LevelId[] = ["friendly", "normal", "realistic"];

export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;

  let level: LevelId = "friendly";
  let voice: VoiceName | undefined;
  try {
    const body: unknown = await req.json();
    if (typeof body === "object" && body !== null) {
      const b = body as { level?: unknown; voice?: unknown };
      if (LEVEL_IDS.includes(b.level as LevelId)) level = b.level as LevelId;
      if (isVoiceName(b.voice)) voice = b.voice;
    }
  } catch {
    // 沒帶難度就用「友善」；沒指定聲音就隨機挑
  }

  try {
    return NextResponse.json(await createLiveToken(level, voice));
  } catch (e) {
    const code = classifyAiError(e);
    console.error(
      "[live-token] failed:",
      code,
      e instanceof Error ? e.message : e,
      aiErrorBody(e).slice(0, 500),
    );
    return errorResponse(code);
  }
}
