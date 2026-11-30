# 里程碑 5 練習報告 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 通話結束後顯示練習報告（五個數字、容易卡住的開頭音、AI 回饋、有狀況的句子可播放），報告和使用者錄音存在瀏覽器 IndexedDB。

**Architecture:** 純計算放 `lib/report/`（不 import `@/`，用 `node --test` 測）；伺服器 `/api/transcribe` 加字的時間、新 `/api/report` 分「標記」「回饋」兩步；`LiveCall` 每段話存 PCM 並背景轉文字；報告畫面在 `app/practice/ReportView.tsx`。

**Tech Stack:** Next.js 16、TypeScript、`@google/genai`（`gemini-3.5-transcribe`、`gemini-3.5-flash-lite`）、`pinyin-pro@3.29.5`、IndexedDB、`node --test`

**Spec:** `docs/superpowers/specs/2026-11-30-milestone5-report-design.md`

## Global Constraints

- 介面繁體中文；不出現「治療」「診斷」「病」「嚴重」；數字不標「估計」。
- 長停頓門檻 1.5 秒；說話時間沿用 `lib/audio/analysis.ts`；語速＝中文字與數字字元數 ÷ 說話分鐘（四捨五入）。
- 報告 AI 每步 8 秒逾時；等轉文字最多 15 秒；失敗都要退回規則版，報告一定出現。
- 錄音只存在瀏覽器；送 Google 時 `store: false`。
- 疊字排除清單：謝謝、看看、常常、媽媽、爸爸、哥哥、姐姐、弟弟、妹妹、慢慢、剛剛、試試、想想、等等、天天、人人、星星、寶寶。贅字：嗯、恩、呃、額、欸、那個、就是。
- 被打斷規則（AI 失敗時）：使用者那段因安靜結束、對方下一句 ≤ 8 個字、使用者還有下一段。
- 使用者確認後才 commit；任務間不 commit。

## Review Focus

1. 轉文字失敗或逾時的那段 → 用通話中的逐字稿、停頓用音量算，報告仍出現。
2. AI 標記拿掉標記後跟原文不一致 → 那一行改用規則，不顯示亂掉的字。
3. 使用者在說話中按「結束」→ 最後那段也有錄音和報告。
4. 無痕模式 / IndexedDB 不能用 → 報告照常、▶ 照常播。
5. 報告產生途中又按「再練一次」→ 舊的報告不會蓋到新的練習。

---

### Task 1: 報告純計算（`lib/report/`）
**Files:** Create `lib/report/pieces.ts`、`lib/report/metrics.ts`、`lib/report/sounds.ts`、`lib/report/build.ts`、各自的 `.test.ts`；`npm i pinyin-pro@3.29.5`
**Produces:**
- `type Word = { text: string; start: number; end: number }`
- `type Piece = { text: string; kind?: "repeat" | "filler" | "pause" }`
- `parseTagged(tagged: string, original: string): Piece[] | null`（`[重複:…]`、`[贅字:…]`；去標記後不等於原文回傳 null）
- `ruleMark(text: string): Piece[]`
- `insertPauses(pieces: Piece[], words: Word[] | null, minGapSec: number): Piece[]`
- `countChars(text: string): number`、`speakingSec(chunkDb: number[]): number`
- `firstSound(ch: string): string | null`（注音第一個符號；數字先轉國字）、`topSounds(chars: string[], n: number)`
- `buildReport(input: ReportInput): Report`（型別見檔案）、`isCutByRule(...)`
- [ ] 先寫測試（字數、規則標記含疊字排除、標記解析與不一致、停頓插入、我→ㄨ、一→ㄧ、訂→ㄉ、4→ㄙ、用→ㄩ、buildReport 數字與分組）→ 跑 `npm test` 失敗 → 實作 → 通過

### Task 2: 轉文字加字的時間
**Files:** Modify `lib/server/transcribe.ts`、`app/api/transcribe/route.ts`
- `transcribeAudio(audio, mime, { words: true })` 回傳多 `words: Word[]`（解析 `steps[].content[].annotations[]` 的 `word_info`，去標點、轉繁體、`"1.400s"`→1.4）；表單欄位 `words=1` 開啟。
- [ ] `npm run build` 通過；用測試音檔打一次確認有 words

### Task 3: 報告 AI
**Files:** Create `prompts/report.md`（`## 標記`、`## 回饋`、`## 通用回饋`）、`lib/server/report.ts`、`app/api/report/route.ts`
- `POST /api/report` body `{ action: "mark", lines }` → `{ tagged: Record<lineId,string>, cutLineIds: number[] }`；`{ action: "feedback", summary }` → `{ good: string[], tip: string }`。檢查通行碼；8 秒逾時回錯誤。
- [ ] build 通過；用 curl 各打一次

### Task 4: 通話中收集、組報告
**Files:** Modify `lib/live/LiveCall.ts`；Create `lib/report/useReport.ts`、`lib/report/wav.ts`、`lib/report/storage.ts`
- LiveCall：每段話存 PCM（含開口前）、結束時（含掛斷時仍在說）背景送轉文字；`getReportSource(): ReportSource`（每段：lineId、pcm、chunkDb、endedBySilence、transcription Promise）。
- `useReport(call, scenario, level, passcode)`：通話結束且有說話時跑一次，回傳 `{ status, report, audio }`；存 IndexedDB（失敗忽略）。
- [ ] build 通過

### Task 5: 報告畫面
**Files:** Create `app/practice/ReportView.tsx`；Modify `app/practice/PracticeSession.tsx`
- 照設計 6.5；拿掉「之後的階段」那句；對話紀錄收合、用報告文字。
- [ ] build、lint 通過；瀏覽器看畫面

### Task 6: 實測、文件
- [ ] 假麥克風跑「電話訂位」：報告數字、標記、▶、IndexedDB；模擬 AI 失敗
- [ ] 更新 `CLAUDE.md`、`PROGRESS.md`、`prompts/README.md`
