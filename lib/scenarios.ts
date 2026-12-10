// 情境和難度的文字設定。
// 想改首頁上顯示的文字，改這個檔案就可以（不用動其他程式）。

// 產品名稱（2026-12-10 使用者的品牌設計）。之後改名改這兩行就好。
export const APP_NAME = "語你同行";
export const APP_NAME_EN = "SPEAKEASY";

export type ScenarioId = "restaurant" | "interview" | "client-call";
export type LevelId = "friendly" | "normal" | "realistic";

export type Scenario = {
  id: ScenarioId;
  icon: string;
  title: string;
  userRole: string; // 使用者扮演
  aiRole: string; // AI 扮演
  intro: string; // 首頁卡片上的一句說明
  isPhoneCall: boolean; // 電話情境用通話畫面
  mustSay: string[]; // 一定要說出口的內容
};

export const SCENARIOS: Scenario[] = [
  {
    id: "restaurant",
    icon: "📞",
    title: "電話訂位",
    userRole: "打電話訂位的客人",
    aiRole: "餐廳服務生",
    intro: "你將扮演顧客，致電餐廳訂位。",
    isPhoneCall: true,
    mustSay: ["日期", "時間", "人數", "姓名", "電話號碼"],
  },
  {
    id: "interview",
    icon: "💼",
    title: "面試",
    userRole: "求職者",
    aiRole: "面試官",
    intro: "你將扮演求職者，參加一場面試。",
    isPhoneCall: false,
    mustSay: ["自己的名字", "學校或科系", "過去的工作經驗"],
  },
  {
    id: "client-call",
    icon: "📋",
    title: "電話確認需求",
    userRole: "業務／承辦人員",
    aiRole: "客戶公司的窗口",
    intro: "你將扮演業務或行政承辦，致電與客戶確認需求。",
    isPhoneCall: true,
    mustSay: ["自己的名字", "公司名稱", "品項", "數量", "日期"],
  },
];

export type Level = {
  id: LevelId;
  title: string;
  description: string;
  note?: string;
};

export const LEVELS: Level[] = [
  {
    id: "friendly",
    title: "友善",
    description: "對方非常有耐心，不催促、不打斷，也不會幫你把話說完。",
  },
  {
    id: "normal",
    title: "一般",
    description: "正常的忙碌程度，回答簡短、會追問細節，但不會打斷你。",
  },
  {
    id: "realistic",
    title: "真實",
    description:
      "會遇到真實生活裡的壓力：催促、打斷、幫你接話（有時猜錯），安靜太久會問「還在嗎？」",
    note: "開始前會先看到說明，建議戴耳機。",
  },
];

/** 「真實」難度開始前的說明：會遇到什麼、可以怎麼應對。phone＝電話情境，interview＝面試 */
/** tags＝開始前說明畫面上的短標籤；pressures＝完整句子（保留給之後用）；replies 前兩句直接顯示，其餘按「看更多說法」才展開 */
export type RealisticGuide = { tags: string[]; pressures: string[]; replies: string[] };

export const REALISTIC_GUIDE: Record<"phone" | "interview", RealisticGuide> = {
  phone: {
    tags: ["催你說快一點", "沒講完就問下一題", "幫你接話，有時猜錯", "問「喂？還在嗎？」"],
    pressures: [
      "對方趕時間，可能催你說快一點",
      "你還沒講完，對方就問下一題",
      "對方幫你接話，有時候猜錯",
      "你卡住太久，對方會問「喂？還在嗎？」",
    ],
    replies: [
      "「不好意思，請等我一下。」",
      "「我說話有時候會卡住，請給我一點時間。」",
      "「不是，是禮拜六。」",
      "被打斷了，就繼續把自己的話說完",
    ],
  },
  interview: {
    tags: ["請你說快一點", "沒講完就問下一題", "幫你接話，有時猜錯", "問「還是我換個問題？」"],
    pressures: [
      "面試官趕時間，可能請你說快一點",
      "你還沒講完，面試官就問下一題",
      "面試官幫你接話，有時候猜錯",
      "你卡住太久，面試官會問「……還是我換個問題？」",
    ],
    replies: [
      "「不好意思，請等我一下。」",
      "「我說話有時候會卡住，請給我一點時間。」",
      "「不好意思，我剛剛的意思是……」",
      "被打斷了，就繼續把自己的話說完",
    ],
  },
};

/**
 * 2026-11-30 使用者決定：目前只開放兩個電話情境，難度一律「真實」。
 * 面試、友善、一般只是首頁不顯示，程式和角色設定都留著，要開回來改這兩行。
 */
export const ACTIVE_SCENARIOS: Scenario[] = SCENARIOS.filter((s) => s.isPhoneCall);
export const PRACTICE_LEVEL: LevelId = "realistic";

export function findScenario(id: string | null): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function findLevel(id: string | null): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}
