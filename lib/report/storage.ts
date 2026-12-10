"use client";

// 把報告和你的錄音存在這台裝置的瀏覽器裡（IndexedDB），不會上傳。
// 瀏覽器不讓存（例如無痕模式）時，報告照常顯示，報告下面會說明這次沒存到。
// 錄音存成一般的位元組（ArrayBuffer），不直接存 Blob：iPhone Safari 存 Blob 常常失敗，
// 失敗時連報告也一起存不進去（2026-12-11 使用者用 iPhone Safari 測出來）。

import type { PracticeReport } from "./types";

const DB_NAME = "stutter-practice";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("reports")) db.createObjectStore("reports", { keyPath: "id" });
      if (!db.objectStoreNames.contains("audio")) {
        const s = db.createObjectStore("audio", { keyPath: "key" });
        s.createIndex("reportId", "reportId");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export type SavedPractice = { report: PracticeReport; audio: { lineId: number; blob: Blob }[] };

/** 存在瀏覽器裡的一段錄音。舊紀錄是直接存 blob，新紀錄存 bytes＋type */
type StoredAudio = { key: string; reportId: string; lineId: number; blob?: Blob; bytes?: ArrayBuffer; type?: string };

/** 把一段錄音轉成要存的格式（一般的位元組，所有瀏覽器都存得進去） */
export async function toStoredAudio(reportId: string, lineId: number, blob: Blob) {
  return { key: `${reportId}:${lineId}`, reportId, lineId, bytes: await blob.arrayBuffer(), type: blob.type || "audio/wav" };
}

/** 把存著的錄音還原成可以播放的聲音檔（新舊格式都可以） */
export function fromStoredAudio(rec: StoredAudio): { lineId: number; blob: Blob } {
  const blob = rec.blob ?? new Blob([rec.bytes ?? new ArrayBuffer(0)], { type: rec.type ?? "audio/wav" });
  return { lineId: rec.lineId, blob };
}

/** 存練習的結果：ok＝報告有存到；audio＝錄音也有存到；error＝沒存到時瀏覽器給的原因 */
export type SaveResult = { ok: boolean; audio: boolean; error?: string };

/** 讀出這台裝置存的所有練習（新的在前） */
export async function listReports(): Promise<SavedPractice[]> {
  const db = await openDb();
  const all = <T,>(store: string) =>
    new Promise<T[]>((resolve, reject) => {
      const r = db.transaction(store).objectStore(store).getAll();
      r.onsuccess = () => resolve(r.result as T[]);
      r.onerror = () => reject(r.error);
    });
  const reports = await all<PracticeReport>("reports");
  const audio = await all<StoredAudio>("audio");
  db.close();
  return reports
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((report) => ({
      report,
      audio: audio.filter((a) => a.reportId === report.id).map(fromStoredAudio),
    }));
}

/** 讀一次練習（含錄音）；找不到回傳 null */
export async function getPractice(id: string): Promise<SavedPractice | null> {
  return (await listReports()).find((p) => p.report.id === id) ?? null;
}

function run(stores: string[], work: (tx: IDBTransaction) => void): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, "readwrite");
        work(tx);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

/** 刪掉一次練習（報告和錄音一起刪） */
export async function deleteReport(id: string): Promise<void> {
  const keys = (await getPractice(id))?.audio.map((a) => `${id}:${a.lineId}`) ?? [];
  await run(["reports", "audio"], (tx) => {
    tx.objectStore("reports").delete(id);
    for (const k of keys) tx.objectStore("audio").delete(k);
  });
}

/** 加入範例資料（已經有的會被同 id 的覆蓋，不會重複） */
export async function addSampleReports(): Promise<void> {
  const { makeSampleReports } = await import("./samples");
  const samples = makeSampleReports(new Date());
  await run(["reports"], (tx) => {
    for (const r of samples) tx.objectStore("reports").put(r);
  });
}

/** 清除所有範例資料 */
export async function clearSampleReports(): Promise<void> {
  const ids = (await listReports()).filter((p) => p.report.sample).map((p) => p.report.id);
  await run(["reports"], (tx) => {
    for (const id of ids) tx.objectStore("reports").delete(id);
  });
}

/** 存一次練習的報告和每段話的錄音（key：對話紀錄的行編號）。
 *  錄音存不進去時，至少把報告（數字）存起來。 */
export async function saveReport(report: PracticeReport, audio: Map<number, Blob>): Promise<SaveResult> {
  const why = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));
  let error: string;
  try {
    const recs = await Promise.all([...audio].map(([lineId, blob]) => toStoredAudio(report.id, lineId, blob)));
    await run(["reports", "audio"], (tx) => {
      tx.objectStore("reports").put(report);
      for (const r of recs) tx.objectStore("audio").put(r);
    });
    return { ok: true, audio: true };
  } catch (e) {
    error = why(e);
    console.warn("[report] 報告和錄音存不進瀏覽器，改成只存報告", e);
  }
  try {
    await run(["reports"], (tx) => {
      tx.objectStore("reports").put(report);
    });
    return { ok: true, audio: false, error };
  } catch (e) {
    console.warn("[report] 存不進瀏覽器（例如無痕模式），這次只在畫面上顯示", e);
    return { ok: false, audio: false, error: why(e) };
  }
}
