import BottomNav from "@/components/BottomNav";
import { NAV_SPACE } from "@/lib/ui";
import HistoryView from "./HistoryView";

export const metadata = { title: "練習紀錄" };

export default function HistoryPage() {
  return (
    <main className={`mx-auto w-full max-w-2xl flex-1 px-4 pt-10 sm:px-6 sm:pt-14 ${NAV_SPACE}`}>
      <h1 className="text-4xl font-black tracking-tight sm:text-5xl">練習紀錄</h1>
      <p className="mt-2 text-muted">紀錄只存在這台裝置的瀏覽器裡。</p>
      <HistoryView />
      <BottomNav />
    </main>
  );
}
