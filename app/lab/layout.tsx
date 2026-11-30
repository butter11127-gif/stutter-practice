// /lab 底下是開發測試用的頁面（錄音測試、即時對話實驗、傳送練習紀錄）。
// 正式網站（部署到 Vercel 後）不顯示，自己電腦上 npm run dev 才看得到。

import { notFound } from "next/navigation";

export default function LabLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
