"use client";

// 單次練習：用報告畫面顯示那次的報告，▶ 播當時的錄音；可以刪除。

import { ScenarioIcon } from "@/components/icons";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import ReportView from "@/app/practice/ReportView";
import { deleteReport, getPractice, type SavedPractice } from "@/lib/report/storage";
import { findScenario } from "@/lib/scenarios";

export default function PracticeDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = decodeURIComponent(params.id);
  const [item, setItem] = useState<SavedPractice | null | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    getPractice(id).then(setItem, () => setItem(null));
  }, [id]);

  const scenario = item ? findScenario(item.report.scenarioId) : undefined;
  const d = item ? new Date(item.report.createdAt) : null;
  return (
    <>
      <Link href="/history" className="text-muted underline underline-offset-4">
        ← 回練習紀錄
      </Link>
      {item === undefined && <p className="mt-6 text-muted">讀取中…</p>}
      {item === null && <p className="mt-6">找不到這次練習，可能已經刪除了。</p>}
      {item && (
        <>
          <h1 className="mt-4 flex items-center gap-3 text-3xl font-black tracking-tight">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              <ScenarioIcon id={scenario?.id} className="h-6 w-6" />
            </span>
            {scenario?.title ?? "練習"}
            {item.report.sample && <span className="ml-2 align-middle text-base font-normal text-muted">（範例）</span>}
          </h1>
          <p className="mt-1 text-muted">{d?.toLocaleString("zh-TW", { dateStyle: "medium", timeStyle: "short" })}</p>
          <ReportView
            status="done"
            result={{ report: item.report, audio: new Map(item.audio.map((a) => [a.lineId, a.blob])) }}
            peer="對方"
          />
          <div className="mt-8">
            {confirming ? (
              <div className="card flex flex-wrap items-center gap-3 p-4">
                <span>確定要刪除這次練習的報告和錄音嗎？</span>
                <button
                  type="button"
                  className="rounded-full bg-accent px-5 py-2 font-bold text-white"
                  onClick={() => void deleteReport(id).then(() => router.push("/history"))}
                >
                  刪除
                </button>
                <button type="button" className="rounded-full border-2 border-line px-5 py-2 font-bold" onClick={() => setConfirming(false)}>
                  取消
                </button>
              </div>
            ) : (
              <button type="button" className="text-muted underline underline-offset-4" onClick={() => setConfirming(true)}>
                刪除這次紀錄
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
