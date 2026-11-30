"use client";

// 底部浮動的膠囊導覽列：練習、紀錄。通話中不顯示（練習頁自己決定要不要放）。

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function ChartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 19h16" />
      <path d="M5 15l4-4 3 3 6-7" />
    </svg>
  );
}

const ITEMS = [
  { href: "/", label: "練習", icon: <MicIcon />, match: (p: string) => p === "/" || p.startsWith("/practice") },
  { href: "/history", label: "紀錄", icon: <ChartIcon />, match: (p: string) => p.startsWith("/history") },
];

/** 讀網址要包在 Suspense 裡（Next.js 16 的規定）；讀到之前先畫沒有選取狀態的導覽列 */
export default function BottomNav() {
  return (
    <Suspense fallback={<NavBar pathname="" />}>
      <NavWithPath />
    </Suspense>
  );
}

function NavWithPath() {
  return <NavBar pathname={usePathname()} />;
}

function NavBar({ pathname }: { pathname: string }) {
  return (
    <nav
      aria-label="主要頁面"
      className="fixed inset-x-0 bottom-0 z-30 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <div className="pill-shadow flex gap-1 rounded-full border border-line bg-surface/95 p-1.5 backdrop-blur">
        {ITEMS.map((it) => {
          const active = it.match(pathname);
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-w-28 flex-col items-center rounded-full px-6 py-2 text-sm font-bold transition-colors ${
                active ? "bg-accent-soft text-accent-strong" : "text-muted hover:text-foreground"
              }`}
            >
              {it.icon}
              <span className="mt-0.5">{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

