"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { findLevel, findScenario } from "@/lib/scenarios";
import RecorderTest from "./RecorderTest";

// 練習頁的暫時畫面。錄音和對話會在接下來的里程碑做進來。
export default function PracticePlaceholder() {
  const params = useSearchParams();
  const scenario = findScenario(params.get("scenario"));
  const level = findLevel(params.get("level"));

  const backLink = (
    <Link
      href="/"
      className="mt-8 inline-flex h-12 items-center justify-center rounded-full border-2 border-line bg-surface px-6 font-bold transition-colors hover:border-accent/50"
    >
      ← 回首頁重新選擇
    </Link>
  );

  if (!scenario || !level) {
    return (
      <div className="text-center">
        <p className="text-lg">找不到你選的情境或難度，請回首頁重新選擇。</p>
        {backLink}
      </div>
    );
  }

  return (
    <div className="text-center">
      <div className="rounded-2xl border-2 border-line bg-surface p-8">
        <span className="text-5xl" aria-hidden="true">
          {scenario.icon}
        </span>
        <h1 className="mt-4 text-2xl font-bold">
          {scenario.title}・{level.title}
        </h1>
        <p className="mt-2 text-muted">
          你是{scenario.userRole}，對方是{scenario.aiRole}
        </p>
        <p className="mt-6 rounded-xl bg-accent-soft px-4 py-3">
          對話功能還在製作中，這一頁先讓你測試錄音。
        </p>
      </div>
      <RecorderTest />
      {backLink}
    </div>
  );
}
