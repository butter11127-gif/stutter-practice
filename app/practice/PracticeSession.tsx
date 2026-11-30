"use client";

// 練習頁：開始前的說明 → 通話（或面試）→ 結束畫面。
// 每次練習的店家、公司、訂單內容都由 AI 隨機編，接通前會出現這次的任務卡。

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import BottomNav from "@/components/BottomNav";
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

/** 「真實」難度開始前的說明：會遇到什麼、可以怎麼應對 */
function RealisticGuideBox({ scenario }: { scenario: Scenario }) {
  const guide = REALISTIC_GUIDE[scenario.isPhoneCall ? "phone" : "interview"];
  const endButton = scenario.isPhoneCall ? "結束" : "結束面試";
  return (
    <div className="mt-4 rounded-2xl bg-background px-4 py-3">
      <h2 className="font-bold">這個難度會遇到真實生活裡的壓力</h2>
      <ul className="mt-1.5 space-y-0.5">
        {guide.pressures.map((t) => (
          <li key={t}>・{t}</li>
        ))}
      </ul>
      <p className="mt-1.5 text-sm text-muted">這些都不是針對你，隨時可以按「{endButton}」。</p>
      <h2 className="mt-3 font-bold">可以試試這樣應對</h2>
      <ul className="mt-1.5 space-y-0.5">
        {guide.replies.map((t) => (
          <li key={t}>・{t}</li>
        ))}
      </ul>
    </div>
  );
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
    <div className="text-center">
      <span className="text-5xl" aria-hidden>
        {scenario.icon}
      </span>
      <h1 className="mt-3 text-2xl font-bold">
        {scenario.title}・{level.title}
      </h1>
      <p className="mt-1 text-muted">
        你是{scenario.userRole}，對方是{scenario.aiRole}
      </p>
    </div>
  );
}

function StartCard({ scenario, level, onStart }: { scenario: Scenario; level: Level; onStart: () => void }) {
  const phone = scenario.isPhoneCall;
  const tips = [
    ["🎧", "建議戴耳機，對方的聲音才不會被麥克風收進去。"],
    ["🗣️", `不用按任何按鈕：${phone ? "接通後對方會先開口" : "面試官會先開口"}，換你的時候直接說就好。`],
    ["⏳", `你安靜超過 ${WAIT_SEC[level.id]} 秒，才算說完、換對方說。中間卡住也沒關係，慢慢來。`],
    ["✋", phone ? "想停下來，隨時按紅色的「結束」。" : "想停下來，隨時按「結束面試」。"],
  ];
  return (
    <div className="card p-5 sm:p-8">
      <Heading scenario={scenario} level={level} />
      {level.id === "realistic" && <RealisticGuideBox scenario={scenario} />}
      <p className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 text-center">
        這次的{phone ? "店家、公司" : "公司、職缺"}和細節都是隨機編的，
        {phone ? "撥號時" : "開始時"}會出現「任務卡」，提醒你這次要說什麼。
        <span className="mt-1 block text-sm text-muted">一定要說出口：{scenario.mustSay.join("、")}</span>
      </p>
      <ul className="mt-4 space-y-2">
        {tips.map(([icon, text]) => (
          <li key={text} className="flex gap-3">
            <span aria-hidden>{icon}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      {/* 手機上按鈕會黏在畫面下方，不用往下捲也找得到 */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-4 flex justify-center bg-gradient-to-t from-surface from-60% to-transparent px-5 pt-3 pb-3 sm:-mx-8 sm:px-8">
        <button type="button" onClick={onStart} className={`w-full max-w-xs shadow-lg ${primaryButton}`}>
          {phone ? "📞 撥電話" : "💼 開始面試"}
        </button>
      </div>
      <div className="mt-4 text-center">
        <Link href="/" className="text-muted underline underline-offset-4">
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
