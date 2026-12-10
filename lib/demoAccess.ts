// Demo 通行碼的開關（網頁和伺服器都看這一個）。
//
// false：任何人打開網址就能直接練習，不用輸入通行碼。
//        2026-12-11 使用者決定：活動時很多人掃 QR code，直接給大家用。
// true ：要先輸入通行碼（Vercel 環境變數 DEMO_PASSCODE）才能用 AI，避免額度被陌生人用掉。
//        活動結束後想再鎖起來，把下面改成 true，存檔上傳就好。

export const PASSCODE_REQUIRED = false;
