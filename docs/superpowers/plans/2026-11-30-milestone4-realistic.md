# 里程碑 4「真實」難度 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 讓「真實」難度可以完整練習：說明畫面、四種壓力事件（由 AI 說出口並回報）、開口前沉默 4 秒時提醒 AI 開口。

**Architecture:** 壓力事件全部由 Live AI 說出口；AI 每做一次呼叫 `report_pressure`，瀏覽器端記錄並在工具回覆中告訴 AI 剩餘次數。開口前沉默由 `LiveCall` 計時，到 4 秒用 `sendClientContent(turnComplete: true)` 送一句隱藏提示，跟 `maybeGreet` 同一招。次數、秒數等純邏輯放在不依賴別名的 `lib/live/pressure.ts`，用 Node 內建測試跑。

**Tech Stack:** Next.js 16、TypeScript、`@google/genai` Live API（`gemini-3.8-live`）、Node 26 內建 `node --test`（直接跑 .ts）

**Spec:** `docs/superpowers/specs/2026-11-30-milestone4-realistic-design.md`

## Global Constraints

- 介面文字一律繁體中文（台灣用語），不能出現「治療」「診斷」「病」「嚴重」。
- 「真實」安靜 1.5 秒換對方說（`WAIT_SEC.realistic`）不改。
- 可調數字放 `lib/live/settings.ts`：壓力最少 2、最多 3；開口前沉默 4 秒提醒；一通最多提醒 2 次。
- 台詞放 `prompts/`，使用者可用記事本改；大括號 `{壓力次數}`、工具名 `report_pressure`、提示句「（對方已經 N 秒沒有出聲）」三者在程式和 `prompts/` 裡必須一字不差。
- 友善、一般難度的行為完全不變（沒有 `report_pressure` 工具、沒有沉默提醒）。
- 不加規格以外的功能；不新增 npm 套件。
- 每個里程碑完成、使用者確認後才 commit（使用者的工作規則），所以任務之間不 commit。

## Review Focus

1. 使用者說「請等我一下」後安靜 → AI 收到沉默提示時要回「沒關係，您慢慢來」，不能施壓（Task 2 角色設定 + Task 5 假麥克風測試）。
2. AI 從來不呼叫 `report_pressure` → 練習照常進行、壓力清單為空、不出錯（Task 3：工具處理不能假設一定會被呼叫）。
3. 提示送出前的瞬間通話結束、對方要掛電話、或狀態已經不是「換你說了」→ 不送提示（Task 1 `shouldNudge` 測試 + Task 3 守門）。
4. 提示送出後使用者馬上開口 → 不卡住，對方說完回到「換你說了」（Task 5 假麥克風測試）。
5. AI 呼叫 `report_pressure` 時沒帶參數或種類不認得 → 仍然回覆、仍然計數（記成 `unknown`），不丟錯（Task 1 測試）。

---

### Task 1: 壓力次數與沉默提醒的純邏輯

**Files:**
- Create: `lib/live/pressure.ts`
- Create: `lib/live/pressure.test.ts`
- Modify: `lib/live/settings.ts`（新增 `REALISTIC`）
- Modify: `tsconfig.json`（加 `"allowImportingTsExtensions": true`，讓測試檔能寫 `./pressure.ts`）
- Modify: `package.json`（`"test": "node --test"`）

**Interfaces:**
- Produces（`lib/live/settings.ts`）：`export const REALISTIC = { pressureMin: 2, pressureMax: 3, silenceNudgeSec: 4, maxNudgesPerCall: 2 } as const`
- Produces（`lib/live/pressure.ts`，不 import 任何 `@/` 路徑）：
  - `type PressureType = "silence" | "rush" | "interrupt" | "wrong_guess" | "unknown"`
  - `const PRESSURE_TOOL = "report_pressure"`
  - `toPressureType(x: unknown): PressureType`
  - `pickPressureBudget(min: number, max: number, rand?: () => number): number`
  - `pressureReply(used: number, budget: number): string`
  - `nudgeText(sec: number): string` → `（對方已經 ${sec} 秒沒有出聲）`
  - `shouldNudge(o: { silentMs: number; nudgeSec: number; nudgedThisWait: boolean; nudgesSoFar: number; maxNudges: number; ending: boolean }): boolean`
  - `type PressureEvent = { type: PressureType; at: number; lineId: number | null }`

- [ ] **Step 1: 寫測試** `lib/live/pressure.test.ts`（`node:test` + `node:assert/strict`）：
  - `pickPressureBudget(2, 3, () => 0) === 2`、`pickPressureBudget(2, 3, () => 0.999) === 3`
  - `toPressureType("rush") === "rush"`、`toPressureType("abc") === "unknown"`、`toPressureType(undefined) === "unknown"`
  - `pressureReply(1, 3)` 含「已經 1 次」與「還可以 2 次」；`pressureReply(3, 3)` 與 `pressureReply(4, 3)` 都含「已經夠了」
  - `nudgeText(4) === "（對方已經 4 秒沒有出聲）"`
  - `shouldNudge`：3999ms → false；4000ms → true；`nudgedThisWait: true` → false；`nudgesSoFar: 2, maxNudges: 2` → false；`ending: true` → false
- [ ] **Step 2:** `npm test` → FAIL（找不到 `./pressure.ts`）
- [ ] **Step 3:** 實作 `pressure.ts`、`REALISTIC`、tsconfig、package.json
- [ ] **Step 4:** `npm test` → 全部 PASS

### Task 2: 伺服器端：角色設定、次數、工具

**Files:**
- Create: `prompts/level-realistic.md`（照設計 5.2 寫，包含 `{壓力次數}`、`report_pressure`、「（對方已經幾秒沒有出聲）」的處理、應對後不加壓、不連續兩輪、不在第一輪）
- Modify: `prompts/README.md`（表格加 `level-realistic.md`；說明三個不能改的名字）
- Modify: `lib/server/prompts.ts`（`systemPrompt` 對難度檔也做 `fill`）
- Modify: `lib/server/live.ts`（realistic：`pickPressureBudget(REALISTIC.pressureMin, REALISTIC.pressureMax)`，把 `壓力次數` 加進 `fill` 的值；tools 加 `report_pressure`，參數 `type` 是 enum 四種，用 `parametersJsonSchema`；回傳加 `pressureBudget`，非 realistic 為 0）
- Modify: `app/api/live-token/route.ts`（刪掉 `if (level === "realistic") level = "normal";`）

**Interfaces:**
- Consumes: Task 1 的 `REALISTIC`、`PRESSURE_TOOL`、`pickPressureBudget`
- Produces: `/api/live-token` 回應多一個 `pressureBudget: number`

- [ ] **Step 1:** 寫 `level-realistic.md`、更新 README
- [ ] **Step 2:** 改 `prompts.ts`、`live.ts`、`route.ts`
- [ ] **Step 3:** `npm run build` → 成功，沒有型別錯誤

### Task 3: `LiveCall` 處理回報與沉默提醒

**Files:**
- Modify: `lib/live/LiveCall.ts`

**Interfaces:**
- Consumes: Task 1 全部；Task 2 的 `pressureBudget`
- Produces: `getPressureEvents(): (PressureEvent & { text: string })[]`（`text` 是讀取當下那一行對方的字）

- [ ] **Step 1:** `start()` 記下 `realistic = opts.level === "realistic"`，從 token 回應讀 `pressureBudget`
- [ ] **Step 2:** `onServerMessage` 的工具處理：`report_pressure` → 記一筆（`lineId` 用當下 `aiLineId`）並回覆 `{ result: pressureReply(used, budget) }`；其他工具照舊回 `"ok"`；`end_call` 照舊
- [ ] **Step 3:** 沉默提醒：`checkAiDone` 轉成 `listening` 時記 `listenSince`；`onMicChunk` 在 `listening` 且 realistic 時用 `shouldNudge`（`ending` = `endRequested`）判斷，成立就 `sendNudge()`：設 `nudgedThisWait`、計數、`aiTurnDone=false`、`replyingToUser=false`、`aiLineId=null`、`turnEndAt=now`、狀態改 `thinking`、`sendClientContent({ turns: [{ role: "user", parts: [{ text: nudgeText(sec) }] }], turnComplete: true })`；`startUserTurn` 時把 `nudgedThisWait` 清掉
- [ ] **Step 4:** `npm run build` → 成功

### Task 4: 說明畫面

**Files:**
- Modify: `lib/scenarios.ts`（新增 `REALISTIC_GUIDE: { phone: Guide; interview: Guide }`，`Guide = { pressures: string[]; replies: string[] }`，文字照設計 5.1）
- Modify: `app/practice/PracticeSession.tsx`（刪 `RealisticComingSoon`；`StartCard` 在 realistic 時於任務說明上方顯示壓力清單、「這些都不是針對你，隨時可以按『結束』。」與應對說法）

- [ ] **Step 1:** 加文字、改畫面
- [ ] **Step 2:** `npm run build`、`npm run lint` → 沒有錯誤
- [ ] **Step 3:** 瀏覽器打開 `/practice?scenario=restaurant&level=realistic` 和 `scenario=interview`，桌面與手機寬度都看得到說明和「撥電話／開始面試」按鈕

### Task 5: 實際通話測試與文件

**Files:**
- Modify: `CLAUDE.md` 2.3（沉默時插話那列、插話的技術注意事項改成設計 4.1、4.2）
- Modify: `PROGRESS.md`（里程碑 4 狀態、決定、測試結果、已知問題）

- [ ] **Step 1:** 用假麥克風（合成語音檔）跑三個情境的「真實」：確認 Review Focus 1、4 和設計第 6 節的 Claude 自測項目；`getPressureEvents()` 次數 ≤ 預算 + 1、沒有連續兩輪
- [ ] **Step 2:** 跑一次「友善」確認沒有沉默提醒、沒有 `report_pressure`
- [ ] **Step 3:** 更新 CLAUDE.md、PROGRESS.md
