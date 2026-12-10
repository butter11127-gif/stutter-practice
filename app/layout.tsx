import type { Metadata } from "next";
import { Chiron_GoRound_TC, Inter } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import { APP_NAME, APP_NAME_EN } from "@/lib/scenarios";

// 中文：昭源圓體（Chiron GoRound TC，跟思源柔黑一樣圓潤）；英文、數字：Inter。
// 字型檔在部署時就下載好放在我們自己的網站，不會每次都去 Google 拿。
const round = Chiron_GoRound_TC({ subsets: ["latin"], display: "swap", preload: false, variable: "--font-round" });
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} ${APP_NAME_EN}`, template: `%s｜${APP_NAME}` },
  description: "陪你在日常情境中練習說話，記錄說話經驗。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-Hant-TW" className={`h-full antialiased ${round.variable} ${inter.variable}`}>
      <body className="min-h-full flex flex-col">
        <SiteHeader />
        {children}
      </body>
    </html>
  );
}
