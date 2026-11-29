"use client";

// 畫面這邊：把錄音送到我們自己的伺服器（/api/transcribe）轉成文字。

import {
  apiErrorInfo,
  isApiErrorInfo,
  type ApiErrorInfo,
} from "@/lib/apiErrors";

export type TranscriptResult = {
  text: string;
  rawText: string;
  model: string;
};

/** 轉文字失敗時丟出的錯誤，裡面帶給使用者看的說明 */
export class TranscribeError extends Error {
  info: ApiErrorInfo;
  constructor(info: ApiErrorInfo) {
    super(info.title);
    this.info = info;
  }
}

export async function requestTranscription(
  audio: Blob,
  passcode: string,
): Promise<TranscriptResult> {
  const form = new FormData();
  form.append("audio", audio, "recording");

  let res: Response;
  try {
    res = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "x-demo-passcode": encodeURIComponent(passcode) },
      body: form,
    });
  } catch {
    throw new TranscribeError(apiErrorInfo("network"));
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err =
      typeof data === "object" && data !== null && "error" in data
        ? (data as { error: unknown }).error
        : null;
    throw new TranscribeError(
      isApiErrorInfo(err) ? err : apiErrorInfo("ai-error"),
    );
  }

  const r = data as Partial<TranscriptResult> | null;
  return {
    text: typeof r?.text === "string" ? r.text : "",
    rawText: typeof r?.rawText === "string" ? r.rawText : "",
    model: typeof r?.model === "string" ? r.model : "",
  };
}
