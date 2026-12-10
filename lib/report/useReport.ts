"use client";

// 通話結束後產生練習報告：等背景轉文字 → AI 標記 → 算數字 → AI 寫回饋 → 存進瀏覽器。
// 每一步失敗都有退路，報告一定會出現。每通電話只產生一次（React 開發模式重跑也不會重做）。

import { useEffect, useState } from "react";
import type { LiveCall, LiveCallState } from "@/lib/live/LiveCall";
import { buildReport, issueToText, turnSpeakingSec, type LineIn, type TurnSource } from "./build";
import { plausibleTranscript } from "./pieces";
import { saveReport, type SaveResult } from "./storage";
import type { Feedback, PracticeReport } from "./types";
import { pcmToWav } from "./wav";

/** 等背景轉文字最多幾毫秒 */
const TRANSCRIPT_WAIT_MS = 15000;
const DEFAULT_FEEDBACK: Feedback = {
  good: ["你完整練完了一次對話，願意開口練習就是很棒的一步。"],
  tip: "開口前先輕輕吐一口氣，第一個字輕輕地、慢慢地說。",
};

export type ReportOptions = {
  scenarioId: string;
  levelId: string;
  scenarioTitle: string;
  levelTitle: string;
  passcode: string;
};
/** saved：這次有沒有存進瀏覽器（練習紀錄頁重看時沒有這一項） */
export type ReportResult = { report: PracticeReport; audio: Map<number, Blob>; saved?: SaveResult };

const cache = new WeakMap<LiveCall, Promise<ReportResult>>();

async function postReport<T>(passcode: string, body: object): Promise<T> {
  const res = await fetch("/api/report", {
    method: "POST",
    headers: { "content-type": "application/json", "x-demo-passcode": encodeURIComponent(passcode) },
    body: JSON.stringify(body),
    // 連線卡住時不要一直等（伺服器自己 8 秒就會放棄）
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`report ${res.status}`);
  return (await res.json()) as T;
}

async function generate(call: LiveCall, lines: LiveCallState["lines"], opts: ReportOptions): Promise<ReportResult> {
  const src = call.getReportSource();
  const deadline = new Promise<null>((r) => setTimeout(() => r(null), TRANSCRIPT_WAIT_MS));
  const transcripts = await Promise.all(src.map((t) => Promise.race([t.transcript, deadline])));

  const reportText = new Map<number, string>();
  const turns: TurnSource[] = [];
  const audio = new Map<number, Blob>();
  src.forEach((t, i) => {
    const got = transcripts[i];
    const live = lines.find((l) => l.id === t.lineId)?.text ?? "";
    // 轉文字偶爾會出錯（例如輸出幾百個「誒」），不合理就改用通話中的逐字稿
    const tr = got && got.text.trim() && plausibleTranscript(got.text, turnSpeakingSec(t.chunkDb)) ? got : null;
    const text = tr?.text.trim() || live;
    reportText.set(t.lineId, text);
    turns.push({
      lineId: t.lineId,
      text,
      words: tr && tr.words.length ? tr.words : null,
      chunkDb: t.chunkDb,
      endedBySilence: t.endedBySilence,
      listened: got?.listened ?? null,
    });
    if (t.pcm.length) audio.set(t.lineId, pcmToWav(t.pcm, 16000));
  });
  const reportLines: LineIn[] = lines
    .map((l) => ({ id: l.id, who: l.who, text: l.who === "user" ? (reportText.get(l.id) ?? l.text) : l.text }))
    .filter((l) => l.text.trim());
  const kept = new Set(reportLines.map((l) => l.id));

  const mark = await postReport<{ tagged: Record<number, string>; cutLineIds: number[] }>(opts.passcode, {
    action: "mark",
    scenario: opts.scenarioTitle,
    lines: reportLines,
  }).catch((e) => {
    console.warn("[report] 標記失敗，改用規則版", e);
    return null;
  });
  const core = buildReport({
    lines: reportLines,
    turns: turns.filter((t) => kept.has(t.lineId)),
    tagged: mark?.tagged ?? null,
    cutLineIds: mark?.cutLineIds ?? null,
  });

  const feedback = await postReport<Feedback>(opts.passcode, {
    action: "feedback",
    input: {
      scenario: opts.scenarioTitle,
      level: opts.levelTitle,
      numbers: core.numbers,
      sounds: core.sounds,
      issues: core.issues.map(issueToText),
      userLines: reportLines.filter((l) => l.who === "user").map((l) => l.text),
    },
  })
    .catch(() => postReport<Feedback>(opts.passcode, { action: "fallback" }))
    .catch(() => DEFAULT_FEEDBACK);

  const report: PracticeReport = {
    ...core,
    // 你說的話改用報告最後採用的文字（聽聲音的 AI 採用時會包含「嗯」「不——」）
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    scenarioId: opts.scenarioId,
    levelId: opts.levelId,
    feedback,
    lines: reportLines.map((l) => (l.who === "user" ? { ...l, text: core.userText[l.id] ?? l.text } : l)),
  };
  const saved = await saveReport(report, audio);
  return { report, audio, saved };
}

export type ReportState = { status: "none" | "working" | "done" | "failed"; result: ReportResult | null };

/** 通話結束、而且你有說話時，產生報告。回傳 null 表示還在整理（或不需要報告） */
export function useReport(
  call: LiveCall,
  s: LiveCallState,
  opts: ReportOptions,
): ReportState {
  const ready = (s.status === "ended" || s.status === "error") && s.userTurns > 0;
  const [done, setDone] = useState<{ call: LiveCall; result: ReportResult | null } | null>(null);

  useEffect(() => {
    if (!ready) return;
    let p = cache.get(call);
    if (!p) {
      p = generate(call, s.lines, opts);
      cache.set(call, p);
    }
    let alive = true;
    p.then(
      (result) => {
        if (alive) setDone({ call, result });
      },
      (e) => {
        // 萬一整理時出錯，不要讓「正在整理報告…」一直轉
        console.error("[report] 報告整理失敗", e);
        if (alive) setDone({ call, result: null });
      },
    );
    return () => {
      alive = false;
    };
    // 只在通話結束的那一刻觸發；s.lines、opts 用那一刻的值
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call, ready]);

  if (!ready) return { status: "none", result: null };
  if (done && done.call === call) return done.result ? { status: "done", result: done.result } : { status: "failed", result: null };
  return { status: "working", result: null };
}
