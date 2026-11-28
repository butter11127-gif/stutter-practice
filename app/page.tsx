"use client";

import { useState } from "react";
import Link from "next/link";
import {
  APP_NAME,
  LEVELS,
  SCENARIOS,
  type LevelId,
  type ScenarioId,
} from "@/lib/scenarios";

function StepBadge({ n }: { n: number }) {
  return (
    <span className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-base font-bold text-white">
      {n}
    </span>
  );
}

export default function Home() {
  const [scenarioId, setScenarioId] = useState<ScenarioId | null>(null);
  const [levelId, setLevelId] = useState<LevelId | null>(null);

  const scenario = SCENARIOS.find((s) => s.id === scenarioId);
  const level = LEVELS.find((l) => l.id === levelId);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
      <header className="mb-10 text-center">
        <h1 className="text-3xl font-bold tracking-wide sm:text-4xl">
          {APP_NAME}
        </h1>
        <p className="mt-3 text-lg text-muted">
          在安全的環境裡，從輕鬆到真實，一步步練習講電話和面試。
        </p>
      </header>

      <section aria-labelledby="step-scenario" className="mb-10">
        <h2
          id="step-scenario"
          className="mb-4 flex items-center text-xl font-bold"
        >
          <StepBadge n={1} />
          選擇情境
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {SCENARIOS.map((s) => {
            const selected = s.id === scenarioId;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setScenarioId(s.id)}
                className={`flex flex-col rounded-2xl border-2 p-5 text-left transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  selected
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-surface hover:border-accent/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-3xl" aria-hidden="true">
                    {s.icon}
                  </span>
                  <span className="rounded-full border border-line bg-surface px-2.5 py-0.5 text-sm text-muted">
                    {s.isPhoneCall ? "講電話" : "面對面"}
                  </span>
                </div>
                <span className="mt-3 text-xl font-bold">{s.title}</span>
                <span className="mt-1 text-base text-muted">
                  你是{s.userRole}，對方是{s.aiRole}
                </span>
                <span className="mt-4 text-sm font-bold text-muted">
                  練習說出口
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {s.mustSay.map((item) => (
                    <span
                      key={item}
                      className="rounded-md bg-background px-2 py-0.5 text-sm"
                    >
                      {item}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="step-level" className="mb-10">
        <h2 id="step-level" className="mb-4 flex items-center text-xl font-bold">
          <StepBadge n={2} />
          選擇難度
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {LEVELS.map((l) => {
            const selected = l.id === levelId;
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setLevelId(l.id)}
                className={`flex flex-col rounded-2xl border-2 p-5 text-left transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  selected
                    ? "border-accent bg-accent-soft"
                    : "border-line bg-surface hover:border-accent/50"
                }`}
              >
                <span className="text-xl font-bold">{l.title}</span>
                <span className="mt-2 text-base text-muted">
                  {l.description}
                </span>
                {l.note && (
                  <span className="mt-3 text-sm font-bold text-accent">
                    {l.note}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <div className="flex flex-col items-center gap-3">
        {scenario && level ? (
          <Link
            href={`/practice?scenario=${scenario.id}&level=${level.id}`}
            className="inline-flex h-14 items-center justify-center rounded-full bg-accent px-10 text-lg font-bold text-white transition-colors hover:bg-accent-strong"
          >
            開始練習：{scenario.title}・{level.title}
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="inline-flex h-14 cursor-not-allowed items-center justify-center rounded-full bg-line px-10 text-lg font-bold text-muted"
          >
            開始練習
          </button>
        )}
        {!(scenario && level) && (
          <p className="text-sm text-muted">先選一個情境和一個難度</p>
        )}
      </div>

      <footer className="mt-16 border-t border-line pt-6 text-center text-sm text-muted">
        本工具為說話練習輔助，不提供醫療診斷或治療，不能取代語言治療師。
      </footer>
    </main>
  );
}
