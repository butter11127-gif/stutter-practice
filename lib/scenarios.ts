// 情境和難度的文字設定。
// 想改首頁上顯示的文字，改這個檔案就可以（不用動其他程式）。

// 產品名稱還沒定，先用這個，之後改這一行就好。
export const APP_NAME = "說話練習";

export type ScenarioId = "restaurant" | "interview" | "client-call";
export type LevelId = "friendly" | "normal" | "realistic";

export type Scenario = {
  id: ScenarioId;
  icon: string;
  title: string;
  userRole: string; // 使用者扮演
  aiRole: string; // AI 扮演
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
    isPhoneCall: true,
    mustSay: ["日期", "時間", "人數", "姓名", "電話號碼"],
  },
  {
    id: "interview",
    icon: "💼",
    title: "面試",
    userRole: "求職者",
    aiRole: "面試官",
    isPhoneCall: false,
    mustSay: ["自己的名字", "學校或科系", "過去的工作經驗"],
  },
  {
    id: "client-call",
    icon: "📋",
    title: "電話確認需求",
    userRole: "業務／承辦人員",
    aiRole: "客戶公司的窗口",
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

export function findScenario(id: string | null): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function findLevel(id: string | null): Level | undefined {
  return LEVELS.find((l) => l.id === id);
}
