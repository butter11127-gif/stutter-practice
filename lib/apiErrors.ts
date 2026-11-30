// 呼叫 AI 服務出錯時，顯示給使用者看的中文說明和下一步。
// 伺服器和畫面共用這份清單。想改說明文字，改這個檔案就好。

export type ApiErrorCode =
  | "passcode-not-set"
  | "passcode-wrong"
  | "key-missing"
  | "no-audio"
  | "too-large"
  | "unsupported-format"
  | "ai-auth"
  | "ai-quota"
  | "ai-error"
  | "ai-network"
  | "network";

export type ApiErrorInfo = {
  code: ApiErrorCode;
  title: string;
  nextStep: string;
};

const ERRORS: Record<
  ApiErrorCode,
  { status: number; title: string; nextStep: string }
> = {
  "passcode-not-set": {
    status: 500,
    title: "網站還沒設定 Demo 通行碼",
    nextStep:
      "請網站管理者設定 DEMO_PASSCODE（自己電腦上是 .env.local；正式網站是 Vercel 的 Environment Variables，改完要重新部署）。",
  },
  "passcode-wrong": {
    status: 401,
    title: "Demo 通行碼不對",
    nextStep: "請重新輸入通行碼。",
  },
  "key-missing": {
    status: 500,
    title: "網站還沒設定 AI 金鑰",
    nextStep:
      "請網站管理者設定 GEMINI_API_KEY（自己電腦上是 .env.local；正式網站是 Vercel 的 Environment Variables，改完要重新部署）。",
  },
  "no-audio": {
    status: 400,
    title: "沒有收到錄音",
    nextStep: "請再錄一次。",
  },
  "too-large": {
    status: 413,
    title: "錄音檔太大",
    nextStep: "請錄短一點（60 秒以內）再試一次。",
  },
  "unsupported-format": {
    status: 415,
    title: "這種錄音格式還不支援",
    nextStep: "請改用電腦版 Chrome 錄音。",
  },
  "ai-auth": {
    status: 502,
    title: "AI 金鑰無效或沒有權限",
    nextStep:
      "請網站管理者確認 GEMINI_API_KEY 有完整複製（.env.local 或 Vercel 的 Environment Variables），而且金鑰所在的專案已經開通付費方案。",
  },
  "ai-quota": {
    status: 503,
    title: "AI 服務暫時太忙，或是額度用完了",
    nextStep:
      "請等一分鐘再試。如果一直這樣，請到 Google AI Studio 的 Billing 頁確認還有餘額。",
  },
  "ai-error": {
    status: 502,
    title: "AI 服務暫時出錯",
    nextStep: "請再試一次。",
  },
  "ai-network": {
    status: 504,
    title: "網站連不上 AI 服務",
    nextStep: "請確認電腦有連上網路，再試一次。",
  },
  network: {
    status: 0,
    title: "網路連線有問題",
    nextStep: "請確認網路連線，再試一次。",
  },
};

export function apiErrorInfo(code: ApiErrorCode): ApiErrorInfo {
  const { title, nextStep } = ERRORS[code];
  return { code, title, nextStep };
}

export function apiErrorStatus(code: ApiErrorCode): number {
  return ERRORS[code].status;
}

export function isApiErrorInfo(x: unknown): x is ApiErrorInfo {
  return (
    typeof x === "object" &&
    x !== null &&
    "code" in x &&
    typeof (x as { code: unknown }).code === "string" &&
    (x as { code: string }).code in ERRORS
  );
}
