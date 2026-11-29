// 練習時，伺服器告訴畫面的「這次的情境」：對方是誰、任務卡要寫什麼。

import type { ScenarioId } from "@/lib/scenarios";

export type PracticeInfo = {
  scenarioId: ScenarioId;
  /** 畫面上大字顯示的對方名稱（店名、面試官、客戶窗口） */
  peerName: string;
  /** 小字：職稱、公司 */
  peerSub: string;
  /** 任務卡，一行一項 */
  card: string[];
};
