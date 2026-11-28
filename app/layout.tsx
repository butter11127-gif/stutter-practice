import type { Metadata } from "next";
import "./globals.css";
import { APP_NAME } from "@/lib/scenarios";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "說話練習輔助工具：用語音跟 AI 角色練習講電話和面試。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant-TW" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
