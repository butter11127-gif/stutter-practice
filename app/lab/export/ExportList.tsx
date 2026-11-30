"use client";

// 開發測試用：列出這台裝置存的練習，按一下就把報告和錄音傳到跑網站的那台電腦。

import { useEffect, useState } from "react";
import { getPasscode } from "@/lib/passcode";
import { listReports, type SavedPractice } from "@/lib/report/storage";
import { findLevel, findScenario } from "@/lib/scenarios";

export default function ExportList() {
  const [items, setItems] = useState<SavedPractice[] | null>(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Record<string, string>>({});

  useEffect(() => {
    listReports()
      .then(setItems)
      .catch((e) => setError(`讀不到這台裝置存的練習：${e instanceof Error ? e.message : e}`));
  }, []);

  async function send(p: SavedPractice) {
    setSent((s) => ({ ...s, [p.report.id]: "傳送中…" }));
    try {
      const form = new FormData();
      form.append("report", JSON.stringify(p.report));
      for (const a of p.audio) form.append(`line-${a.lineId}`, a.blob, `line-${a.lineId}.wav`);
      const res = await fetch("/api/debug/upload", {
        method: "POST",
        headers: { "x-demo-passcode": encodeURIComponent(getPasscode()) },
        body: form,
      });
      const body = (await res.json().catch(() => null)) as { files?: number } | null;
      setSent((s) => ({ ...s, [p.report.id]: res.ok ? `✅ 已傳送（${body?.files ?? 0} 段錄音）` : `❌ 傳送失敗（${res.status}）` }));
    } catch (e) {
      setSent((s) => ({ ...s, [p.report.id]: `❌ 傳送失敗：${e instanceof Error ? e.message : e}` }));
    }
  }

  if (error) return <p className="mt-4 text-accent-strong">{error}</p>;
  if (!items) return <p className="mt-4">讀取中…</p>;
  if (items.length === 0) return <p className="mt-4">這台裝置還沒有存任何練習。</p>;
  return (
    <ul className="mt-4 space-y-3">
      {items.map((p) => (
        <li key={p.report.id} className="rounded-2xl border-2 border-line bg-surface px-4 py-3">
          <p className="font-bold">
            {new Date(p.report.createdAt).toLocaleString("zh-TW")}・{findScenario(p.report.scenarioId)?.title}・
            {findLevel(p.report.levelId)?.title}
          </p>
          <p className="text-sm text-muted">
            {p.audio.length} 段錄音・重複 {p.report.numbers.repeats}・贅字 {p.report.numbers.fillers}・長停頓{" "}
            {p.report.numbers.longPauses}
          </p>
          <button
            type="button"
            onClick={() => void send(p)}
            className="mt-2 rounded-full bg-accent px-5 py-2 font-bold text-white"
          >
            傳給 Claude 分析
          </button>
          {sent[p.report.id] && <p className="mt-1 text-sm">{sent[p.report.id]}</p>}
        </li>
      ))}
    </ul>
  );
}
