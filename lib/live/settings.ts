// 即時對話（Live API）的設定。想調整「等多久才算說完」，改這裡的數字。

import type { LevelId } from "@/lib/scenarios";

/** Google 的即時語音對話模型（2026-09-15 正式版，2026-11-29 實測可用） */
export const LIVE_MODEL = "gemini-3.8-live";

/** 使用者安靜多久，才算「說完了」、換對方說（秒）。寧可多等一下，不要打斷。 */
export const WAIT_SEC: Record<LevelId, number> = {
  friendly: 3.5,
  normal: 2.5,
  realistic: 1.5,
};

export const LIVE_SETTINGS = {
  /** 一段話最長幾秒，超過就自動換對方說 */
  maxTurnSec: 60,
  /** 一通電話最長幾分鐘（Google 大約 10 分鐘會重設連線） */
  maxCallMin: 8,
  /** 最多來回幾輪（你說一次、對方回一次算一輪） */
  maxTurns: 10,
  /** 電話情境：撥號聲至少響幾秒才接通 */
  minRingSec: 2.5,
  /** 聲音要比背景音量大幾 dB，才算「有在說話」 */
  marginDb: 9,
  /** 「有在說話」的門檻最低不低於這個音量（dB） */
  minThresholdDb: -55,
  /** 連續幾塊（每塊 0.04 秒）有聲音，才算開口了（避免把咳嗽、碰撞聲當成說話） */
  startChunks: 2,
  /** 開口前多送幾塊聲音，避免第一個字被切掉（每塊 0.04 秒） */
  prerollChunks: 10,
} as const;
