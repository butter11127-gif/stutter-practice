import "server-only";

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import {
  apiErrorInfo,
  apiErrorStatus,
  type ApiErrorCode,
} from "@/lib/apiErrors";
import { PASSCODE_REQUIRED } from "@/lib/demoAccess";

/** 伺服器內部用的錯誤，帶一個錯誤代碼 */
export class AppError extends Error {
  code: ApiErrorCode;
  constructor(code: ApiErrorCode) {
    super(code);
    this.code = code;
  }
}

export function errorResponse(code: ApiErrorCode): NextResponse {
  return NextResponse.json(
    { error: apiErrorInfo(code) },
    { status: apiErrorStatus(code) },
  );
}

/**
 * 檢查 Demo 通行碼。沒有通行碼就不能呼叫 AI，避免網址公開後額度被別人用掉。
 * 通過時回傳 null；不通過時回傳要直接送回去的錯誤。
 */
/**
 * 通行碼比對前先整理：全形字轉半形（中文輸入法常打出「ａｂｃ１２３」）、
 * 去掉前後空白、不分大小寫。
 */
function normalizePasscode(s: string): string {
  return s.normalize("NFKC").trim().toLowerCase();
}

export function checkPasscode(req: Request): NextResponse | null {
  // 通行碼關掉時（lib/demoAccess.ts），任何人都可以用
  if (!PASSCODE_REQUIRED) return null;
  const expected = normalizePasscode(process.env.DEMO_PASSCODE ?? "");
  if (!expected) return errorResponse("passcode-not-set");

  let given = "";
  try {
    given = decodeURIComponent(req.headers.get("x-demo-passcode") ?? "");
  } catch {
    given = "";
  }
  const a = Buffer.from(normalizePasscode(given));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return errorResponse("passcode-wrong");
  }
  return null;
}

/** AI 服務回傳的錯誤內文（Google 的錯誤說明，不含錄音內容） */
export function aiErrorBody(e: unknown): string {
  if (typeof e !== "object" || e === null || !("body" in e)) return "";
  const body = (e as { body: unknown }).body;
  return typeof body === "string" ? body : "";
}

/** 把 AI 服務丟出來的錯誤，對應到給使用者看的錯誤代碼 */
export function classifyAiError(e: unknown): ApiErrorCode {
  if (e instanceof AppError) return e.code;
  const status =
    typeof e === "object" && e !== null && "status" in e
      ? Number((e as { status: unknown }).status)
      : NaN;
  const body = aiErrorBody(e);
  // 金鑰錯誤時 Google 回 400，內文寫 API_KEY_INVALID（2026-11-29 實測）
  if (body.includes("API_KEY_INVALID") || body.includes("API key not valid"))
    return "ai-auth";
  if (body.includes("RESOURCE_EXHAUSTED")) return "ai-quota";
  if (status === 401 || status === 403) return "ai-auth";
  if (status === 429) return "ai-quota";
  if (Number.isFinite(status)) return "ai-error";
  return "ai-network";
}
