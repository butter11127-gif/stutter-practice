// 品牌標誌「語你同行 SPEAKEASY」：雲朵形狀的對話框，中間一條柔和的波浪（說話的聲音）。
// 顏色用 CSS 變數（--brand 杏桃橘），換色只要改 globals.css。

import { APP_NAME, APP_NAME_EN } from "@/lib/scenarios";

/** 只有圖形（不含文字） */
export function LogoMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="47" cy="19" r="12" fill="var(--brand)" opacity="0.45" />
      <g fill="var(--brand)">
        <circle cx="37" cy="31" r="18" />
        <circle cx="22" cy="25" r="13" />
        <circle cx="20" cy="40" r="13" />
        <rect x="20" y="32" width="33" height="21" rx="10.5" />
        <path d="M13 47 9 59l14-7z" />
      </g>
      <path d="M19 37c4-6 8-6 12 0s8 6 12 0" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

/** 圖形＋中英文名稱，用在頁首 */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const big = size === "lg";
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={big ? "h-14 w-14" : "h-10 w-10"} />
      <span className="flex flex-col leading-none">
        <span className={`font-bold text-foreground ${big ? "text-3xl" : "text-xl"}`}>{APP_NAME}</span>
        <span className={`mt-1 font-semibold tracking-[0.3em] text-muted ${big ? "text-sm" : "text-[0.55rem]"}`}>
          {APP_NAME_EN}
        </span>
      </span>
    </span>
  );
}
