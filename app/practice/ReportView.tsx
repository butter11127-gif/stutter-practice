"use client";

// 練習報告：五個數字、容易卡住的音、回饋、有狀況的句子（可以按 ▶ 聽自己那段話）。

import { useEffect, useRef, useState } from "react";
import type { Issue } from "@/lib/report/build";
import type { Piece } from "@/lib/report/pieces";
import type { ReportResult } from "@/lib/report/useReport";

function duration(sec: number): string {
  const s = Math.round(sec);
  return s >= 60 ? `${Math.floor(s / 60)}分${s % 60}秒` : `${s}秒`;
}

const MARK_STYLE: Record<string, string> = {
  repeat: "rounded bg-[#fde2c4] px-0.5 text-[#8a4a0b]",
  filler: "rounded bg-[#dbe8fb] px-0.5 text-[#1f4f8f]",
  prolong: "rounded bg-[#d9f0e3] px-0.5 text-[#1d6b45]",
};

function Pieces({ pieces, extraPauses }: { pieces: Piece[]; extraPauses: number }) {
  return (
    <>
      {pieces.map((p, i) =>
        p.kind === "pause" ? (
          <span key={i} className="mx-0.5 rounded bg-[#e9e3f7] px-1 text-sm text-[#5a3f99]" title="長停頓">
            ⏸
          </span>
        ) : (
          <span key={i} className={p.kind ? MARK_STYLE[p.kind] : undefined}>
            {p.text}
          </span>
        ),
      )}
      {Array.from({ length: extraPauses }, (_, i) => (
        <span key={`x${i}`} className="ml-1 rounded bg-[#e9e3f7] px-1 text-sm text-[#5a3f99]" title="這句中間有長停頓">
          ⏸
        </span>
      ))}
    </>
  );
}

/** 依序播放一項裡你說的每一段錄音 */
function PlayButton({ clips }: { clips: Blob[] }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urls = useRef<string[]>([]);

  useEffect(
    () => () => {
      audioRef.current?.pause();
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    },
    [],
  );

  function stop() {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlaying(false);
  }

  function playFrom(i: number) {
    if (i >= clips.length) return stop();
    const url = URL.createObjectURL(clips[i]);
    urls.current.push(url);
    const a = new Audio(url);
    audioRef.current = a;
    a.onended = () => playFrom(i + 1);
    a.onerror = () => stop();
    void a.play().catch(() => stop());
  }

  if (clips.length === 0) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (playing) return stop();
        setPlaying(true);
        playFrom(0);
      }}
      className="ml-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-line bg-surface text-sm transition-colors hover:border-accent/50"
      aria-label={playing ? "停止播放" : "播放這段錄音"}
    >
      {playing ? "■" : "▶"}
    </button>
  );
}

function IssueItem({ issue, peer, audio }: { issue: Issue; peer: string; audio: Map<number, Blob> }) {
  const clips = issue.parts.flatMap((p) => (p.who === "user" && audio.get(p.lineId) ? [audio.get(p.lineId)!] : []));
  return (
    <li className="flex items-start justify-between card px-4 py-3">
      <div className="min-w-0 space-y-1">
        {issue.parts.map((p, i) =>
          p.who === "user" ? (
            <p key={p.lineId} className="leading-relaxed">
              <span className="mr-1 text-sm font-bold text-muted">你：</span>
              {/* 後面接著對方的話＝這句被打斷了，算一次長停頓 */}
              <Pieces pieces={p.pieces} extraPauses={p.pausesNoPosition + (issue.parts[i + 1]?.who === "ai" ? 1 : 0)} />
            </p>
          ) : (
            <p key={p.lineId} className="text-sm text-muted">
              {peer}：{p.text}
            </p>
          ),
        )}
      </div>
      <PlayButton clips={clips} />
    </li>
  );
}

export default function ReportView({
  status,
  result,
  peer,
}: {
  status: "working" | "done" | "failed";
  result: ReportResult | null;
  peer: string;
}) {
  if (status === "failed") {
    return (
      <section className="mt-6 card p-6 text-center">
        <p className="text-lg font-bold">這次的報告沒辦法整理出來</p>
        <p className="mt-1 text-sm text-muted">可能是網路不穩，請再練一次。</p>
      </section>
    );
  }
  if (status === "working" || !result) {
    return (
      <section className="mt-6 card p-6 text-center" aria-live="polite">
        <p className="text-lg font-bold">正在整理報告…</p>
        <p className="mt-1 text-sm text-muted">大約需要幾秒鐘</p>
      </section>
    );
  }
  const { report, audio } = result;
  const n = report.numbers;
  const cards: [string, string, string][] = [
    ["說話時間", duration(n.speakingSec), ""],
    ["語速", String(n.charsPerMin), "字／分鐘"],
    ["長停頓", String(n.longPauses), "次"],
    ["重複", String(n.repeats), "次"],
    ["贅字", String(n.fillers), "次"],
    ["延長音", String(n.prolongs ?? 0), "次"],
  ];
  return (
    <section className="mt-6" aria-label="練習報告">
      <h2 className="text-xl font-bold">練習報告</h2>
      {result.saved && !(result.saved.ok && result.saved.audio) && (
        <div className="mt-3 rounded-2xl border border-line bg-accent-soft/60 px-4 py-3" role="status">
          <p>
            {result.saved.ok
              ? "這次的錄音沒有存進這個瀏覽器：練習紀錄看得到這次的數字，但不能重聽。"
              : "這次的報告沒有存進這個瀏覽器，練習紀錄裡不會有這一筆。如果開著私密瀏覽，請改用一般分頁。"}
          </p>
          {result.saved.error && <p className="mt-1 text-xs text-muted">技術資訊：{result.saved.error}</p>}
        </div>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {cards.map(([label, value, unit]) => (
          <div key={label} className="card px-3 py-3 text-center">
            <p className="text-sm text-muted">{label}</p>
            <p className="mt-1 whitespace-nowrap text-xl font-bold tabular-nums sm:text-2xl">
              {value}
              {unit && <span className="ml-1 text-sm font-normal text-muted">{unit}</span>}
            </p>
          </div>
        ))}
      </div>
      {report.simplified && <p className="mt-2 text-xs text-muted">這次部分數字用簡易方式計算。</p>}

      <div className="mt-4 card px-4 py-3">
        <p className="text-sm font-bold text-muted">容易卡住的音</p>
        {report.sounds.length ? (
          <ul className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
            {report.sounds.map((s) => (
              <li key={s.symbol}>
                <span className="text-2xl font-bold">{s.symbol}</span>
                <span className="ml-1.5">{s.count} 次</span>
                <span className="ml-1 text-sm text-muted">（{s.examples.slice(0, 4).join("、")}）</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1">這次沒有特別容易卡住的音。</p>
        )}
      </div>

      <div className="mt-4 rounded-[1.75rem] bg-accent-soft px-5 py-4">
        <p className="font-bold">💬 做得好</p>
        <ul className="mt-1 space-y-1">
          {report.feedback.good.map((g, i) => (
            <li key={i}>・{g}</li>
          ))}
        </ul>
        <p className="mt-3 font-bold">🌱 下次可以試</p>
        <p className="mt-1">{report.feedback.tip}</p>
      </div>

      <h3 className="mt-6 text-lg font-bold">有狀況的地方</h3>
      {report.issues.length ? (
        <>
          <p className="mt-1 text-sm text-muted">
            <span className={MARK_STYLE.repeat}>橘色</span>＝重複、<span className={MARK_STYLE.filler}>藍色</span>
            ＝贅字、<span className={MARK_STYLE.prolong}>綠色</span>＝延長音、<span className="rounded bg-[#e9e3f7] px-1 text-[#5a3f99]">⏸</span>＝長停頓或卡住。按 ▶ 可以聽自己那段話。
          </p>
          <ul className="mt-3 space-y-2">
            {report.issues.map((issue) => (
              <IssueItem key={issue.parts.map((p) => p.lineId).join("-")} issue={issue} peer={peer} audio={audio} />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-1">這次沒有發現重複、贅字、延長音或長停頓。</p>
      )}
      <p className="mt-3 text-xs text-muted">錄音只存在這台裝置。</p>
    </section>
  );
}
