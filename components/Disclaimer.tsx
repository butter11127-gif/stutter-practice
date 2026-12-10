// 免責聲明（每一頁底部都放）。介面文字不能出現醫療相關的承諾。

export default function Disclaimer() {
  return (
    <p className="mx-auto mt-10 mb-8 flex w-fit max-w-full items-start gap-2 rounded-2xl border border-line bg-surface px-5 py-3 text-sm text-muted sm:items-center sm:rounded-full">
      <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 sm:mt-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </svg>
      <span>本工具為說話練習輔助，不提供醫療診斷或治療，不能取代語言治療師。</span>
    </p>
  );
}
