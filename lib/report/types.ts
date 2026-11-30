// 一次練習的報告（存在瀏覽器裡；里程碑 6 的練習紀錄會讀它）

import type { ReportCore } from "./build.ts";

export type Feedback = { good: string[]; tip: string };

export type PracticeReport = ReportCore & {
  id: string;
  /** ISO 時間 */
  createdAt: string;
  scenarioId: string;
  levelId: string;
  feedback: Feedback;
  /** 「載入範例資料」產生的範例紀錄（沒有錄音） */
  sample?: boolean;
  /** 整通對話（你說的話是報告逐字稿） */
  lines: { id: number; who: "ai" | "user"; text: string }[];
};
