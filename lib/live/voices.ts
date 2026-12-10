// 即時對話用的聲音。2026-12-10 使用者用長句試聽（確認訂位、電話號碼、催促）後選了這 3 個，說中文比較自然。
// Google 的聲音庫（2,150 種）沒有台灣口音。desc 是官方描述翻成中文。想加減聲音，改這個清單就好。

export const VOICES = [
  { name: "Aoede", desc: "女聲・輕鬆" },
  { name: "Sulafat", desc: "女聲・溫暖" },
  { name: "Zubenelgenubi", desc: "男聲・隨性" },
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
