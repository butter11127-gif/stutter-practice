"use client";

// 錄音測試區：錄音、播放、顯示秒數、說話時間和長停頓（里程碑 1），
// 以及把錄音轉成文字（里程碑 2）。
// 之後做對話畫面時，會沿用同一套錄音功能（lib/audio/useRecorder.ts）。

import { useEffect, useState, type ReactNode } from "react";
import { ANALYSIS_SETTINGS, type AnalysisResult } from "@/lib/audio/analysis";
import {
  MAX_RECORDING_SEC,
  useRecorder,
  type Recording,
} from "@/lib/audio/useRecorder";
import { apiErrorInfo, type ApiErrorInfo } from "@/lib/apiErrors";
import PasscodeForm from "@/components/PasscodeForm";
import { savePasscode, usePasscode } from "@/lib/passcode";
import {
  requestTranscription,
  TranscribeError,
  type TranscriptResult,
} from "@/lib/transcribeClient";

type TranscriptState =
  | { url: string; status: "done"; result: TranscriptResult }
  | { url: string; status: "error"; error: ApiErrorInfo };

function TranscriptSection({
  state,
  loading,
  needPasscode,
  wrongPasscode,
  onPasscodeSaved,
  onRetry,
}: {
  state: TranscriptState | null;
  loading: boolean;
  needPasscode: boolean;
  wrongPasscode: boolean;
  onPasscodeSaved: () => void;
  onRetry: () => void;
}) {
  let body: ReactNode = null;
  if (needPasscode) {
    body = <PasscodeForm wrong={wrongPasscode} onSaved={onPasscodeSaved} />;
  } else if (loading) {
    body = (
      <p className="mt-2 flex items-center gap-2 text-muted">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        正在轉成文字…
      </p>
    );
  } else if (state?.status === "error") {
    body = (
      <div
        role="alert"
        className="mt-2 rounded-xl border-2 border-accent/40 bg-accent-soft px-4 py-3"
      >
        <p className="font-bold">{state.error.title}</p>
        <p className="mt-1">{state.error.nextStep}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border-2 border-line bg-surface px-4 py-1.5 font-bold transition-colors hover:border-accent/50"
        >
          再試一次
        </button>
      </div>
    );
  } else if (state?.status === "done") {
    body = (
      <>
        {state.result.text ? (
          <p className="mt-2 rounded-xl bg-background px-4 py-3 text-lg leading-relaxed">
            {state.result.text}
          </p>
        ) : (
          <p className="mt-2 text-muted">沒有辨識出文字。</p>
        )}
        <details className="mt-2 text-sm text-muted">
          <summary className="cursor-pointer">轉文字的技術資訊</summary>
          <p className="mt-2">模型：{state.result.model}</p>
          <p className="mt-1">原始輸出（轉繁體前）：{state.result.rawText || "（空白）"}</p>
        </details>
      </>
    );
  }

  return (
    <div className="mt-5">
      <h4 className="font-bold">轉成文字</h4>
      {body}
    </div>
  );
}

function clock(sec: number): string {
  const s = Math.floor(sec);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

const sec1 = (n: number) => n.toFixed(1);

function MicIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-10 w-10"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  );
}

const BAR_SHAPE = [0.35, 0.6, 0.85, 1, 0.85, 0.6, 0.35];

function LevelBars({ level }: { level: number }) {
  return (
    <div className="flex h-16 items-center gap-1.5" aria-hidden="true">
      {BAR_SHAPE.map((m, i) => (
        <span
          key={i}
          className="w-2.5 rounded-full bg-accent transition-[height] duration-75"
          style={{ height: `${8 + level * 56 * m}px` }}
        />
      ))}
    </div>
  );
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  unit: string;
}) {
  return (
    <div className="rounded-xl bg-background p-3 text-center sm:p-4">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">
        {value}
        <span className="ml-1 text-base font-normal text-muted">{unit}</span>
      </div>
    </div>
  );
}

function Timeline({ analysis }: { analysis: AnalysisResult }) {
  const total = analysis.durationSec || 1;
  const pct = (n: number) => `${(n / total) * 100}%`;
  return (
    <div>
      <div className="relative h-8 w-full overflow-hidden rounded-lg bg-line">
        {analysis.speechSegments.map((s, i) => (
          <span
            key={`s${i}`}
            className="absolute inset-y-0 bg-accent"
            style={{ left: pct(s.start), width: pct(s.end - s.start) }}
          />
        ))}
        {analysis.longPauses.map((p, i) => (
          <span
            key={`p${i}`}
            className="absolute inset-y-0 bg-amber-300"
            style={{ left: pct(p.start), width: pct(p.end - p.start) }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
        <span>0 秒</span>
        <span>{sec1(total)} 秒</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-accent" />
          有聲音
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-amber-300" />
          長停頓
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-line" />
          安靜
        </span>
      </div>
    </div>
  );
}

function Result({
  recording,
  transcript,
}: {
  recording: Recording;
  transcript: ReactNode;
}) {
  const a = recording.analysis;
  return (
    <div className="mt-8 border-t border-line pt-6">
      <h3 className="text-lg font-bold">剛才的錄音</h3>
      <audio controls src={recording.url} className="mt-3 w-full" />
      {transcript}

      {recording.hitMaxLength && (
        <p className="mt-3 rounded-xl bg-accent-soft px-4 py-2 text-sm">
          已經錄滿 {MAX_RECORDING_SEC} 秒，自動結束錄音。
        </p>
      )}

      {!a.speechDetected ? (
        <p className="mt-4 rounded-xl bg-accent-soft px-4 py-3">
          沒有偵測到說話的聲音。請確認麥克風沒有被設成靜音，或靠近麥克風說大聲一點，再錄一次。
        </p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-3">
            <Stat label="錄音長度" value={sec1(a.durationSec)} unit="秒" />
            <Stat
              label="說話時間（估計）"
              value={sec1(a.speakingSec)}
              unit="秒"
            />
            <Stat
              label="長停頓（估計）"
              value={String(a.longPauses.length)}
              unit="次"
            />
          </div>
          <div className="mt-5">
            <Timeline analysis={a} />
          </div>
          {a.longPauses.length > 0 && (
            <ul className="mt-4 space-y-1">
              {a.longPauses.map((p, i) => (
                <li key={i} className="tabular-nums">
                  第 {i + 1} 次：從第 {sec1(p.start)} 秒開始，安靜了{" "}
                  {sec1(p.end - p.start)} 秒
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <p className="mt-4 text-sm text-muted">
        長停頓：一段話中間安靜超過 {ANALYSIS_SETTINGS.longPauseSec}{" "}
        秒。開口前的等待、說完後還沒按結束的時間都不算。
      </p>
      <details className="mt-3 text-sm text-muted">
        <summary className="cursor-pointer">技術資訊（調整用）</summary>
        <p className="mt-2 tabular-nums">
          背景音量 {a.noiseFloorDb.toFixed(1)} dB・判斷門檻{" "}
          {a.thresholdDb.toFixed(1)} dB・錄音格式 {recording.mimeType}
        </p>
      </details>
    </div>
  );
}

export default function RecorderTest() {
  const { status, elapsedSec, level, recording, error, start, stop } =
    useRecorder();
  const isRecording = status === "recording";
  const isStarting = status === "starting";

  // 錄完就自動送去轉成文字
  const passcode = usePasscode();
  const [transcript, setTranscript] = useState<TranscriptState | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!recording || !passcode) return;
    let cancelled = false;
    const url = recording.url;
    requestTranscription(recording.blob, passcode)
      .then((result) => {
        if (!cancelled) setTranscript({ url, status: "done", result });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const error =
          e instanceof TranscribeError ? e.info : apiErrorInfo("ai-error");
        if (error.code === "passcode-wrong") savePasscode("");
        setTranscript({ url, status: "error", error });
      });
    return () => {
      cancelled = true;
    };
  }, [recording, passcode, attempt]);

  const current =
    recording && transcript?.url === recording.url ? transcript : null;
  const transcriptNode = (
    <TranscriptSection
      state={current}
      loading={!!recording && !!passcode && !current}
      needPasscode={!passcode}
      wrongPasscode={
        current?.status === "error" && current.error.code === "passcode-wrong"
      }
      onPasscodeSaved={() => setTranscript(null)}
      onRetry={() => {
        setTranscript(null);
        setAttempt((n) => n + 1);
      }}
    />
  );

  const label = isRecording
    ? "說完了，按這裡結束"
    : isStarting
      ? "正在打開麥克風…"
      : recording
        ? "再錄一次"
        : "按這裡開始說話";

  return (
    <section className="mt-8 rounded-2xl border-2 border-line bg-surface p-6 text-left sm:p-8">
      <h2 className="text-xl font-bold">錄音測試</h2>
      <p className="mt-2 text-muted">
        按一下開始說話，說完再按一下結束。中間安靜不會自動停止，你可以慢慢說。每段最長{" "}
        {MAX_RECORDING_SEC} 秒。
      </p>

      <div className="mt-6 flex flex-col items-center">
        <button
          type="button"
          onClick={isRecording ? stop : start}
          disabled={isStarting}
          aria-label={label}
          className={`flex h-24 w-24 items-center justify-center rounded-full text-white shadow-md transition-colors focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent disabled:cursor-wait disabled:opacity-60 ${
            isRecording
              ? "bg-foreground hover:bg-foreground/85"
              : "bg-accent hover:bg-accent-strong"
          }`}
        >
          {isRecording ? (
            <span className="block h-8 w-8 rounded-md bg-white" />
          ) : (
            <MicIcon />
          )}
        </button>
        <p className="mt-3 text-lg font-bold">{label}</p>

        {isRecording && (
          <div className="mt-3 flex flex-col items-center">
            <LevelBars level={level} />
            <p className="mt-2 flex items-center text-lg tabular-nums">
              <span className="mr-2 inline-block h-3 w-3 animate-pulse rounded-full bg-red-600" />
              錄音中 {clock(elapsedSec)} / {clock(MAX_RECORDING_SEC)}
            </p>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-xl border-2 border-accent/40 bg-accent-soft px-4 py-3"
        >
          <p className="font-bold">{error.title}</p>
          <p className="mt-1">{error.nextStep}</p>
        </div>
      )}

      {recording && !isRecording && (
        <Result recording={recording} transcript={transcriptNode} />
      )}
    </section>
  );
}
