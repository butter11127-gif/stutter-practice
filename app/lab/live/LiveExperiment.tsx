"use client";

// 即時對話小實驗：不用按按鈕，直接開口說；安靜一段時間後，對方才會接話。
// 用來確認四件事：回話速度、中文聲音、會不會在你卡住時插嘴、逐字稿有沒有保留重複。

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import PasscodeForm from "@/components/PasscodeForm";
import { LiveCall, type CallLine, type CallStatus } from "@/lib/live/LiveCall";
import { WAIT_SEC } from "@/lib/live/settings";
import { VOICES, voiceDesc } from "@/lib/live/voices";
import { savePasscode, usePasscode } from "@/lib/passcode";
import { LEVELS, type LevelId } from "@/lib/scenarios";

const STATUS_TEXT: Record<CallStatus, string> = {
  idle: "",
  connecting: "撥號中…",
  thinking: "對方正在想…",
  "ai-speaking": "對方說話中",
  listening: "換你說了，直接開口就好",
  "user-speaking": "你正在說…",
  ended: "通話結束",
  error: "通話中斷",
};

function clock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function MicBars({ level, active }: { level: number; active: boolean }) {
  const bars = [0.35, 0.6, 1, 0.6, 0.35];
  return (
    <div className="flex h-10 items-end justify-center gap-1.5" aria-hidden>
      {bars.map((w, i) => (
        <span
          key={i}
          className={`w-2.5 rounded-full transition-[height] duration-75 ${active ? "bg-accent" : "bg-line"}`}
          style={{ height: `${Math.max(12, Math.min(100, level * w * 100))}%` }}
        />
      ))}
    </div>
  );
}

function Line({ line, live }: { line: CallLine; live: boolean }) {
  const isAi = line.who === "ai";
  const empty = !line.text;
  return (
    <li className={`flex ${isAi ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${
          isAi ? "rounded-tl-sm bg-surface" : "rounded-tr-sm bg-accent-soft"
        }`}
      >
        <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
          <span className="font-bold">{isAi ? "服務生" : "你"}</span>
          {isAi && line.latencyMs !== undefined && (
            <span>你說完後 {(line.latencyMs / 1000).toFixed(1)} 秒回話</span>
          )}
        </div>
        <p className={empty ? "text-muted" : ""}>
          {empty ? (isAi ? "…" : live ? "（說話中…）" : "（轉文字中…）") : line.text}
        </p>
      </div>
    </li>
  );
}

function pauseAll() {
  document.querySelectorAll("audio").forEach((a) => a.pause());
}

/** 同一時間只播一個試聽 */
function pauseOthers(current: HTMLAudioElement) {
  document.querySelectorAll("audio").forEach((a) => {
    if (a !== current) a.pause();
  });
}

function VoicePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const cardClass = (selected: boolean) =>
    `rounded-2xl border-2 p-3 transition-colors ${
      selected ? "border-accent bg-accent-soft" : "border-line bg-surface"
    }`;
  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold">選對方的聲音</h2>
      <p className="mt-1 text-muted">
        每個聲音都說同一段話。按 ▶ 試聽，喜歡哪一個，就按它的「選這個」。
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className={cardClass(value === "")}>
          <p className="font-bold">每次隨機（建議）</p>
          <p className="text-sm text-muted">每通電話從下面 30 種裡隨機挑一種，同一通電話不會換</p>
          <button
            type="button"
            aria-pressed={value === ""}
            onClick={() => onChange("")}
            className="mt-2 rounded-lg border-2 border-line bg-surface px-3 py-1.5 text-sm font-bold hover:border-accent/50"
          >
            {value === "" ? "✓ 已選" : "選這個"}
          </button>
        </div>
        {VOICES.map((v) => (
          <div key={v.name} className={cardClass(value === v.name)}>
            <p>
              <span className="font-bold">{v.name}</span>
              <span className="ml-2 text-sm text-muted">{v.desc}</span>
            </p>
            <audio
              controls
              preload="none"
              src={`/voice-samples/${v.name}.wav`}
              onPlay={(e) => pauseOthers(e.currentTarget)}
              className="mt-2 h-9 w-full"
            />
            <button
              type="button"
              aria-pressed={value === v.name}
              onClick={() => onChange(v.name)}
              className="mt-2 rounded-lg border-2 border-line bg-surface px-3 py-1.5 text-sm font-bold hover:border-accent/50"
            >
              {value === v.name ? "✓ 已選" : "選這個"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function LiveExperiment() {
  const passcode = usePasscode();
  const [level, setLevel] = useState<LevelId>("friendly");
  const [voice, setVoice] = useState("");
  const [call, setCall] = useState(() => new LiveCall(WAIT_SEC.friendly));
  const s = useSyncExternalStore(call.subscribe, call.getState, call.getState);
  const wrongPasscode = s.status === "error" && s.error?.code === "passcode-wrong";

  // 離開這一頁時掛斷
  useEffect(() => () => call.hangUp(), [call]);

  // 通行碼不對：清掉記住的通行碼，讓表單重新出現
  useEffect(() => {
    if (wrongPasscode) savePasscode("");
  }, [wrongPasscode]);

  const inCall = s.status !== "idle" && s.status !== "ended" && s.status !== "error";
  const over = s.status === "ended" || s.status === "error";
  const latencies = s.lines.flatMap((l) => (l.latencyMs !== undefined ? [l.latencyMs] : []));
  const avgLatency = latencies.length
    ? latencies.reduce((a, b) => a + b, 0) / latencies.length / 1000
    : null;
  const currentUserLine = s.status === "user-speaking" ? s.lines.at(-1)?.id : undefined;

  function chooseLevel(id: LevelId) {
    setLevel(id);
    call.setWaitSec(WAIT_SEC[id]);
  }

  function callAgain() {
    setCall(new LiveCall(WAIT_SEC[level]));
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <Link href="/" className="text-muted underline underline-offset-4">
        ← 回首頁
      </Link>
      <h1 className="mt-4 text-3xl font-bold">即時對話小實驗</h1>
      <p className="mt-2 text-muted">電話訂位（店家每次隨機）</p>

      <section className="mt-6 rounded-2xl border-2 border-line bg-surface p-5">
        <h2 className="font-bold">怎麼用</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
          <li>不用按按鈕：撥通後對方會先開口，換你時直接說就好。</li>
          <li>你安靜超過設定的秒數，才算說完、換對方說。中間卡住也沒關係。</li>
          <li>建議戴耳機，對方的聲音才不會被麥克風收進去。</li>
          <li>
            測完請告訴我：對方回話快不快、聲音自不自然、有沒有在你卡住時插嘴、逐字稿有沒有保留重複。
          </li>
        </ul>
      </section>

      {!passcode ? (
        <section className="mt-6">
          <PasscodeForm
            wrong={wrongPasscode}
            onSaved={() => {
              if (over) callAgain();
            }}
            hint="要打電話，需要先輸入通行碼（就是 .env.local 裡的 DEMO_PASSCODE）。輸入一次就會記住。"
          />
        </section>
      ) : s.status === "idle" ? (
        <section className="mt-6">
          <h2 className="text-xl font-bold">選一個難度</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={level === l.id}
                onClick={() => chooseLevel(l.id)}
                className={`rounded-2xl border-2 p-4 text-left transition-colors ${
                  level === l.id
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-surface hover:border-accent/50"
                }`}
              >
                <span className="text-lg font-bold">{l.title}</span>
                <span className="mt-1 block text-sm text-muted">
                  安靜 {WAIT_SEC[l.id]} 秒才換對方說
                </span>
              </button>
            ))}
          </div>
          <VoicePicker value={voice} onChange={setVoice} />
          <div className="sticky bottom-0 -mx-4 mt-6 bg-background/95 px-4 py-4 backdrop-blur">
            <button
              type="button"
              onClick={() => {
                pauseAll();
                void call.start({ scenario: "restaurant", level, passcode, voice, ring: true });
              }}
              className="w-full rounded-2xl bg-accent py-4 text-xl font-bold text-white transition-colors hover:bg-accent-strong"
            >
              📞 撥電話（{voice ? `聲音：${voice}` : "聲音每次隨機"}）
            </button>
          </div>
        </section>
      ) : (
        <section className="mt-6 rounded-3xl bg-foreground p-6 text-center text-white">
          <p className="text-2xl font-bold">{s.info?.peerName ?? "電話訂位"}</p>
          <p className="mt-1 text-white/70 tabular-nums">{inCall ? clock(s.callSec) : STATUS_TEXT[s.status]}</p>
          {s.voice && (
            <p className="mt-1 text-sm text-white/60">
              這次的聲音：{s.voice}（{voiceDesc(s.voice)}）
            </p>
          )}
          {inCall && (
            <>
              <p
                className={`mt-5 text-xl font-bold ${
                  s.status === "listening" || s.status === "user-speaking" ? "text-[#ffd9c7]" : ""
                }`}
                aria-live="polite"
              >
                {STATUS_TEXT[s.status]}
              </p>
              <div className="mt-4">
                <MicBars
                  level={s.micLevel}
                  active={s.status === "listening" || s.status === "user-speaking"}
                />
              </div>
              <div className="mx-auto mt-4 h-10 max-w-sm">
                {s.status === "user-speaking" && s.silenceSec > 0.3 && (
                  <>
                    <div className="h-2 overflow-hidden rounded-full bg-white/20">
                      <div
                        className="h-full rounded-full bg-[#ffd9c7]"
                        style={{ width: `${Math.min(100, (s.silenceSec / s.waitSec) * 100)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-sm text-white/70 tabular-nums">
                      安靜 {s.silenceSec.toFixed(1)} 秒，再 {Math.max(0, s.waitSec - s.silenceSec).toFixed(1)}{" "}
                      秒換對方說
                    </p>
                  </>
                )}
              </div>
              <label className="mx-auto mt-2 block max-w-sm text-left text-sm text-white/80">
                安靜幾秒才算說完：<b className="tabular-nums">{s.waitSec.toFixed(1)} 秒</b>
                <input
                  type="range"
                  min={1}
                  max={6}
                  step={0.5}
                  value={s.waitSec}
                  onChange={(e) => call.setWaitSec(Number(e.target.value))}
                  className="mt-1 w-full accent-[#ffd9c7]"
                />
              </label>
              <button
                type="button"
                onClick={() => call.hangUp()}
                className="mt-5 rounded-full bg-[#d64545] px-8 py-3 text-lg font-bold text-white transition-colors hover:bg-[#b83737]"
              >
                掛斷
              </button>
            </>
          )}
          {over && (
            <div className="mt-4">
              {s.status === "error" && s.error && (
                <div className="mx-auto max-w-md rounded-xl bg-white p-4 text-left text-foreground">
                  <p className="font-bold">{s.error.title}</p>
                  <p className="mt-1 text-muted">{s.error.nextStep}</p>
                  {s.error.code && s.error.code !== "passcode-wrong" && (
                    <p className="mt-2 text-xs text-muted">技術資訊：{s.error.code}</p>
                  )}
                </div>
              )}
              {s.status === "ended" && <p className="text-white/80">{s.endNote}</p>}
              {avgLatency !== null && (
                <p className="mt-2 text-white/80">
                  對方平均在你說完後 {avgLatency.toFixed(1)} 秒回話（共 {latencies.length} 次）
                </p>
              )}
              <button
                type="button"
                onClick={callAgain}
                className="mt-4 rounded-full bg-white px-8 py-3 text-lg font-bold text-foreground"
              >
                再打一次
              </button>
            </div>
          )}
        </section>
      )}

      {s.lines.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">對話紀錄</h2>
          <ul className="mt-3 space-y-3">
            {s.lines.map((l) => (
              <Line key={l.id} line={l} live={l.id === currentUserLine} />
            ))}
          </ul>
        </section>
      )}

      <p className="mt-10 text-sm text-muted">
        本工具為說話練習輔助，不提供醫療診斷或治療，不能取代語言治療師。
      </p>
    </main>
  );
}
