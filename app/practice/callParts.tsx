"use client";

// 通話畫面和面試畫面共用的小元件：音量條、「再安靜幾秒換對方說」、任務卡、對話紀錄。
// tone="dark" 用在深色的通話畫面，tone="light" 用在面試和結束畫面。

import { useEffect, useRef } from "react";
import type { CallLine, CallStatus, LiveCallState } from "@/lib/live/LiveCall";

type Tone = "dark" | "light";

export function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function isUserTurn(status: CallStatus): boolean {
  return status === "listening" || status === "user-speaking";
}

const STATUS_TEXT: Partial<Record<CallStatus, string>> = {
  thinking: "對方正在想…",
  "ai-speaking": "對方說話中",
  listening: "換你說了，直接開口就好",
  "user-speaking": "你正在說…",
};

export function statusText(s: LiveCallState, connectingText: string): string {
  if (s.status === "connecting") return connectingText;
  return STATUS_TEXT[s.status] ?? "";
}

export function MicBars({ level, active, tone }: { level: number; active: boolean; tone: Tone }) {
  const bars = [0.35, 0.6, 1, 0.6, 0.35];
  const on = tone === "dark" ? "bg-[#5fd68f]" : "bg-accent";
  const off = tone === "dark" ? "bg-white/20" : "bg-line";
  return (
    <div className="flex h-8 shrink-0 items-end justify-center gap-1" aria-hidden>
      {bars.map((w, i) => (
        <span
          key={i}
          className={`w-2 rounded-full transition-[height] duration-75 ${active ? on : off}`}
          style={{ height: `${Math.max(14, Math.min(100, level * w * 100))}%` }}
        />
      ))}
    </div>
  );
}

/** 任務卡：這次要做什麼、一定要說出口的內容 */
export function TaskCard({ lines, tone, className = "" }: { lines: string[]; tone: Tone; className?: string }) {
  const [first, ...rest] = lines;
  return (
    <div
      className={`shrink-0 rounded-2xl px-4 py-2.5 ${
        tone === "dark" ? "bg-white/10 text-white" : "border-2 border-accent/30 bg-accent-soft"
      } ${className}`}
    >
      <p className={`text-xs font-bold tracking-wide ${tone === "dark" ? "text-white/60" : "text-accent-strong"}`}>
        你的任務
      </p>
      <p className="mt-0.5 font-bold leading-snug">{first}</p>
      {rest.map((t) => (
        <p key={t} className={`mt-0.5 text-sm leading-snug ${tone === "dark" ? "text-white/80" : "text-muted"}`}>
          {t}
        </p>
      ))}
    </div>
  );
}

function Bubble({ line, peerLabel, live, tone }: { line: CallLine; peerLabel: string; live: boolean; tone: Tone }) {
  const isAi = line.who === "ai";
  const empty = !line.text;
  const color =
    tone === "dark"
      ? isAi
        ? "bg-white/12 text-white"
        : "bg-[#2f9e62] text-white"
      : isAi
        ? "border-2 border-line bg-surface"
        : "bg-accent-soft";
  const labelColor = tone === "dark" ? "text-white/55" : "text-muted";
  return (
    <li className={`flex ${isAi ? "justify-start" : "justify-end"}`}>
      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${isAi ? "rounded-tl-sm" : "rounded-tr-sm"} ${color}`}>
        <p className={`text-xs font-bold ${labelColor}`}>{isAi ? peerLabel : "你"}</p>
        <p className={`leading-snug ${empty ? labelColor : ""}`}>
          {empty ? (isAi ? "…" : live ? "（說話中…）" : "（轉文字中…）") : line.text}
        </p>
      </div>
    </li>
  );
}

/** 對話紀錄。scroll=true 時固定高度、自動捲到最新一句。 */
export function Transcript({
  lines,
  peerLabel,
  liveId,
  tone,
  scroll = false,
  className = "",
}: {
  lines: CallLine[];
  peerLabel: string;
  liveId?: number;
  tone: Tone;
  scroll?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (scroll && el) el.scrollTop = el.scrollHeight;
  }, [lines, scroll]);
  return (
    <div
      ref={box}
      className={`${scroll ? "overflow-y-auto overscroll-contain" : ""} ${
        tone === "dark" ? "[scrollbar-color:rgba(255,255,255,0.25)_transparent]" : ""
      } ${className}`}
    >
      <ul className="space-y-2.5">
        {lines.map((l) => (
          <Bubble key={l.id} line={l} peerLabel={peerLabel} live={l.id === liveId} tone={tone} />
        ))}
      </ul>
    </div>
  );
}

/**
 * 狀態（換你說了、對方說話中…）＋音量條，排成一列。
 * 你說話中安靜下來時，狀態改成「再幾秒換對方說」，下面的細條顯示還剩多久。
 */
export function StatusRow({ text, userTurn, s, tone }: { text: string; userTurn: boolean; s: LiveCallState; tone: Tone }) {
  const counting = s.status === "user-speaking" && s.silenceSec > 0.3;
  const left = Math.max(0, s.waitSec - s.silenceSec);
  const pill =
    tone === "dark"
      ? userTurn
        ? "bg-[#5fd68f]/20 text-[#8ff0b5]"
        : "bg-white/10 text-white/85"
      : userTurn
        ? "bg-accent text-white"
        : "bg-background text-muted";
  return (
    <div className="shrink-0">
      <div className="flex items-center justify-center gap-3">
        <p
          className={`rounded-full px-3 py-1.5 text-sm font-bold tabular-nums sm:px-4 sm:text-base ${pill}`}
          aria-live="polite"
        >
          {counting ? `慢慢來，${left.toFixed(1)} 秒後換對方說` : text}
        </p>
        <MicBars level={s.micLevel} active={userTurn} tone={tone} />
      </div>
      <div className={`mx-auto mt-1.5 h-1.5 w-full max-w-60 overflow-hidden rounded-full ${counting ? (tone === "dark" ? "bg-white/15" : "bg-line") : ""}`}>
        {counting && (
          <div
            className={`h-full rounded-full ${tone === "dark" ? "bg-[#5fd68f]" : "bg-accent"}`}
            style={{ width: `${Math.min(100, (s.silenceSec / s.waitSec) * 100)}%` }}
          />
        )}
      </div>
    </div>
  );
}

/** 掛斷的電話圖示（Material Icons「call_end」，Apache 2.0 授權） */
export function CallEndIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.74-1.69-1.36-2.67-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z" />
    </svg>
  );
}
