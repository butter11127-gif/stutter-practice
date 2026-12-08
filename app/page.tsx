// 首頁：兩個電話情境的卡片，按下去直接進「真實」難度的開始畫面。
// 2026-12-08 平靜療癒風：字少一點、線條圖示取代表情符號、顏色柔和的磚紅。

import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import { ChevronRightIcon, ScenarioIcon } from "@/components/icons";
import { NAV_SPACE } from "@/lib/ui";
import { ACTIVE_SCENARIOS, APP_NAME, PRACTICE_LEVEL } from "@/lib/scenarios";

export default function Home() {
  return (
    <main className={`mx-auto w-full max-w-2xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14 ${NAV_SPACE}`}>
      <header className="mb-8">
        <p className="text-sm font-bold tracking-wide text-accent">{APP_NAME}</p>
        <h1 className="mt-2 text-3xl leading-snug font-bold sm:text-4xl">
          今天想練習<span className="inline-block">哪一通電話？</span>
        </h1>
        <p className="mt-3 text-lg text-muted">慢慢來，卡住也沒關係。</p>
      </header>

      <ul className="space-y-4">
        {ACTIVE_SCENARIOS.map((s) => (
          <li key={s.id}>
            <Link
              href={`/practice?scenario=${s.id}&level=${PRACTICE_LEVEL}`}
              className="card group flex items-center gap-4 p-5 transition-colors hover:border-accent/40 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent sm:p-6"
            >
              <span className="flex h-14 w-14 shrink-0 items-center justify-center self-start rounded-2xl bg-accent-soft text-accent">
                <ScenarioIcon id={s.id} className="h-7 w-7" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold">{s.title}</span>
                <span className="mt-0.5 block text-muted">
                  你是{s.userRole}，對方是{s.aiRole}
                </span>
                <span className="mt-3 flex flex-wrap gap-1.5" aria-label="一定要說出口的內容">
                  {s.mustSay.map((item) => (
                    <span key={item} className="rounded-full bg-accent-soft px-2.5 py-0.5 text-sm text-accent-strong">
                      {item}
                    </span>
                  ))}
                </span>
              </span>
              <ChevronRightIcon className="h-6 w-6 shrink-0 text-muted transition-colors group-hover:text-accent" />
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-10 text-center text-sm text-muted">
        本工具為說話練習輔助，不提供醫療診斷或治療，不能取代語言治療師。
      </p>
      <BottomNav />
    </main>
  );
}
