// 麥克風／錄音出錯時，顯示給使用者看的中文說明和下一步。
// 想改說明文字，改這個檔案就好。

export type MicErrorCode =
  | "denied"
  | "not-found"
  | "in-use"
  | "insecure"
  | "unsupported"
  | "unknown";

export type MicError = {
  code: MicErrorCode;
  title: string;
  nextStep: string;
};

const MESSAGES: Record<MicErrorCode, { title: string; nextStep: string }> = {
  denied: {
    title: "麥克風權限被拒絕",
    nextStep:
      "請點網址列左邊的圖示（鎖頭或調整圖示），把「麥克風」改成允許，再重新整理這一頁。",
  },
  "not-found": {
    title: "找不到麥克風",
    nextStep:
      "請確認麥克風或耳機有接好。外接的話，拔掉再插一次，然後重新整理這一頁。",
  },
  "in-use": {
    title: "麥克風正在被其他程式使用",
    nextStep:
      "請先關掉正在用麥克風的程式（例如視訊會議、錄音軟體），再試一次。",
  },
  insecure: {
    title: "這個網址不能使用麥克風",
    nextStep:
      "麥克風只能在 localhost 或 https:// 開頭的網址使用，請確認網址是否正確。",
  },
  unsupported: {
    title: "這個瀏覽器不支援錄音",
    nextStep: "請改用電腦版 Chrome 打開這個網頁。",
  },
  unknown: {
    title: "錄音時發生問題",
    nextStep: "請重新整理這一頁再試一次。如果一直發生，請改用電腦版 Chrome。",
  },
};

export function micError(code: MicErrorCode): MicError {
  return { code, ...MESSAGES[code] };
}

/** 把瀏覽器丟出來的錯誤，對應到上面其中一種 */
export function classifyMicError(e: unknown): MicErrorCode {
  const name =
    typeof e === "object" && e !== null && "name" in e
      ? String((e as { name: unknown }).name)
      : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "not-found";
  if (name === "NotReadableError" || name === "AbortError") return "in-use";
  return "unknown";
}
