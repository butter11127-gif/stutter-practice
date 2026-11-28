// 錄音的音量分析：用每 20 毫秒一筆的音量資料，算出「說話時間」和「長停頓」。
// 所有結果都是「估計」。之後要調整算法，改下面 ANALYSIS_SETTINGS 的數字就好。
//
// 做法：
// 1. 先估計這段錄音的「背景音量」（最小聲的那 10%），再往上加一點當作「門檻」。
//    所以在安靜的房間或吵雜的咖啡店，門檻會自動跟著調整。
// 2. 比門檻大聲的地方算「有聲音」。字和字之間很短的空檔，當作還在說話。
// 3. 兩段聲音之間安靜超過 1.5 秒，算一次「長停頓」。
//    開口前的等待、說完後還沒按結束的時間，都不算。

export const ANALYSIS_SETTINGS = {
  /** 一段話中間安靜超過幾秒，算一次「長停頓」 */
  longPauseSec: 1.5,
  /** 比這更短的安靜（例如字和字之間）當作還在說話 */
  bridgeGapSec: 0.25,
  /** 比這更短的聲音（例如滑鼠喀一聲）不算說話 */
  minSpeechSec: 0.12,
  /** 門檻至少比背景音量高幾 dB */
  minMarginDb: 6,
  /** 門檻最多比背景音量高幾 dB */
  maxMarginDb: 12,
  /** 門檻最低不低於這個音量（避免把呼吸聲當成說話） */
  minThresholdDb: -60,
};

/** 一筆音量資料。t：從開始錄音算起的秒數；db：音量（0 是最大聲，越負越小聲） */
export type Frame = { t: number; db: number };

/** 一段時間，單位是秒 */
export type Segment = { start: number; end: number };

export type AnalysisResult = {
  durationSec: number;
  /** 有聲音的總秒數 */
  speakingSec: number;
  speechSegments: Segment[];
  /** 一段話中間安靜超過門檻的地方 */
  longPauses: Segment[];
  noiseFloorDb: number;
  thresholdDb: number;
  speechDetected: boolean;
};

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return -100;
  const i = Math.floor((sorted.length - 1) * p);
  return sorted[i];
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** 把整段音量資料分成「有聲音」的片段，並找出長停頓 */
export function analyzeFrames(
  frames: Frame[],
  frameSec: number,
  durationSec: number,
  settings = ANALYSIS_SETTINGS,
): AnalysisResult {
  const empty: AnalysisResult = {
    durationSec,
    speakingSec: 0,
    speechSegments: [],
    longPauses: [],
    noiseFloorDb: -100,
    thresholdDb: settings.minThresholdDb,
    speechDetected: false,
  };
  if (frames.length === 0) return empty;

  const sorted = frames.map((f) => f.db).sort((a, b) => a - b);
  const noiseFloorDb = percentile(sorted, 0.1);
  const loudDb = percentile(sorted, 0.9);
  const range = loudDb - noiseFloorDb;

  // 整段都很小聲：沒有人說話
  if (loudDb < settings.minThresholdDb + 3) {
    return { ...empty, noiseFloorDb };
  }

  let thresholdDb: number;
  if (range < settings.minMarginDb) {
    // 整段音量差不多，而且夠大聲：從頭到尾都在說話
    thresholdDb = Math.max(noiseFloorDb - 1, settings.minThresholdDb);
  } else {
    const margin = clamp(range * 0.4, settings.minMarginDb, settings.maxMarginDb);
    thresholdDb = Math.max(noiseFloorDb + margin, settings.minThresholdDb);
  }

  // 1. 找出比門檻大聲的連續片段
  const raw: Segment[] = [];
  let current: Segment | null = null;
  for (const f of frames) {
    if (f.db >= thresholdDb) {
      if (current) current.end = f.t + frameSec;
      else current = { start: f.t, end: f.t + frameSec };
    } else if (current) {
      raw.push(current);
      current = null;
    }
  }
  if (current) raw.push(current);

  // 2. 很短的空檔（字和字之間）合併成同一段
  const merged: Segment[] = [];
  for (const seg of raw) {
    const last = merged[merged.length - 1];
    if (last && seg.start - last.end < settings.bridgeGapSec) {
      last.end = seg.end;
    } else {
      merged.push({ ...seg });
    }
  }

  // 3. 太短的聲音（喀一聲）不算說話
  const speechSegments = merged.filter(
    (s) => s.end - s.start >= settings.minSpeechSec,
  );

  // 4. 兩段聲音之間安靜太久，算長停頓
  const longPauses: Segment[] = [];
  for (let i = 1; i < speechSegments.length; i++) {
    const gap = {
      start: speechSegments[i - 1].end,
      end: speechSegments[i].start,
    };
    if (gap.end - gap.start > settings.longPauseSec) longPauses.push(gap);
  }

  const speakingSec = speechSegments.reduce(
    (sum, s) => sum + (s.end - s.start),
    0,
  );

  return {
    durationSec,
    speakingSec,
    speechSegments,
    longPauses,
    noiseFloorDb,
    thresholdDb,
    speechDetected: speechSegments.length > 0,
  };
}
