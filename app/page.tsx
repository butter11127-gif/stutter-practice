// 首頁：兩個電話情境的大卡片，按下去直接進「真實」難度的開始畫面。
// 版面參考 Speak（大圓角卡片、粗大標題、底部浮動導覽列），顏色維持米白＋磚紅。

import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import { NAV_SPACE } from "@/lib/ui";
import { ACTIVE_SCENARIOS, APP_NAME, PRACTICE_LEVEL } from "@/lib/scenarios";

export default function Home() {
  return (
    <main className={`mx-auto w-full max-w-2xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14 ${NAV_SPACE}`}>
      <header className="mb-8">
        <p className="text-sm font-bold tracking-wide text-accent">電話練習</p>
        <h1 className="mt-1 text-4xl font-black tracking-tight sm:text-5xl">{APP_NAME}</h1>
        <p className="mt-3 text-lg text-muted">
          對方會趕時間、打斷你、猜錯你要說的話。在安全的地方，練習在壓力下把話說完。
        </p>
      </header>

      <ul className="space-y-4">
        {ACTIVE_SCENARIOS.map((s) => (
          <li key={s.id}>
            <Link
              href={`/practice?scenario=${s.id}&level=${PRACTICE_LEVEL}`}
              className="card group flex items-center gap-4 p-5 transition-transform hover:-translate-y-0.5 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent sm:gap-5 sm:p-6"
            >
              <span
                className="flex h-14 w-14 shrink-0 items-center justify-center self-start rounded-full bg-accent-soft text-3xl sm:h-20 sm:w-20 sm:self-center sm:text-5xl"
                aria-hidden
              >
                {s.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-2xl font-bold">{s.title}</span>
                <span className="mt-1 block text-muted">
                  你是{s.userRole}，對方是{s.aiRole}
                </span>
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {s.mustSay.map((item) => (
                    <span key={item} className="rounded-full bg-background px-2.5 py-0.5 text-sm">
                      {item}
                    </span>
                  ))}
                </span>
              </span>
              <span
                className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-xl text-white transition-colors group-hover:bg-accent-strong sm:flex"
                aria-hidden
              >
                ›
              </span>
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
