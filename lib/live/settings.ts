// 即時對話（Live API）的設定。想調整「等多久才算說完」，改這裡的數字。

import type { LevelId } from "@/lib/scenarios";

/**
 * Google 的即時語音對話模型。2026-12-10 從 gemini-3.8-live 換成 gemini-4-live（官方建議升級、價格一樣、
 * 開口速度快很多、聲音庫有 2,000 多種）。換之前實測過：臨時通行證、等你說完才換對方、逐字稿、
 * 「還在嗎？」提醒、壓力事件回報、掛電話都正常。要退回舊版，把這行改回 "gemini-3.8-live"。
 */
export const LIVE_MODEL = "gemini-4-live";

/**
 * 對方說話的語言和口音（2026-12-10 加）。官方文件：沒設定時聲音預設是美式英文（en-US）口音，
 * 會蓋過提示詞裡「用台灣口語」的要求，所以「您好」聽起來很怪。官方清單只有 zh-Hant（中文繁體），沒有台灣國語。
 */
export const LIVE_LANGUAGE = "zh-Hant";

/** 使用者安靜多久，才算「說完了」、換對方說（秒）。寧可多等一下，不要打斷。 */
export const WAIT_SEC: Record<LevelId, number> = {
  friendly: 3.5,
  normal: 2.5,
  realistic: 1.5,
};

/** 「真實」難度才有的設定 */
export const REALISTIC = {
  /** 每通電話安排幾次壓力事件（催促、打斷、猜錯、沉默時插話），在最少～最多之間隨機 */
  pressureMin: 2,
  pressureMax: 3,
  /** 換你說了、但你還沒開口：安靜幾秒，就提醒對方（對方通常會問「喂？還在嗎？」） */
  silenceNudgeSec: 4,
  /** 一通電話最多提醒對方幾次 */
  maxNudgesPerCall: 2,
} as const;

export const LIVE_SETTINGS = {
  /** 一段話最長幾秒，超過就自動換對方說 */
  maxTurnSec: 60,
  /**
   * 對方開口時，先存幾秒的聲音再開始播（2026-12-10 加）。手機在對方開口的同時要換畫面，
   * 原本只等 0.05 秒，後面的聲音來不及接上，「您好」會斷斷續續、走音。數字越大越穩，但對方開口會慢一點。
   */
  playStartBufferSec: 0.25,
  /**
   * 通話中一直播一個聽不到的極小聲音（2026-12-10 加）。手機開著麥克風時會進入通話模式，
   * 安靜一下子聲音輸出就會「睡著」，對方再開口時第一個音被吃掉（「您好」聽成「友好」）。
   * 0.001 大約是最大音量的千分之一；如果戴耳機聽得到沙沙聲，可以調小。
   */
  keepAliveLevel: 0.001,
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
