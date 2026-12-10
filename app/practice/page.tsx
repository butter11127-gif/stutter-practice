import { Suspense } from "react";
import Disclaimer from "@/components/Disclaimer";
import PracticeSession from "./PracticeSession";

export default function PracticePage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:px-6">
      <Suspense fallback={<p className="text-center text-muted">載入中…</p>}>
        <PracticeSession />
      </Suspense>
      <Disclaimer />
    </main>
  );
}
