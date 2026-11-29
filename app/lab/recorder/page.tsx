import type { Metadata } from "next";
import Link from "next/link";
import RecorderTest from "./RecorderTest";

export const metadata: Metadata = { title: "錄音測試" };

// 里程碑 1、2 的錄音和轉文字測試頁（正式練習已經改成免按鈕的即時對話）
export default function RecorderLabPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 text-center sm:px-6">
      <Link href="/" className="text-muted underline underline-offset-4">
        ← 回首頁
      </Link>
      <h1 className="mt-4 text-2xl font-bold">錄音測試</h1>
      <RecorderTest />
    </main>
  );
}
