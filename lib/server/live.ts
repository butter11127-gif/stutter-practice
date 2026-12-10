import "server-only";

// 產生「臨時通行證」（ephemeral token）：瀏覽器拿它直接跟 Google 即時對話。
// 真正的金鑰只在伺服器上；臨時通行證 1 分鐘內要用、只能開一通電話、30 分鐘後失效，
// 而且角色設定、聲音、「說完了」的判斷方式都鎖在通行證裡，瀏覽器改不了。

import { AudioTranscriptionConfigMode, Behavior, GoogleGenAI, Modality } from "@google/genai";
import type { LevelId, ScenarioId } from "@/lib/scenarios";
import { PRESSURE_TOOL, pickPressureBudget } from "@/lib/live/pressure";
import { LIVE_LANGUAGE, LIVE_MODEL, REALISTIC } from "@/lib/live/settings";
import { pickRandomVoice, type VoiceName } from "@/lib/live/voices";
import { AppError } from "@/lib/server/http";
import { systemPrompt } from "@/lib/server/prompts";
import { makeSetting, todayInTaiwan } from "@/lib/server/scenarioGen";

/** 逐字稿常見的贅字和情境用詞，幫語音轉文字認得更準 */
const BASE_VOCABULARY = ["嗯", "呃", "欸", "那個", "就是"];
const SCENARIO_VOCABULARY: Record<ScenarioId, string[]> = {
  restaurant: ["訂位", "禮拜", "幾位", "聯絡電話"],
  interview: ["自我介紹", "科系", "工作經驗", "應徵"],
  "client-call": ["訂單", "交貨", "數量", "品項"],
};

export async function createLiveToken(opts: {
  scenario: ScenarioId;
  level: LevelId;
  /** 沒指定就隨機挑一種 */
  voice?: VoiceName;
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new AppError("key-missing");

  const voice = opts.voice ?? pickRandomVoice();
  const setting = await makeSetting(opts.scenario);
  // 「真實」難度：這通電話要安排幾次壓力事件，AI 每做一次用 report_pressure 回報
  const realistic = opts.level === "realistic";
  const pressureBudget = realistic ? pickPressureBudget(REALISTIC.pressureMin, REALISTIC.pressureMax) : 0;
  const instruction = await systemPrompt(
    opts.scenario,
    opts.level,
    { ...setting.values, 壓力次數: String(pressureBudget) },
    todayInTaiwan(),
  );
  const vocabulary = [
    ...new Set([...BASE_VOCABULARY, ...SCENARIO_VOCABULARY[opts.scenario], ...setting.vocabulary]),
  ].slice(0, 100);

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
          systemInstruction: instruction,
          // languageCode：用中文的口音說話（沒設會是美式英文口音）
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }, languageCode: LIVE_LANGUAGE },
          // 關掉 Google 自己的「說完了」判斷，改由我們的 App 決定
          realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
          // 雙方說的話都轉成文字；使用者的部分要逐字（保留重複和贅字）
          inputAudioTranscription: { mode: AudioTranscriptionConfigMode.VERBATIM, customVocabulary: vocabulary },
          outputAudioTranscription: {},
          // AI 道別後呼叫 end_call，網站就會掛電話（2026-11-30 實測可用）
          tools: [
            {
              functionDeclarations: [
                { name: "end_call", description: "在你說完道別的話之後呼叫，掛斷這通電話。" },
                ...(realistic
                  ? [
                      {
                        name: PRESSURE_TOOL,
                        description: "每做完一次壓力事件，說完那句話之後呼叫，回報是哪一種。",
                        // 不用停下來等回覆（官方文件：gemini-4-live 預設就是這樣），回覆會安靜地加進對話裡
                        behavior: Behavior.NON_BLOCKING,
                        parametersJsonSchema: {
                          type: "object",
                          properties: {
                            type: {
                              type: "string",
                              enum: ["silence", "rush", "interrupt", "wrong_guess"],
                              description: "silence 沉默時問還在嗎、rush 催促、interrupt 打斷並問下一題、wrong_guess 幫忙接話而且猜錯",
                            },
                          },
                          required: ["type"],
                        },
                      },
                    ]
                  : []),
              ],
            },
          ],
        },
      },
    },
  });
  if (!token.name) throw new AppError("ai-error");
  return {
    token: token.name,
    model: LIVE_MODEL,
    voice,
    info: setting.info,
    source: setting.source,
    pressureBudget,
  };
}
