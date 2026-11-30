// 「真實」難度的壓力事件：次數怎麼算、AI 回報後怎麼回它、什麼時候提醒 AI「對方很久沒出聲」。
// 這個檔案不能 import「@/」開頭的路徑，才能直接用 npm test 測試。
// 「report_pressure」和「（對方已經 N 秒沒有出聲）」要跟 prompts/level-realistic.md 寫的一字不差。

export type PressureType = "silence" | "rush" | "interrupt" | "wrong_guess" | "unknown";

const KNOWN: PressureType[] = ["silence", "rush", "interrupt", "wrong_guess"];

/** AI 做完一次壓力事件後呼叫的工具名稱 */
export const PRESSURE_TOOL = "report_pressure";

/** 一次壓力事件的紀錄（練習報告用）。lineId 是當時對方那一行對話的編號 */
export type PressureEvent = { type: PressureType; at: number; lineId: number | null };

export function toPressureType(x: unknown): PressureType {
  return KNOWN.find((t) => t === x) ?? "unknown";
}

/** 這通電話要安排幾次壓力事件（min～max 之間隨機） */
export function pickPressureBudget(min: number, max: number, rand: () => number = Math.random): number {
  return min + Math.floor(rand() * (max - min + 1));
}

/** AI 回報後，App 回給它的話 */
export function pressureReply(used: number, budget: number): string {
  if (used >= budget)
    return `已經做滿了（${used} 次），接下來不要再安排壓力事件。正常對話，該問的都問到之後照樣道別，說完立刻呼叫 end_call 掛電話。`;
  return `收到。這通電話已經做了 ${used} 次，還需要再做 ${budget - used} 次。下一次回話一定要是正常的回話，不要有任何壓力事件；再下一次之後，才找自然的時機做剩下的。`;
}

/** 對方這句話是用道別結尾的（AI 偶爾會忘記呼叫 end_call，用這個當保險）。句子中間出現「再見」不算 */
export function isGoodbye(text: string): boolean {
  return /(再見|掰掰|拜拜)[\s。．.！!～~…]*$/.test(text);
}

/** 使用者很久沒出聲時，App 偷偷送給 AI 的提示（不會顯示在畫面上） */
export function nudgeText(sec: number): string {
  return `（對方已經 ${sec} 秒沒有出聲）`;
}

/** 換使用者說話、但他還沒開口：要不要提醒 AI */
export function shouldNudge(o: {
  silentMs: number;
  nudgeSec: number;
  nudgedThisWait: boolean;
  nudgesSoFar: number;
  maxNudges: number;
  ending: boolean;
}): boolean {
  if (o.ending || o.nudgedThisWait || o.nudgesSoFar >= o.maxNudges) return false;
  return o.silentMs >= o.nudgeSec * 1000;
}
