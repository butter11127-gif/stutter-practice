"use client";

// 練習頁：開始前的說明 → 通話（或面試）→ 結束畫面。
// 每次練習的店家、公司、訂單內容都由 AI 隨機編，接通前會出現這次的任務卡。

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import BottomNav from "@/components/BottomNav";
import {
  BriefcaseIcon,
  CardIcon,
  ChevronDownIcon,
  ClockIcon,
  HandStopIcon,
  HeadphonesIcon,
  MicIcon,
  PhoneIcon,
  ScenarioIcon,
} from "@/components/icons";
import PasscodeForm from "@/components/PasscodeForm";
import { NAV_SPACE } from "@/lib/ui";
import { LiveCall, type LiveCallState } from "@/lib/live/LiveCall";
import { WAIT_SEC } from "@/lib/live/settings";
import { savePasscode, usePasscode } from "@/lib/passcode";
import { REALISTIC_GUIDE, findLevel, findScenario, type Level, type Scenario } from "@/lib/scenarios";
import { useHydrated } from "@/lib/useHydrated";
import { useReport, type ReportState } from "@/lib/report/useReport";
import InterviewScreen from "./InterviewScreen";
import PhoneCallScreen from "./PhoneCallScreen";
import ReportView from "./ReportView";
import { Transcript, clock } from "./callParts";

const linkButton =
  "inline-flex h-12 items-center justify-center rounded-full border-2 border-line bg-surface px-6 font-bold transition-colors hover:border-accent/50";
const primaryButton =
  "inline-flex h-14 items-center justify-center rounded-full bg-accent px-8 text-lg font-bold text-white transition-colors hover:bg-accent-strong";

export default function PracticeSession() {
  const params = useSearchParams();
  const scenario = findScenario(params.get("scenario"));
  const level = findLevel(params.get("level"));

  if (!scenario || !level) {
    return (
      <div className="card p-6 text-center sm:p-8">
        <p className="text-lg">找不到你選的情境或難度，請回首頁重新選擇。</p>
        <Link href="/" className={`mt-8 ${linkButton}`}>
          ← 回首頁重新選擇
        </Link>
      </div>
    );
  }
  // 換情境或難度時，整個重新開始
  return <Session key={`${scenario.id}-${level.id}`} scenario={scenario} level={level} />;
}

function Session({ scenario, level }: { scenario: Scenario; level: Level }) {
  const passcode = usePasscode();
  const hydrated = useHydrated();
  const [call, setCall] = useState(() => new LiveCall(WAIT_SEC[level.id]));
  const s = useSyncExternalStore(call.subscribe, call.getState, call.getState);
  const report = useReport(call, s, {
    scenarioId: scenario.id,
    levelId: level.id,
    scenarioTitle: scenario.title,
    levelTitle: level.title,
    passcode,
  });
  const wrongPasscode = s.status === "error" && s.error?.code === "passcode-wrong";
  const over = s.status === "ended" || s.status === "error";
  // 網頁剛載入、還不知道有沒有記住通行碼時，先顯示開始畫面，不要閃出通行碼表單
  const needPasscode = hydrated && !passcode;
  const view = needPasscode ? "passcode" : s.status === "idle" ? "start" : over ? "end" : "call";

  // 離開這一頁時掛斷
  useEffect(() => () => call.hangUp(), [call]);

  // 換畫面（開始 → 通話 → 結束）時捲回最上面
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  // 通行碼不對：清掉記住的通行碼，讓表單重新出現
  useEffect(() => {
    if (wrongPasscode) savePasscode("");
  }, [wrongPasscode]);

  function again() {
    setCall(new LiveCall(WAIT_SEC[level.id]));
  }

  function start() {
    void call.start({
      scenario: scenario.id,
      level: level.id,
      passcode,
      ring: scenario.isPhoneCall,
    });
  }

  function end() {
    call.hangUp("你結束了這次練習。");
  }

  if (view === "passcode") {
    return (
      <div>
        <Heading scenario={scenario} level={level} />
        <div className="mt-6">
          <PasscodeForm
            wrong={wrongPasscode}
            onSaved={() => {
              if (over) again();
            }}
            hint="要開始練習，需要先輸入 Demo 通行碼（請向展示這個 App 的人索取）。輸入一次，這台電腦就會記住。"
          />
        </div>
      </div>
    );
  }

  if (view === "start") return <StartCard scenario={scenario} level={level} onStart={start} />;
  if (view === "end") return <EndScreen s={s} scenario={scenario} onAgain={again} report={report} />;
  return scenario.isPhoneCall ? (
    <PhoneCallScreen s={s} scenario={scenario} onEnd={end} />
  ) : (
    <InterviewScreen s={s} scenario={scenario} onEnd={end} />
  );
}

function Heading({ scenario, level }: { scenario: Scenario; level: Level }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <ScenarioIcon id={scenario.id} className="h-7 w-7" />
      </span>
      <div>
        <h1 className="text-2xl font-bold">
          {scenario.title}
          <span className="ml-2 align-middle text-base font-normal text-muted">{level.title}</span>
        </h1>
        <p className="mt-0.5 text-muted">
          你是{scenario.userRole}，對方是{scenario.aiRole}
        </p>
      </div>
    </div>
  );
}

/** 開始前說明的一個步驟：小圓圈數字＋標題＋內容 */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="flex items-center gap-3 text-lg font-bold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm text-accent-strong">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** 開始前的說明：整理成「對方可能會 → 你可以這樣說 → 準備好」三步，掃一眼就懂 */
function StartCard({ scenario, level, onStart }: { scenario: Scenario; level: Level; onStart: () => void }) {
  const phone = scenario.isPhoneCall;
  const realistic = level.id === "realistic";
  const guide = REALISTIC_GUIDE[phone ? "phone" : "interview"];
  const shownReplies = guide.replies.slice(0, 2);
  const moreReplies = guide.replies.slice(2);
  const endButton = phone ? "結束" : "結束面試";
  const ready: [ReactNode, string][] = [
    [<HeadphonesIcon key="h" className="h-5 w-5" />, "建議戴耳機，對方的聲音才不會被收進去"],
    [<MicIcon key="m" className="h-5 w-5" />, `不用按按鈕：${phone ? "接通後對方先開口" : "面試官先開口"}，換你時直接說`],
    [<ClockIcon key="c" className="h-5 w-5" />, `安靜 ${WAIT_SEC[level.id]} 秒才換對方說，中間卡住沒關係`],
    [<CardIcon key="t" className="h-5 w-5" />, `${phone ? "撥號時" : "開始時"}會出現任務卡，提醒你要說：${scenario.mustSay.join("、")}`],
    [<HandStopIcon key="s" className="h-5 w-5" />, `想停下來，隨時按「${endButton}」`],
  ];
  let n = 0;
  return (
    <div>
      <Heading scenario={scenario} level={level} />
      <div className="mt-6 space-y-4">
        {realistic && (
          <>
            <Step n={++n} title="對方可能會">
              <ul className="flex flex-wrap gap-2">
                {guide.tags.map((t) => (
                  <li key={t} className="rounded-full bg-accent-soft px-3 py-1 text-accent-strong">
                    {t}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-muted">這些都不是針對你。</p>
            </Step>
            <Step n={++n} title="你可以這樣說">
              <ul className="space-y-1.5">
                {shownReplies.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {moreReplies.length > 0 && (
                <details className="group mt-2">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full py-2 text-accent [&::-webkit-details-marker]:hidden">
                    看更多說法
                    <ChevronDownIcon className="h-5 w-5 transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="mt-1 space-y-1.5">
                    {moreReplies.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </details>
              )}
            </Step>
          </>
        )}
        <Step n={++n} title="準備好">
          <ul className="space-y-2.5">
            {ready.map(([icon, text]) => (
              <li key={text} className="flex gap-3">
                <span className="mt-0.5 shrink-0 text-accent">{icon}</span>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </Step>
      </div>
      {/* 手機上按鈕會黏在畫面下方，不用往下捲也找得到 */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-2 flex justify-center bg-gradient-to-t from-background from-60% to-transparent px-4 pt-5 pb-4">
        <button type="button" onClick={onStart} className={`w-full max-w-xs gap-2 shadow-lg ${primaryButton}`}>
          {phone ? <PhoneIcon className="h-6 w-6" /> : <BriefcaseIcon className="h-6 w-6" />}
          {phone ? "撥電話" : "開始面試"}
        </button>
      </div>
      <div className="mt-2 text-center">
        <Link href="/" className="inline-block py-2 text-muted underline underline-offset-4">
          ← 回首頁重新選擇
        </Link>
      </div>
    </div>
  );
}

function EndScreen({
  s,
  scenario,
  onAgain,
  report,
}: {
  s: LiveCallState;
  scenario: Scenario;
  onAgain: () => void;
  report: ReportState;
}) {
  const failed = s.status === "error" && s.error;
  const talked = s.userTurns > 0;
  const peer = s.info?.peerName ?? scenario.aiRole;
  return (
    <div className={NAV_SPACE}>
      <BottomNav />
      <div className="card p-6 text-center sm:p-8">
        {failed ? (
          <>
            <p className="text-4xl" aria-hidden>
              ⚠️
            </p>
            <h1 className="mt-3 text-2xl font-bold">{s.error!.title}</h1>
            <p className="mt-2 text-muted">{s.error!.nextStep}</p>
            {s.error!.code && s.error!.code !== "passcode-wrong" && (
              <p className="mt-2 text-xs text-muted">技術資訊：{s.error!.code}</p>
            )}
          </>
        ) : (
          <>
            <p className="text-4xl" aria-hidden>
              {talked ? "🎉" : "👋"}
            </p>
            <h1 className="mt-3 text-2xl font-bold">{talked ? "練習結束，辛苦了！" : "這次練習結束了"}</h1>
            <p className="mt-2 text-muted">{s.endNote}</p>
          </>
        )}
        {talked && (
          <p className="mt-4 text-lg">
            你說了 <b>{s.userTurns}</b> 段話・{scenario.isPhoneCall ? "通話" : "面試"} <b className="tabular-nums">{clock(s.callSec)}</b>
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={onAgain} className={primaryButton}>
            {failed ? "再試一次" : "再練一次（換新情境）"}
          </button>
          <Link href="/" className={linkButton}>
            ← 回首頁
          </Link>
        </div>
      </div>

      {talked && report.status !== "none" && (
        <ReportView status={report.status} result={report.result} peer={peer} />
      )}

      {s.info && (
        <section className="mt-6">
          <h2 className="text-lg font-bold">這次的情境</h2>
          <ul className="mt-2 space-y-1 text-muted">
            {s.info.card.map((t) => (
              <li key={t}>・{t}</li>
            ))}
          </ul>
        </section>
      )}

      {s.lines.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-lg font-bold">對話紀錄</summary>
          {/* 報告做好後，你說的話改用報告的逐字稿，跟上面「有狀況的地方」一致 */}
          <Transcript lines={report.result?.report.lines ?? s.lines} peerLabel={peer} tone="light" className="mt-3" />
        </details>
      )}
    </div>
  );
}
