import "server-only";

// 每通電話開始前，請 AI 隨機編一組情境設定（店名、公司、職缺、訂單內容……）。
// AI 太慢或出錯時，改用下面的備用設定，練習一樣能進行。

import { GoogleGenAI } from "@google/genai";
import { Converter } from "opencc-js";
import type { PracticeInfo } from "@/lib/practiceTypes";
import type { ScenarioId } from "@/lib/scenarios";
import { generatorBrief } from "@/lib/server/prompts";

/**
 * 店名、公司名不能出現的字（2026-12-10 使用者說「阿信居酒屋」不行）。AI 還是編出來的話，改用備用設定。
 * 「阿＋一個字」通常是人的綽號（阿信、阿明），一起擋掉。想再加，往清單裡加字就好。
 */
const BANNED_NAME_WORDS = ["阿信"];
const NICKNAME = /阿(?!里山)[\u4e00-\u9fff]/; // 阿里山是地名，不算

export function isBannedName(name: string): boolean {
  return BANNED_NAME_WORDS.some((w) => name.includes(w)) || NICKNAME.test(name);
}

/** 編情境用的模型（2026-11-30 實測：9 次全部成功，每次約 1 秒） */
const GEN_MODEL = "gemini-3.5-flash-lite";
const GEN_TIMEOUT_MS = 4000;

/** AI 有時會混進簡體字（2026-11-30 遇到「极炭烧肉屋」），一律轉成台灣繁體 */
const toTraditional = Converter({ from: "cn", to: "tw" });

const SURNAMES = "陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴周徐蘇葉莊呂江何蕭羅高簡朱鍾彭游詹胡施沈余趙盧梁顏柯翁魏孫戴范方宋".split("");

type Item = { 品名: string; 數量: string };
type Values = Record<string, string>;
/** AI 編出來（或備用）的原始設定：大部分是文字，電話確認需求多一個訂單項目清單 */
type Raw = { [k: string]: string | Item[] | undefined; 訂單項目?: Item[] };

/** 每個情境要編哪些欄位（欄位名稱就是 prompts/ 裡的大括號名稱） */
const FIELDS: Record<ScenarioId, Record<string, string>> = {
  restaurant: {
    店名: "餐廳名稱",
    料理類型: "例如港式飲茶、麻辣鍋",
    職稱: "接電話的人的職稱，例如外場人員、櫃台、店長",
    稱呼: "姓氏加稱謂，例如周小姐、林先生",
  },
  interview: {
    公司: "公司名稱",
    產業: "產業類別",
    職缺: "應徵的職位",
    面試官稱呼: "姓氏加稱謂，例如林經理、陳主任",
    面試官職稱: "面試官的職稱，例如人資主管、門市經理",
  },
  "client-call": {
    我的公司: "使用者（業務）任職的公司名稱",
    我的產品: "使用者的公司賣什麼",
    客戶公司: "客戶的公司名稱",
    窗口稱呼: "客戶窗口的姓氏加稱謂，例如陳小姐、王主任",
    窗口職稱: "客戶窗口的職稱，例如採購、總務",
  },
};

const FALLBACK: Record<ScenarioId, Raw[]> = {
  restaurant: [
    { 店名: "巷口食堂", 料理類型: "家常台菜", 職稱: "外場人員", 稱呼: "周小姐" },
    { 店名: "港都茶樓", 料理類型: "港式飲茶", 職稱: "櫃台", 稱呼: "林先生" },
    { 店名: "川味香麻辣鍋", 料理類型: "麻辣鍋", 職稱: "店長", 稱呼: "許店長" },
  ],
  interview: [
    { 公司: "晨光科技", 產業: "科技業", 職缺: "行政助理", 面試官稱呼: "林經理", 面試官職稱: "人資主管" },
    { 公司: "好鄰居生活百貨", 產業: "零售業", 職缺: "門市人員", 面試官稱呼: "黃店長", 面試官職稱: "門市店長" },
  ],
  "client-call": [
    {
      我的公司: "春森文具", 我的產品: "辦公文具", 客戶公司: "大成企業", 窗口稱呼: "陳小姐", 窗口職稱: "總務",
      訂單項目: [{ 品名: "A4 影印紙", 數量: "30 箱" }, { 品名: "原子筆", 數量: "5 盒" }],
    },
    {
      我的公司: "茗香居茶業", 我的產品: "台灣茶葉", 客戶公司: "順發商行", 窗口稱呼: "楊經理", 窗口職稱: "採購經理",
      訂單項目: [{ 品名: "阿里山高山茶", 數量: "30 包" }, { 品名: "凍頂烏龍茶", 數量: "20 包" }],
    },
  ],
};

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** 台灣時間的今天，例如「2026 年 11 月 30 日星期一」 */
export function todayInTaiwan(): string {
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date());
}

/** 3～14 天後的平日，例如「12 月 9 日（星期三）」 */
function randomDeliveryDate(): string {
  const taipei = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Taipei" }));
  const d = new Date(taipei);
  d.setDate(d.getDate() + 3 + Math.floor(Math.random() * 12));
  if (d.getDay() === 6) d.setDate(d.getDate() + 2);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日（星期${"日一二三四五六"[d.getDay()]}）`;
}

function schemaFor(id: ScenarioId) {
  const properties: Record<string, unknown> = {};
  for (const [k, desc] of Object.entries(FIELDS[id])) properties[k] = { type: "string", description: desc };
  const required = Object.keys(FIELDS[id]);
  if (id === "client-call") {
    properties["訂單項目"] = {
      type: "array",
      description: "1 到 3 項",
      items: {
        type: "object",
        properties: { 品名: { type: "string" }, 數量: { type: "string", description: "要帶單位，例如 50 箱" } },
        required: ["品名", "數量"],
      },
    };
    required.push("訂單項目");
  }
  return { type: "object", properties, required };
}

async function askAi(id: ScenarioId): Promise<Raw> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("no key");
  const ai = new GoogleGenAI({ apiKey });
  const prompt = [
    "請幫一個說話練習 App 隨機編一組台灣日常生活的情境設定，用 JSON 回答。",
    await generatorBrief(id),
    "要真實、常見、不誇張。一律用繁體中文。",
    `人名只寫姓氏加稱謂，AI 扮演的那個人姓「${pick(SURNAMES)}」。`,
    `今天是 ${todayInTaiwan()}。`,
  ].join("\n");
  const call = ai.models.generateContent({
    model: GEN_MODEL,
    contents: prompt,
    config: { responseMimeType: "application/json", responseJsonSchema: schemaFor(id), temperature: 1.2 },
  });
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("timeout")), GEN_TIMEOUT_MS),
  );
  const res = await Promise.race([call, timeout]);
  const json = JSON.parse(res.text ?? "") as Raw;
  for (const k of Object.keys(FIELDS[id])) {
    const v = json[k];
    if (typeof v !== "string" || !v.trim()) throw new Error(`missing ${k}`);
  }
  if (id === "client-call" && !(Array.isArray(json.訂單項目) && json.訂單項目.length > 0))
    throw new Error("missing items");
  const out: Raw = {};
  for (const k of Object.keys(FIELDS[id])) out[k] = toTraditional(json[k] as string);
  for (const k of ["店名", "公司", "我的公司", "客戶公司"])
    if (typeof out[k] === "string" && isBannedName(out[k] as string)) throw new Error(`banned name ${out[k]}`);
  if (json.訂單項目)
    out.訂單項目 = json.訂單項目.map((i) => ({ 品名: toTraditional(String(i.品名)), 數量: toTraditional(String(i.數量)) }));
  return out;
}

const MUST_SAY: Record<ScenarioId, string> = {
  restaurant: "要說出口：日期、時間、人數、你的名字、電話（都可以自己編）",
  interview: "要說出口：你的名字、學校或科系、過去的工作經驗",
  "client-call": "要說出口：你的名字、公司名稱、品項、數量、交貨日期",
};

export type PracticeSetting = {
  values: Values;
  info: PracticeInfo;
  /** 給語音轉文字的提示詞（名稱、品項等） */
  vocabulary: string[];
  source: "ai" | "fallback";
};

export async function makeSetting(id: ScenarioId): Promise<PracticeSetting> {
  let raw: Raw;
  let source: PracticeSetting["source"] = "ai";
  try {
    raw = await askAi(id);
  } catch (e) {
    console.warn("[scenario] AI 編情境失敗，改用備用設定：", e instanceof Error ? e.message : e);
    raw = structuredClone(pick(FALLBACK[id]));
    source = "fallback";
  }

  const values: Values = {};
  for (const k of Object.keys(FIELDS[id])) values[k] = String(raw[k]).trim();
  const vocabulary = Object.values(values);

  let info: PracticeInfo;
  if (id === "restaurant") {
    info = {
      scenarioId: id,
      peerName: values.店名,
      peerSub: `${values.職稱}・${values.稱呼}`,
      card: [`打給「${values.店名}」訂位`, MUST_SAY[id]],
    };
  } else if (id === "interview") {
    info = {
      scenarioId: id,
      peerName: values.面試官稱呼,
      peerSub: `${values.公司}・${values.面試官職稱}`,
      card: [`你在應徵：${values.公司}的「${values.職缺}」`, MUST_SAY[id]],
    };
  } else {
    const items = (raw.訂單項目 ?? []).slice(0, 3);
    values.訂單內容 = items.map((i) => `${i.品名} ${i.數量}`).join("、");
    values.交貨日期 = randomDeliveryDate();
    vocabulary.push(...items.map((i) => i.品名));
    info = {
      scenarioId: id,
      peerName: values.窗口稱呼,
      peerSub: `${values.客戶公司}・${values.窗口職稱}`,
      card: [
        `你是「${values.我的公司}」的業務，打給客戶確認訂單`,
        `訂單：${values.訂單內容}`,
        `交貨：${values.交貨日期}`,
        MUST_SAY[id],
      ],
    };
  }
  return { values, info, vocabulary, source };
}
