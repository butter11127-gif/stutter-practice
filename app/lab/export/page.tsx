import ExportList from "./ExportList";

export const metadata = { title: "傳送練習紀錄（測試用）" };

export default function ExportPage() {
  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-2xl font-bold">傳送練習紀錄（測試用）</h1>
      <p className="mt-2 text-muted">
        把這台裝置存的練習報告和你的錄音，傳到跑網站的那台電腦，讓 Claude 分析報告哪裡漏標。只會傳到那台電腦。
      </p>
      <ExportList />
    </main>
  );
}
