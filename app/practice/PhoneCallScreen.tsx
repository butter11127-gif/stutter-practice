"use client";

// 電話情境的通話畫面：模仿手機通訊軟體的語音通話（深色背景、圓形大頭貼、通話秒數、紅色掛斷鍵）。
// 只模仿「感覺」，不用任何 App 的商標、名稱或鈴聲。
// 高度跟著視窗：上面的大頭貼、任務卡和下面的按鈕固定，中間的對話紀錄用剩下的空間。

import type { LiveCallState } from "@/lib/live/LiveCall";
import type { Scenario } from "@/lib/scenarios";
import { CallEndIcon, StatusRow, TaskCard, Transcript, clock, isUserTurn, statusText } from "./callParts";

const avatarClass = "bg-gradient-to-br from-[#9db3bd] to-[#6d8591] font-bold ring-4 ring-white/10";

export default function PhoneCallScreen({
  s,
  scenario,
  onEnd,
}: {
  s: LiveCallState;
  scenario: Scenario;
  onEnd: () => void;
}) {
  const ringing = s.status === "connecting";
  const name = s.info?.peerName ?? scenario.aiRole;
  const initial = s.info ? Array.from(s.info.peerName)[0] : "";
  const liveId = s.status === "user-speaking" ? s.lines.at(-1)?.id : undefined;

  return (
    <section
      aria-label="通話畫面"
      className="mx-auto flex h-[min(820px,calc(100dvh-3rem))] min-h-[540px] w-full max-w-sm flex-col rounded-[2.25rem] bg-gradient-to-b from-[#3a4950] via-[#1e282d] to-[#0f1417] px-4 pt-5 pb-4 text-white shadow-2xl"
    >
      {ringing ? (
        // 撥號中：大頭貼放大、置中
        <div className="shrink-0 pt-4 text-center">
          <div
            className={`mx-auto flex size-24 animate-pulse items-center justify-center rounded-full ${avatarClass} text-4xl`}
            aria-hidden
          >
            {initial || "☎"}
          </div>
          <p className="mt-4 text-2xl leading-tight font-bold">{name}</p>
          <p className="mt-1 min-h-5 text-sm text-white/60">{s.info?.peerSub ?? ""}</p>
          <p className="mt-2 text-lg text-white/85" aria-live="polite">
            撥號中…
          </p>
        </div>
      ) : (
        // 接通後：縮成一列，讓對話紀錄有更多空間
        <div className="flex shrink-0 items-center gap-3">
          <div className={`flex size-12 shrink-0 items-center justify-center rounded-full ${avatarClass} text-xl`} aria-hidden>
            {initial || "☎"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg leading-tight font-bold">{name}</p>
            <p className="truncate text-sm text-white/60">{s.info?.peerSub ?? ""}</p>
          </div>
          <p className="shrink-0 text-white/85 tabular-nums" aria-label="通話時間">
            {clock(s.callSec)}
          </p>
        </div>
      )}

      {s.info && <TaskCard lines={s.info.card} tone="dark" className="mt-3" />}

      <Transcript
        lines={s.lines}
        peerLabel={name}
        liveId={liveId}
        tone="dark"
        scroll
        className="mt-3 min-h-0 flex-1 pr-1"
      />

      <div className="mt-2">
        <StatusRow
          text={statusText(s, "撥號中，接通後對方會先開口")}
          userTurn={isUserTurn(s.status)}
          s={s}
          tone="dark"
        />
      </div>

      <div className="mt-1 flex shrink-0 flex-col items-center">
        <button
          type="button"
          onClick={onEnd}
          aria-label="結束通話"
          className="flex size-14 items-center justify-center rounded-full bg-[#e5484d] transition-colors hover:bg-[#c93a3f] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white/60"
        >
          <CallEndIcon className="size-7" />
        </button>
        <span className="mt-1 text-sm text-white/80">結束</span>
      </div>
    </section>
  );
}
