// 即時對話可以選的聲音（Google 官方清單，2026-11-29 查證：
// Live API 可用 TTS 的全部聲音，https://aistudio.google.com/docs/speech-generation ）。
// desc 是官方的英文描述翻成中文；官方沒有標性別或音高。

export const VOICES = [
  { name: "Zephyr", desc: "明亮" },
  { name: "Puck", desc: "輕快" },
  { name: "Charon", desc: "知性" },
  { name: "Kore", desc: "堅定" },
  { name: "Fenrir", desc: "熱情" },
  { name: "Leda", desc: "年輕" },
  { name: "Orus", desc: "堅定" },
  { name: "Aoede", desc: "輕鬆" },
  { name: "Callirrhoe", desc: "隨和" },
  { name: "Autonoe", desc: "明亮" },
  { name: "Enceladus", desc: "帶氣音" },
  { name: "Iapetus", desc: "清晰" },
  { name: "Umbriel", desc: "隨和" },
  { name: "Algieba", desc: "柔順" },
  { name: "Despina", desc: "柔順" },
  { name: "Erinome", desc: "清晰" },
  { name: "Algenib", desc: "沙啞" },
  { name: "Rasalgethi", desc: "知性" },
  { name: "Laomedeia", desc: "輕快" },
  { name: "Achernar", desc: "輕柔" },
  { name: "Alnilam", desc: "堅定" },
  { name: "Schedar", desc: "平穩" },
  { name: "Gacrux", desc: "成熟" },
  { name: "Pulcherrima", desc: "直接" },
  { name: "Achird", desc: "友善" },
  { name: "Zubenelgenubi", desc: "隨性" },
  { name: "Vindemiatrix", desc: "溫柔" },
  { name: "Sadachbia", desc: "有活力" },
  { name: "Sadaltager", desc: "專業" },
  { name: "Sulafat", desc: "溫暖" },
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
