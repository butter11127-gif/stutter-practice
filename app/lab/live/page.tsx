import type { Metadata } from "next";
import LiveExperiment from "./LiveExperiment";

export const metadata: Metadata = { title: "即時對話小實驗" };

export default function LiveLabPage() {
  return <LiveExperiment />;
}
