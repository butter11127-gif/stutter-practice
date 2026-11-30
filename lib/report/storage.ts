"use client";

// 把報告和你的錄音存在這台裝置的瀏覽器裡（IndexedDB），不會上傳。
// 瀏覽器不讓存（例如無痕模式）時安靜地略過，報告照常顯示。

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
  const audio = await all<{ reportId: string; lineId: number; blob: Blob }>("audio");
  db.close();
  return reports
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((report) => ({
      report,
      audio: audio.filter((a) => a.reportId === report.id).map(({ lineId, blob }) => ({ lineId, blob })),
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

/** 存一次練習的報告和每段話的錄音（key：對話紀錄的行編號）。成功回傳 true */
export async function saveReport(report: PracticeReport, audio: Map<number, Blob>): Promise<boolean> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["reports", "audio"], "readwrite");
      tx.objectStore("reports").put(report);
      for (const [lineId, blob] of audio)
        tx.objectStore("audio").put({ key: `${report.id}:${lineId}`, reportId: report.id, lineId, blob });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
    return true;
  } catch (e) {
    console.warn("[report] 存不進瀏覽器（例如無痕模式），這次只在畫面上顯示", e);
    return false;
  }
}
