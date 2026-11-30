# 里程碑 6 練習紀錄＋介面美化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 首頁只剩兩個電話情境（一律「真實」）、Speak 風格版面（暖色）、底部導覽列、練習紀錄頁（SVG 折線圖、列表、單次報告可重聽、範例資料）。

**Architecture:** 純計算在 `lib/report/history.ts`、`lib/report/samples.ts`（`node --test`）；IndexedDB 存取擴充 `lib/report/storage.ts`；新頁面 `app/history/`；共用元件 `components/BottomNav.tsx`、`components/LineChart.tsx`。

**Tech Stack:** Next.js 16、TypeScript、Tailwind 4、IndexedDB、手寫 SVG

**Spec:** `docs/superpowers/specs/2026-11-30-milestone6-history-ui-design.md`

## Global Constraints

- 顏色沿用 `app/globals.css` 變數（米白、白、磚紅），不加藍色主色。
- 報告標記色：重複橘 #8a4a0b/#fde2c4、贅字藍 #1f4f8f/#dbe8fb、延長音綠 #1d6b45/#d9f0e3（圖表沿用）。
- 每分鐘不流暢＝（長停頓＋重複＋贅字＋延長音）÷ 說話分鐘；說話 0 秒回傳 null。缺 `prolongs` 當 0。
- 圖表最多最近 20 筆，依時間由舊到新。
- 範例 6 筆、`sample: true`、每分鐘不流暢遞減。
- 不出現「變差」「失敗」「治療」「診斷」「病」「嚴重」。
- 面試、友善、一般只隱藏不刪。

## Review Focus

1. 沒有任何紀錄時，紀錄頁不出錯、圖表不畫。
2. 只有 1 筆紀錄時，折線圖仍正常（單點）。
3. 舊紀錄缺 `prolongs`、`sounds` 欄位時不出錯。
4. 刪除單筆後回列表，圖表和列表同步更新。
5. 通話中不顯示導覽列，不擋住通話按鈕。

### Task 1: 計算與範例資料（TDD）
- `disfluencyPerMin(n: ReportNumbers): number | null`、`chartPoints(reports, kind: "perMin" | "pauses" | "marks", max = 20)`、`makeSampleReports(now: Date): PracticeReport[]`
- [ ] 先寫測試、看失敗、實作、通過

### Task 2: 存取
- `getPractice(id)`、`deleteReport(id)`、`addSampleReports()`、`clearSampleReports()`

### Task 3–6: 介面
- 共用樣式、`BottomNav`、首頁、`/history`、`/history/[id]`、`LineChart`、開始畫面／報告／通行碼改樣式

### Task 7: 驗證與文件
- [ ] `npm test`、build、lint；瀏覽器電腦＋375px；更新 CLAUDE.md、PROGRESS.md
