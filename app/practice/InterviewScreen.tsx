"use client";

// 面試情境的畫面：淺色卡片，上面是面試官，下面是對話紀錄。
// 高度跟著視窗：對話紀錄用剩下的空間。

import type { LiveCallState } from "@/lib/live/LiveCall";
import type { Scenario } from "@/lib/scenarios";
import { StatusRow, TaskCard, Transcript, clock, isUserTurn, statusText } from "./callParts";

export default function InterviewScreen({
  s,
  scenario,
  onEnd,
}: {
  s: LiveCallState;
  scenario: Scenario;
  onEnd: () => void;
}) {
  const preparing = s.status === "connecting";
  const title = s.info ? `面試官・${s.info.peerName}` : scenario.aiRole;
  const initial = s.info ? Array.from(s.info.peerName)[0] : "";
  const liveId = s.status === "user-speaking" ? s.lines.at(-1)?.id : undefined;

  return (
    <section
      aria-label="面試畫面"
      className="mx-auto flex h-[min(820px,calc(100dvh-3rem))] min-h-[540px] w-full max-w-xl flex-col rounded-3xl border-2 border-line bg-surface p-4 shadow-sm sm:p-6"
    >
      <div className="flex shrink-0 items-center gap-4">
        <div
          className={`flex size-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-2xl font-bold text-accent-strong ${
            preparing ? "animate-pulse" : ""
          }`}
          aria-hidden
        >
          {initial || "💼"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold">{title}</p>
          <p className="min-h-6 truncate text-muted">{s.info?.peerSub ?? ""}</p>
        </div>
        <p className="shrink-0 text-muted tabular-nums" aria-live="polite">
          {preparing ? "準備中…" : clock(s.callSec)}
        </p>
      </div>

      {s.info && <TaskCard lines={s.info.card} tone="light" className="mt-3" />}

      <Transcript
        lines={s.lines}
        peerLabel={title}
        liveId={liveId}
        tone="light"
        scroll
        className="mt-3 min-h-0 flex-1 pr-1"
      />

      <div className="mt-2">
        <StatusRow
          text={statusText(s, "準備中，面試官會先開口")}
          userTurn={isUserTurn(s.status)}
          s={s}
          tone="light"
        />
      </div>

      <button
        type="button"
        onClick={onEnd}
        className="mx-auto mt-1 shrink-0 rounded-full border-2 border-[#d64545] px-8 py-2.5 font-bold text-[#b83737] transition-colors hover:bg-[#d64545] hover:text-white"
      >
        結束面試
      </button>
    </section>
  );
}
