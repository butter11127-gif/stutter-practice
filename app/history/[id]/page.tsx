import { Suspense } from "react";
import Disclaimer from "@/components/Disclaimer";
import PracticeDetail from "./PracticeDetail";

export const metadata = { title: "練習紀錄" };

export default function PracticeDetailPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 sm:px-6 sm:pt-10">
      <Suspense fallback={<p className="mt-6 text-muted">讀取中…</p>}>
        <PracticeDetail />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
