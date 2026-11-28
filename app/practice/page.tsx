import { Suspense } from "react";
import PracticePlaceholder from "./PracticePlaceholder";

export default function PracticePage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 sm:px-6">
      <Suspense fallback={<p className="text-center text-muted">載入中…</p>}>
        <PracticePlaceholder />
      </Suspense>
    </main>
  );
}
