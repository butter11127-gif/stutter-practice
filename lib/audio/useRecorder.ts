"use client";

// 錄音功能：按一下開始、再按一下結束。
// ⚠️ 刻意不做「安靜就自動結束」：說到一半卡住、安靜好幾秒是正常的，不能打斷使用者。
// 唯一會自動結束的情況：錄滿 60 秒。

import { useCallback, useEffect, useRef, useState } from "react";
import { analyzeFrames, type AnalysisResult, type Frame } from "./analysis";
import { classifyMicError, micError, type MicError } from "./micErrors";

/** 每段錄音最長幾秒 */
export const MAX_RECORDING_SEC = 60;
/** 多久量一次音量（秒） */
const FRAME_SEC = 0.02;

export type RecorderStatus =
  | "idle"
  | "starting"
  | "recording"
  | "done"
  | "error";

export type Recording = {
  url: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  analysis: AnalysisResult;
  hitMaxLength: boolean;
};

/** 挑一個瀏覽器支援的錄音格式（電腦版 Chrome 是 webm，iPhone Safari 是 mp4） */
function pickMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}

/** 音量（dB）換成 0～1，給音量動畫用 */
function toLevel(db: number): number {
  return Math.min(1, Math.max(0, (db + 60) / 45));
}

export function useRecorder() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [level, setLevel] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [error, setError] = useState<MicError | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const urlRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  const stopMeter = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** 關掉麥克風（瀏覽器上的錄音圖示會消失） */
  const releaseMic = useCallback(() => {
    stopMeter();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
  }, [stopMeter]);

  const stop = useCallback(() => {
    stopMeter();
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") rec.stop();
  }, [stopMeter]);

  const start = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
    setRecording(null);

    const fail = (e: MicError) => {
      releaseMic();
      recorderRef.current = null;
      busyRef.current = false;
      setLevel(0);
      setError(e);
      setStatus("error");
    };

    if (!window.isSecureContext) return fail(micError("insecure"));
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      return fail(micError("unsupported"));
    }

    setStatus("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true, // 回音消除：避免喇叭的聲音被錄進去
          noiseSuppression: true,
          autoGainControl: false, // 不自動調音量，讓安靜／說話的判斷比較穩定
        },
      });
    } catch (e) {
      return fail(micError(classifyMicError(e)));
    }
    streamRef.current = stream;

    try {
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Float32Array(analyser.fftSize);

      const mimeType = pickMimeType();
      const rec = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );
      recorderRef.current = rec;

      const chunks: Blob[] = [];
      const frames: Frame[] = [];
      let hitMax = false;
      const startedAt = performance.now();

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      rec.onerror = () => fail(micError("unknown"));
      rec.onstop = () => {
        const type = rec.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        const durationSec = frames.length
          ? frames[frames.length - 1].t + FRAME_SEC
          : 0;
        releaseMic();
        recorderRef.current = null;
        busyRef.current = false;
        setLevel(0);
        setRecording({
          url,
          blob,
          mimeType: type,
          durationSec,
          analysis: analyzeFrames(frames, FRAME_SEC, durationSec),
          hitMaxLength: hitMax,
        });
        setStatus("done");
      };

      rec.start();
      setElapsedSec(0);
      setStatus("recording");

      // 每 20 毫秒量一次音量
      timerRef.current = window.setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const db = rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;
        const t = (performance.now() - startedAt) / 1000;
        frames.push({ t, db });
        setLevel(toLevel(db));
        setElapsedSec(t);
        if (t >= MAX_RECORDING_SEC) {
          hitMax = true;
          stop();
        }
      }, FRAME_SEC * 1000);
    } catch {
      fail(micError("unknown"));
    }
  }, [releaseMic, stop]);

  // 離開頁面時，確實關掉麥克風
  useEffect(() => {
    return () => {
      const rec = recorderRef.current;
      if (rec) {
        rec.onstop = null;
        if (rec.state !== "inactive") rec.stop();
      }
      releaseMic();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [releaseMic]);

  return { status, elapsedSec, level, recording, error, start, stop };
}
