import "server-only";

// 產生「臨時通行證」（ephemeral token）：瀏覽器拿它直接跟 Google 即時對話。
// 真正的金鑰只在伺服器上；臨時通行證 1 分鐘內要用、只能開一通電話、30 分鐘後失效，
// 而且角色設定和「說完了」的判斷方式都鎖在通行證裡，瀏覽器改不了。

import { AudioTranscriptionConfigMode, GoogleGenAI, Modality } from "@google/genai";
import { experimentPrompt } from "@/prompts/experiment-restaurant";
import type { LevelId } from "@/lib/scenarios";
import { LIVE_MODEL } from "@/lib/live/settings";
import { pickRandomVoice, type VoiceName } from "@/lib/live/voices";
import { AppError } from "@/lib/server/http";

function todayInTaiwan(): string {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

/** voice 沒指定就隨機挑一種 */
export async function createLiveToken(level: LevelId, chosen?: VoiceName) {
  const voice = chosen ?? pickRandomVoice();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AppError("key-missing");

  // 2026-11-29 實測：v1beta 可以用（套件的警告寫只支援 v1alpha，但官方文件寫 v1beta）
  const ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: "v1beta" } });
  const now = Date.now();
  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
      newSessionExpireTime: new Date(now + 60 * 1000).toISOString(),
      liveConnectConstraints: {
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: experimentPrompt(level, todayInTaiwan()),
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
          // 關掉 Google 自己的「說完了」判斷，改由我們的 App 決定
          realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
          // 雙方說的話都轉成文字；使用者的部分要逐字（保留重複和贅字）
          inputAudioTranscription: { mode: AudioTranscriptionConfigMode.VERBATIM },
          outputAudioTranscription: {},
        },
      },
    },
  });
  if (!token.name) throw new AppError("ai-error");
  return { token: token.name, model: LIVE_MODEL, voice };
}
