// 首頁：上方淡杏色的介紹區＋兩個電話情境卡片。
// 2026-12-10 照使用者的品牌設計「語你同行 SPEAKEASY」：電腦上兩張卡片並排、有說明和「開始練習」；
// 手機上卡片精簡成一行（圖示、名稱、箭頭）。

import Link from "next/link";
import Disclaimer from "@/components/Disclaimer";
import { ChevronRightIcon, ScenarioIcon } from "@/components/icons";
import { ACTIVE_SCENARIOS, PRACTICE_LEVEL } from "@/lib/scenarios";

/** 介紹區右邊的插圖：兩個疊在一起的對話框 */
function ChatArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden>
      <path d="M118 14h46a26 26 0 0 1 0 52h-6l4 14-16-14h-28a26 26 0 0 1 0-52z" fill="var(--accent-soft)" />
      <path d="M54 40h62a30 30 0 0 1 0 60H74l-22 18 6-18a30 30 0 0 1-4-60z" fill="var(--brand)" opacity="0.85" />
      <circle cx="68" cy="70" r="6" fill="#fff" />
      <circle cx="86" cy="70" r="6" fill="#fff" />
      <circle cx="104" cy="70" r="6" fill="#fff" />
    </svg>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 sm:px-6 sm:pt-8">
      <section className="relative overflow-hidden rounded-[2rem] bg-hero px-6 py-8 sm:px-12 sm:py-12">
        <span className="absolute -top-20 -right-20 h-36 w-36 rounded-full bg-accent-soft/70 sm:-top-16 sm:-right-16 sm:h-48 sm:w-48" aria-hidden />
        <div className="relative flex items-center justify-between gap-6">
          <div>
            <h1 className="text-4xl font-bold sm:text-5xl">說話練習</h1>
            <p className="mt-4 max-w-md text-muted sm:text-lg">
              在貼近日常的情境中練習表達，體驗對方可能趕時間、打斷對話或誤解意思的情況。幫助你更自在地應對真實的對話。
            </p>
          </div>
          <ChatArt className="hidden w-52 shrink-0 md:block" />
        </div>
      </section>

      <h2 className="mt-8 text-xl font-bold">選擇練習情境</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {ACTIVE_SCENARIOS.map((s) => (
          <li key={s.id}>
            <Link
              href={`/practice?scenario=${s.id}&level=${PRACTICE_LEVEL}`}
              className="card group flex h-full items-center gap-4 p-4 transition-colors hover:border-brand focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent sm:flex-col sm:items-stretch sm:p-6"
            >
              <span className="flex items-center gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-brand">
                  <ScenarioIcon id={s.id} className="h-7 w-7" />
                </span>
                <span className="text-xl font-bold">{s.title}</span>
              </span>

              {/* 電腦版才顯示的說明 */}
              <span className="hidden flex-1 text-muted sm:block">
                <span className="block">{s.intro}</span>
                <span className="mt-2 block">需要清楚表達：</span>
                <span className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5">
                  {s.mustSay.map((item) => (
                    <span key={item} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                      {item}
                    </span>
                  ))}
                </span>
              </span>
              <span className="hidden h-12 items-center justify-center gap-2 rounded-full bg-accent text-lg font-bold text-white transition-colors group-hover:bg-accent-strong sm:flex">
                開始練習
                <span aria-hidden>→</span>
              </span>

              {/* 手機版：只有箭頭 */}
              <ChevronRightIcon className="ml-auto h-6 w-6 shrink-0 text-muted sm:hidden" />
            </Link>
          </li>
        ))}
      </ul>

      <Disclaimer />
    </main>
  );
}
