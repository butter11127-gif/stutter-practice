import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 用手機測試時，透過 cloudflared 的臨時 https 網址連進來（只影響開發模式）
  allowedDevOrigins: ["*.trycloudflare.com"],
  // prompts/ 裡的角色設定是在伺服器上讀檔，部署時要一起帶上去
  outputFileTracingIncludes: {
    "/api/live-token": ["./prompts/**/*"],
    // 報告 AI、會聽聲音的 AI 也會讀 prompts/report.md
    "/api/report": ["./prompts/**/*"],
    "/api/transcribe": ["./prompts/**/*"],
  },
  turbopack: {
    // 明確指定專案資料夾，避免 Next.js 誤抓使用者資料夾裡的其他檔案
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
