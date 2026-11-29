// 即時對話的臨時通行證：檢查 Demo 通行碼後，隨機編好這次的情境，
// 再發一張只能用一次的臨時通行證給瀏覽器。通行證本身不會記錄在任何地方。

import { NextResponse } from "next/server";
import {
  aiErrorBody,
  checkPasscode,
  classifyAiError,
  errorResponse,
} from "@/lib/server/http";
import { createLiveToken } from "@/lib/server/live";
import { isVoiceName, type VoiceName } from "@/lib/live/voices";
import { findLevel, findScenario, type LevelId, type ScenarioId } from "@/lib/scenarios";

export async function POST(req: Request) {
  const denied = checkPasscode(req);
  if (denied) return denied;

  let scenario: ScenarioId = "restaurant";
  let level: LevelId = "friendly";
  let voice: VoiceName | undefined;
  try {
    const body: unknown = await req.json();
    if (typeof body === "object" && body !== null) {
      const b = body as { scenario?: unknown; level?: unknown; voice?: unknown };
      const s = findScenario(typeof b.scenario === "string" ? b.scenario : null);
      const l = findLevel(typeof b.level === "string" ? b.level : null);
      if (s) scenario = s.id;
      if (l) level = l.id;
      if (isVoiceName(b.voice)) voice = b.voice;
    }
  } catch {
    // 沒帶就用預設：電話訂位、友善、隨機聲音
  }
  // 「真實」難度在里程碑 4 才完成，先用「一般」的設定
  if (level === "realistic") level = "normal";

  try {
    const result = await createLiveToken({ scenario, level, voice });
    return NextResponse.json(result);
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
