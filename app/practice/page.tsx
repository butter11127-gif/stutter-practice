import { Suspense } from "react";
import PracticeSession from "./PracticeSession";

export default function PracticePage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
      <Suspense fallback={<p className="text-center text-muted">載入中…</p>}>
        <PracticeSession />
      </Suspense>
      <p className="mt-10 text-center text-sm text-muted">
        本工具為說話練習輔助，不提供醫療診斷或治療，不能取代語言治療師。
      </p>
    </main>
  );
}
