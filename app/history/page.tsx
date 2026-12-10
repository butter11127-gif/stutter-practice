import Disclaimer from "@/components/Disclaimer";
import HistoryView from "./HistoryView";

export const metadata = { title: "練習紀錄" };

export default function HistoryPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-3xl font-bold sm:text-4xl">練習紀錄</h1>
      <p className="mt-3 text-muted">
        這裡會保存你在本裝置（此瀏覽器）中的練習紀錄，
        <span className="inline-block">方便你回顧自己的練習過程。</span>
      </p>
      <HistoryView />
      <Disclaimer />
    </main>
  );
}
