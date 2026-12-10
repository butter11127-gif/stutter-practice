"use client";

// 頁首：左邊標誌，右邊「練習／紀錄」。手機上收進右上角的選單（☰）。

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { Logo } from "./Logo";

const ITEMS = [
  { href: "/", label: "練習", match: (p: string) => p === "/" || p.startsWith("/practice") },
  { href: "/history", label: "紀錄", match: (p: string) => p.startsWith("/history") },
];

/** 讀網址要包在 Suspense 裡（Next.js 16 的規定）；讀到之前先畫沒有選取狀態的頁首 */
export default function SiteHeader() {
  return (
    <Suspense fallback={<Header pathname="" />}>
      <HeaderWithPath />
    </Suspense>
  );
}

function HeaderWithPath() {
  return <Header pathname={usePathname()} />;
}

function Header({ pathname }: { pathname: string }) {
  // 記住「在哪一頁打開選單」：換頁後自動收起來
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:h-20 sm:px-6">
        <Link href="/" aria-label="回首頁" className="rounded-xl focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent">
          <Logo />
        </Link>

        <nav aria-label="主要頁面" className="hidden gap-2 sm:flex">
          {ITEMS.map((it) => (
            <NavLink key={it.href} {...it} active={it.match(pathname)} />
          ))}
        </nav>

        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-foreground hover:bg-accent-soft sm:hidden"
          aria-label={open ? "關閉選單" : "打開選單"}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {open && (
        <nav id="mobile-menu" aria-label="主要頁面" className="border-t border-line px-4 pb-3 sm:hidden">
          {ITEMS.map((it) => (
            <Link
              key={it.href}
              href={it.href}
              aria-current={it.match(pathname) ? "page" : undefined}
              onClick={() => setOpenOn(null)}
              className={`mt-2 flex h-12 items-center rounded-xl px-4 text-lg font-bold ${
                it.match(pathname) ? "bg-accent-soft text-accent-strong" : "text-foreground hover:bg-accent-soft/60"
              }`}
            >
              {it.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

function NavLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`relative flex h-11 items-center px-4 font-bold transition-colors ${
        active ? "text-accent-strong" : "text-muted hover:text-foreground"
      }`}
    >
      {label}
      {active && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand" aria-hidden />}
    </Link>
  );
}
