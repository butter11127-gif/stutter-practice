// 即時對話用的聲音。2026-12-10 使用者從 15 個候選聲音（gemini-4-live＋中文設定）聽過後選了這 5 個。
// Google 的聲音庫（2,150 種）沒有台灣口音；zh-cn-techagent-1 是庫裡少數的中文專用聲音。
// desc 是官方描述翻成中文。想加減聲音，改這個清單就好。

export const VOICES = [
  { name: "Aoede", desc: "女聲・輕鬆" },
  { name: "Erinome", desc: "女聲・清晰" },
  { name: "Iapetus", desc: "男聲・清晰" },
  { name: "Schedar", desc: "男聲・平穩" },
  { name: "zh-cn-techagent-1", desc: "女聲・明亮有禮" },
] as const;

export type VoiceName = (typeof VOICES)[number]["name"];

export function isVoiceName(x: unknown): x is VoiceName {
  return typeof x === "string" && VOICES.some((v) => v.name === x);
}

/** 每通電話隨機挑一種聲音（同一通電話裡不會變） */
export function pickRandomVoice(): VoiceName {
  return VOICES[Math.floor(Math.random() * VOICES.length)].name;
}

export function voiceDesc(name: string): string {
  return VOICES.find((v) => v.name === name)?.desc ?? "";
}
