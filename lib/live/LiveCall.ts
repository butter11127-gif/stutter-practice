"use client";

// 一通「即時對話」：麥克風 → Google（即時）→ 播放對方的聲音。
// 「什麼時候算你說完了」由這裡決定：安靜超過 waitSec 秒，才告訴 Google「換你說」。
// Google 自己的判斷已經關掉，所以對方不會在你卡住時自己插嘴。

import { FunctionResponseScheduling, GoogleGenAI, type LiveServerMessage, type Session } from "@google/genai";
import { apiErrorInfo, isApiErrorInfo } from "@/lib/apiErrors";
import { classifyMicError, micError } from "@/lib/audio/micErrors";
import type { PracticeInfo } from "@/lib/practiceTypes";
import type { LevelId, ScenarioId } from "@/lib/scenarios";
import {
  PRESSURE_TOOL,
  isGoodbye,
  nudgeText,
  pressureReply,
  shouldNudge,
  toPressureType,
  type PressureEvent,
} from "@/lib/live/pressure";
import { LIVE_SETTINGS, REALISTIC } from "@/lib/live/settings";
import type { Word } from "@/lib/report/pieces";
import { pcmToWav } from "@/lib/report/wav";

export type CallStatus =
  | "idle"
  | "connecting" // 準備中：開麥克風、編情境、拿通行證、連線（電話情境這時在響撥號聲）
  | "thinking" // 等對方開口
  | "ai-speaking" // 對方說話中
  | "listening" // 換你說了（還沒開口）
  | "user-speaking" // 你正在說
  | "ended"
  | "error";

export type CallLine = {
  id: number;
  who: "ai" | "user";
  text: string;
  /** AI：從你說完到對方開口等了多久（毫秒） */
  latencyMs?: number;
};

export type CallError = { title: string; nextStep: string; code?: string };

/** 你每一段話的音量紀錄（之後練習報告算停頓、說話時間用） */
export type UserTurnStats = {
  startAt: number;
  endAt: number;
  /** 每 0.04 秒一個音量（dB），包含開口前一小段 */
  chunkDb: number[];
  /** 對話紀錄裡你那一行的編號 */
  lineId: number;
  /** 因為安靜夠久才結束（不是說太久或掛斷） */
  endedBySilence: boolean;
};

/** 報告用的逐字稿（每段話說完後在背景再轉一次）；失敗是 null */
export type TurnTranscript = { text: string; words: Word[]; listened: string | null } | null;

/** 練習報告要用的每段話資料 */
export type ReportTurnSource = UserTurnStats & {
  /** 你的聲音（16kHz、16-bit），只留在瀏覽器裡 */
  pcm: Int16Array;
  transcript: Promise<TurnTranscript>;
};

export type LiveCallState = {
  status: CallStatus;
  lines: CallLine[];
  error: CallError | null;
  /** 麥克風音量 0～1（畫動畫用） */
  micLevel: number;
  /** 你說話中，已經安靜了幾秒 */
  silenceSec: number;
  /** 安靜幾秒才算說完 */
  waitSec: number;
  /** 通話秒數（接通後才開始算） */
  callSec: number;
  /** 結束的原因（掛斷、對方掛斷、時間到等） */
  endNote: string;
  /** 這通電話對方用的聲音 */
  voice: string;
  /** 這次隨機編出來的情境（對方是誰、任務卡） */
  info: PracticeInfo | null;
  /** 你已經說了幾段話 */
  userTurns: number;
};

export type StartOptions = {
  scenario: ScenarioId;
  level: LevelId;
  passcode: string;
  /** 空字串或不給：由伺服器隨機挑聲音 */
  voice?: string;
  /** 電話情境：先響撥號聲，接通後對方才開口 */
  ring?: boolean;
};

const CHUNK_SEC = 0.04;

/** 拿掉 AI 字幕裡的記號，例如「<no speech>」「{pause}」和看不見的字元 */
function cleanAiText(s: string): string {
  return s
    .replace(/<[^>]*>/g, "")
    .replace(/\{[^}]*\}/g, "")
    .replace(/[​-‍﻿]/g, "")
    // 字幕還在傳的時候，結尾可能先出現半個記號（例如「<no」），先藏起來
    .replace(/[<{][^>}]*$/, "")
    .trim();
}

const CJK = "\\u3400-\\u9fff\\u3000-\\u303f\\uff00-\\uffef";
const FULL_WIDTH: Record<string, string> = { ",": "，", "?": "？", "!": "！" };
const HALF_PUNCT_RE = new RegExp(`([${CJK}])\\s*([,?!])\\s*(?=[${CJK}]|$)`, "g");
// 不用「往回看」的寫法，舊版 iPhone Safari 才不會出錯
const CJK_SPACE_RE = new RegExp(`([${CJK}])\\s+(?=[${CJK}])`, "g");
const SPACE_BEFORE_PUNCT_RE = /\s+(?=[　-〿＀-￯])/g;
const CJK_THEN_ALNUM_RE = new RegExp(`([${CJK}])\\s+(?=[0-9A-Za-z])`, "g");
const ALNUM_THEN_CJK_RE = new RegExp(`([0-9A-Za-z])\\s+(?=[${CJK}])`, "g");

/** 整理你的逐字稿：拿掉中文字之間、中文和數字之間多出來的空格（例如「我 想 訂 位」「晚上 7 點」），半形標點改全形 */
function tidyZh(s: string): string {
  return s
    .replace(HALF_PUNCT_RE, (_, ch: string, p: string) => ch + FULL_WIDTH[p])
    .replace(CJK_SPACE_RE, "$1")
    .replace(CJK_THEN_ALNUM_RE, "$1")
    .replace(ALNUM_THEN_CJK_RE, "$1")
    .replace(SPACE_BEFORE_PUNCT_RE, "")
    .trim();
}

function joinPcm(parts: Int16Array[]): Int16Array {
  const out = new Int16Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** 背景把一段話送去再轉一次文字（含每個字的時間）；失敗回傳 null，不影響通話 */
async function transcribeTurn(pcm: Int16Array, passcode: string): Promise<TurnTranscript> {
  if (pcm.length === 0) return null;
  try {
    const form = new FormData();
    form.append("audio", pcmToWav(pcm, 16000), "turn.wav");
    form.append("words", "1");
    form.append("listen", "1");
    const res = await fetch("/api/transcribe", {
      method: "POST",
      headers: { "x-demo-passcode": encodeURIComponent(passcode) },
      body: form,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { text?: string; words?: Word[]; listened?: string | null };
    return typeof body.text === "string"
      ? { text: body.text, words: body.words ?? [], listened: body.listened ?? null }
      : null;
  } catch (e) {
    console.warn("[live] turn transcribe failed", e);
    return null;
  }
}

export class LiveCall {
  private state: LiveCallState;
  private listeners = new Set<() => void>();

  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private session: Session | null = null;
  private toTw: (s: string) => string = (s) => s;
  private ring = false;

  private setupDone = false;
  private greeted = false;
  private greetTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByUs = false;
  private callTimer: ReturnType<typeof setInterval> | null = null;
  private callStartAt = 0;

  // 撥號聲
  private ringNodes: { osc: OscillatorNode[]; gain: GainNode } | null = null;
  private ringStartAt = 0;

  // 判斷有沒有在說話
  private noiseDb = -60;
  private voiceRun = 0;
  private preroll: { chunk: Int16Array; db: number }[] = [];
  private silenceMs = 0;
  private turnStartAt = 0;
  private turnEndAt = 0;
  private turnStats: UserTurnStats[] = [];

  // 對方的聲音
  private playHead = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private aiTurnDone = false;
  /** 這一輪對方是在回你的話（不是開場白），才記錄回話等了多久 */
  private replyingToUser = false;
  private aiLineId: number | null = null;
  private aiRaw = "";
  private userLineId: number | null = null;
  private userRaw = "";
  private nextLineId = 1;

  // 對方要掛電話了
  private endRequested = false;
  private endTimer: ReturnType<typeof setTimeout> | null = null;

  // 「真實」難度：壓力事件、你還沒開口時提醒對方
  private realistic = false;
  private pressureBudget = 0;
  private pressureEvents: PressureEvent[] = [];
  private listenSince = 0;
  private nudgedThisWait = false;
  private nudges = 0;

  // 練習報告：每段話的聲音和背景轉文字
  private passcode = "";
  private turnPcm: Int16Array[][] = [];
  private turnTranscripts: Promise<TurnTranscript>[] = [];

  constructor(waitSec: number) {
    this.state = {
      status: "idle",
      lines: [],
      error: null,
      micLevel: 0,
      silenceSec: 0,
      waitSec,
      callSec: 0,
      endNote: "",
      voice: "",
      info: null,
      userTurns: 0,
    };
  }

  // ---- 給畫面用 ----
  getState = (): LiveCallState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** 你每段話的音量紀錄（練習報告用） */
  getTurnStats = (): UserTurnStats[] => this.turnStats;
  /** 練習報告用：每段話的音量、聲音、背景轉文字的結果 */
  getReportSource = (): ReportTurnSource[] =>
    this.turnStats.map((t, i) => ({
      ...t,
      pcm: joinPcm(this.turnPcm[i] ?? []),
      transcript: this.turnTranscripts[i] ?? Promise.resolve(null),
    }));
  /** 「真實」難度的壓力事件，text 是當時對方說的那一行（練習報告用） */
  getPressureEvents = (): (PressureEvent & { text: string })[] =>
    this.pressureEvents.map((e) => ({
      ...e,
      text: this.state.lines.find((l) => l.id === e.lineId)?.text ?? "",
    }));
  private set(patch: Partial<LiveCallState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }
  setWaitSec(sec: number) {
    this.set({ waitSec: sec });
  }

  // ---- 開始、結束 ----
  async start(opts: StartOptions) {
    if (this.state.status !== "idle") return;
    this.ring = !!opts.ring;
    this.realistic = opts.level === "realistic";
    this.passcode = opts.passcode;
    this.set({ status: "connecting", error: null, lines: [], endNote: "" });

    // 1. 麥克風
    if (!window.isSecureContext) return this.fail(micError("insecure"));
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined")
      return this.fail(micError("unsupported"));
    // 播放用的音訊要在按下按鈕的當下建立，瀏覽器才會允許出聲
    try {
      this.ctx = new AudioContext();
      void this.ctx.resume();
    } catch (e) {
      console.error("[live] AudioContext failed", e);
      return this.fail(micError("unsupported"));
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
    } catch (e) {
      return this.fail(micError(classifyMicError(e)));
    }
    if (this.isOver()) return this.releaseMedia();
    this.startKeepAlive();
    if (this.ring) this.startRingback();

    // 2. 聲音處理（麥克風 → 16kHz）
    try {
      if (!this.ctx) throw new Error("no AudioContext");
      await this.ctx.resume();
      await this.ctx.audioWorklet.addModule("/live/pcm-capture-worklet.js");
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.worklet = new AudioWorkletNode(this.ctx, "pcm-capture", {
        processorOptions: { targetRate: 16000, chunkSamples: 640 },
      });
      // 接到一個靜音的出口，確保瀏覽器會持續處理（不會把麥克風聲音放出來）
      const mute = this.ctx.createGain();
      mute.gain.value = 0;
      src.connect(this.worklet).connect(mute).connect(this.ctx.destination);
      this.worklet.port.onmessage = (e: MessageEvent<ArrayBuffer>) =>
        this.onMicChunk(new Int16Array(e.data));
    } catch (e) {
      console.error("[live] audio setup failed", e);
      return this.fail(micError("unsupported"));
    }

    // 3. 編情境＋臨時通行證，同時載入簡轉繁
    let token: string;
    let model: string;
    try {
      const [res, conv] = await Promise.all([
        fetch("/api/live-token", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-demo-passcode": encodeURIComponent(opts.passcode),
          },
          body: JSON.stringify({ scenario: opts.scenario, level: opts.level, voice: opts.voice ?? "" }),
        }),
        import("opencc-js/cn2t").then((m) => m.Converter({ from: "cn", to: "tw" })),
      ]);
      this.toTw = conv;
      const body: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const err =
          typeof body === "object" && body !== null && "error" in body
            ? (body as { error: unknown }).error
            : null;
        return this.fail(isApiErrorInfo(err) ? err : apiErrorInfo("ai-error"));
      }
      const got = body as {
        token: string;
        model: string;
        voice?: string;
        info?: PracticeInfo;
        pressureBudget?: number;
      };
      ({ token, model } = got);
      this.pressureBudget = got.pressureBudget ?? 0;
      this.set({ voice: got.voice ?? "", info: got.info ?? null });
    } catch (e) {
      console.error("[live] token failed", e);
      return this.fail(apiErrorInfo("network"));
    }
    if (this.isOver()) return this.releaseMedia();

    // 4. 連線
    try {
      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1beta" } });
      this.session = await ai.live.connect({
        model,
        callbacks: {
          onmessage: (m) => this.onServerMessage(m),
          onerror: (e) => {
            console.error("[live] socket error", e);
            this.fail(apiErrorInfo("ai-network"));
          },
          onclose: (e) => this.onClose(e),
        },
      });
    } catch (e) {
      console.error("[live] connect failed", e);
      return this.fail(apiErrorInfo("ai-network"));
    }
    if (this.isOver()) {
      this.session.close();
      return;
    }
    this.maybeGreet();
  }

  hangUp(note = "已經掛斷。") {
    if (this.isOver() || this.state.status === "idle") return;
    // 你說到一半就掛斷：這段話也要留給報告
    if (this.state.status === "user-speaking") this.finishTurn(false);
    this.closedByUs = true;
    this.set({ status: "ended", endNote: note, micLevel: 0, silenceSec: 0 });
    this.cleanup();
  }

  private fail(error: CallError) {
    if (this.isOver()) return;
    this.closedByUs = true;
    this.set({ status: "error", error, micLevel: 0, silenceSec: 0 });
    this.cleanup();
  }

  private isOver() {
    return this.state.status === "ended" || this.state.status === "error";
  }

  private cleanup() {
    if (this.callTimer) clearInterval(this.callTimer);
    if (this.greetTimer) clearTimeout(this.greetTimer);
    if (this.endTimer) clearTimeout(this.endTimer);
    this.callTimer = this.greetTimer = this.endTimer = null;
    try {
      this.session?.close();
    } catch {
      // 已經關了
    }
    this.session = null;
    this.stopRingback();
    this.stopPlayback();
    this.releaseMedia();
  }

  private releaseMedia() {
    this.stopRingback();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.worklet) this.worklet.port.onmessage = null;
    this.worklet = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  // ---- 讓手機的聲音輸出不要「睡著」：整通電話播聽不到的極小雜音（掛斷時跟著 AudioContext 一起關掉） ----
  private startKeepAlive() {
    const ctx = this.ctx;
    if (!ctx) return;
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * LIVE_SETTINGS.keepAliveLevel;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(ctx.destination);
    src.start();
  }

  // ---- 撥號聲：嘟——（1 秒）停 2 秒，一直重複到接通 ----
  private startRingback() {
    const ctx = this.ctx;
    if (!ctx || this.ringNodes) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    const osc = [440, 480].map((f) => {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      o.connect(gain);
      o.start();
      return o;
    });
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < 20; i++) {
      const on = t0 + i * 3;
      gain.gain.setTargetAtTime(0.05, on, 0.01);
      gain.gain.setTargetAtTime(0, on + 1, 0.01);
    }
    this.ringNodes = { osc, gain };
    this.ringStartAt = Date.now();
  }

  private stopRingback() {
    if (!this.ringNodes) return;
    for (const o of this.ringNodes.osc) {
      try {
        o.stop();
      } catch {
        // 已經停了
      }
    }
    this.ringNodes.gain.disconnect();
    this.ringNodes = null;
  }

  // ---- 接通，對方先開口 ----
  private maybeGreet() {
    if (!this.setupDone || !this.session || this.greeted || this.isOver()) return;
    if (this.ring) {
      const wait = LIVE_SETTINGS.minRingSec * 1000 - (Date.now() - this.ringStartAt);
      if (wait > 0) {
        if (!this.greetTimer)
          this.greetTimer = setTimeout(() => {
            this.greetTimer = null;
            this.maybeGreet();
          }, wait);
        return;
      }
    }
    this.greeted = true;
    this.stopRingback();
    this.aiTurnDone = false;
    this.replyingToUser = false;
    this.turnEndAt = Date.now();
    this.callStartAt = Date.now();
    this.callTimer = setInterval(() => {
      const callSec = Math.floor((Date.now() - this.callStartAt) / 1000);
      this.set({ callSec });
      if (callSec >= LIVE_SETTINGS.maxCallMin * 60)
        this.hangUp(`已經練習 ${LIVE_SETTINGS.maxCallMin} 分鐘，先到這裡。`);
    }, 1000);
    this.set({ status: "thinking" });
    this.session.sendClientContent({
      turns: [
        {
          role: "user",
          parts: [
            {
              text: this.ring
                ? "（電話接通了，請你先開口）"
                : "（求職者已經走進來坐下了，請你先開口）",
            },
          ],
        },
      ],
      turnComplete: true,
    });
  }

  // ---- 麥克風每 0.04 秒一塊 ----
  private onMicChunk(chunk: Int16Array) {
    let sum = 0;
    for (let i = 0; i < chunk.length; i++) {
      const v = chunk[i] / 32768;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / chunk.length);
    const db = 20 * Math.log10(rms + 1e-9);
    const threshold = Math.max(this.noiseDb + LIVE_SETTINGS.marginDb, LIVE_SETTINGS.minThresholdDb);
    const isVoice = db > threshold;
    // 背景音量：只用「沒在說話」的聲音來估，往下調得快、往上調得慢
    if (!isVoice) {
      const k = db < this.noiseDb ? 0.3 : 0.02;
      this.noiseDb += (db - this.noiseDb) * k;
    }
    this.voiceRun = isVoice ? this.voiceRun + 1 : 0;
    const micLevel = Math.max(0, Math.min(1, (db - threshold + 12) / 30));

    const status = this.state.status;
    if (status === "listening" && !this.endRequested) {
      this.preroll.push({ chunk, db });
      if (this.preroll.length > LIVE_SETTINGS.prerollChunks) this.preroll.shift();
      if (this.voiceRun >= LIVE_SETTINGS.startChunks) this.startUserTurn();
      else if (
        this.realistic &&
        shouldNudge({
          silentMs: Date.now() - this.listenSince,
          nudgeSec: REALISTIC.silenceNudgeSec,
          nudgedThisWait: this.nudgedThisWait,
          nudgesSoFar: this.nudges,
          maxNudges: REALISTIC.maxNudgesPerCall,
          ending: this.endRequested,
        })
      )
        return this.sendNudge();
      this.set({ micLevel });
      return;
    }
    if (status === "user-speaking") {
      this.sendAudio(chunk);
      this.turnStats.at(-1)?.chunkDb.push(db);
      if (this.voiceRun >= LIVE_SETTINGS.startChunks) this.silenceMs = 0;
      else if (!isVoice) this.silenceMs += CHUNK_SEC * 1000;
      const silenceSec = this.silenceMs / 1000;
      const turnSec = (Date.now() - this.turnStartAt) / 1000;
      this.turnPcm.at(-1)?.push(chunk);
      if (silenceSec >= this.state.waitSec || turnSec >= LIVE_SETTINGS.maxTurnSec) {
        this.endUserTurn(silenceSec >= this.state.waitSec);
        this.set({ micLevel });
        return;
      }
      this.set({ micLevel, silenceSec });
      return;
    }
    // 對方說話中或在想：先不收你的聲音
    this.set({ micLevel });
  }

  private sendAudio(chunk: Int16Array) {
    if (!this.session) return;
    const bytes = new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    this.session.sendRealtimeInput({
      audio: { data: btoa(bin), mimeType: "audio/pcm;rate=16000" },
    });
  }

  private startUserTurn() {
    if (!this.session) return;
    this.session.sendRealtimeInput({ activityStart: {} });
    for (const p of this.preroll) this.sendAudio(p.chunk);
    this.turnStartAt = Date.now();
    const id = this.nextLineId++;
    this.turnStats.push({
      startAt: this.turnStartAt,
      endAt: 0,
      chunkDb: this.preroll.map((p) => p.db),
      lineId: id,
      endedBySilence: false,
    });
    this.turnPcm.push(this.preroll.map((p) => p.chunk));
    this.preroll = [];
    this.silenceMs = 0;
    this.nudgedThisWait = false;
    this.userRaw = "";
    this.userLineId = id;
    this.set({
      status: "user-speaking",
      silenceSec: 0,
      userTurns: this.state.userTurns + 1,
      lines: [...this.state.lines, { id, who: "user", text: "" }],
    });
  }

  private endUserTurn(bySilence: boolean) {
    if (!this.session) return;
    this.session.sendRealtimeInput({ activityEnd: {} });
    this.finishTurn(bySilence);
    this.aiTurnDone = false;
    this.replyingToUser = true;
    this.aiLineId = null;
    this.set({ status: "thinking", silenceSec: 0 });
  }

  /** 一段話結束：記下結束時間，背景把這段聲音再轉一次文字（報告用） */
  private finishTurn(bySilence: boolean) {
    this.turnEndAt = Date.now();
    const i = this.turnStats.length - 1;
    const stats = this.turnStats[i];
    if (!stats || i < this.turnTranscripts.length) return;
    stats.endAt = this.turnEndAt;
    stats.endedBySilence = bySilence;
    this.turnTranscripts[i] = transcribeTurn(joinPcm(this.turnPcm[i] ?? []), this.passcode);
  }

  // ---- Google 傳來的訊息 ----
  private onServerMessage(m: LiveServerMessage) {
    if (m.setupComplete) {
      this.setupDone = true;
      this.maybeGreet();
    }
    if (m.goAway) console.warn("[live] goAway", m.goAway);

    const calls = m.toolCall?.functionCalls ?? [];
    if (m.toolCallCancellation) console.info("[live] toolCallCancellation", m.toolCallCancellation.ids);
    if (calls.length) {
      console.info(
        "[live] toolCall",
        calls.map((f) => `${f.name} ${JSON.stringify(f.args ?? {})}`).join("; "),
        `| 對方這一行：${cleanAiText(this.aiRaw)}`,
      );
      // 回覆收到，避免對方一直等
      this.session?.sendToolResponse({
        functionResponses: calls.map((f) =>
          f.name === PRESSURE_TOOL
            ? {
                id: f.id,
                name: f.name,
                response: this.onPressureReported(f.args?.type),
                // 官方文件把 SILENT 寫在 response 裡、套件則有這個欄位，兩個都放，確保對方不會因為這個回覆又開口
                scheduling: FunctionResponseScheduling.SILENT,
              }
            : { id: f.id, name: f.name, response: { result: "ok" } },
        ),
      });
      if (calls.some((f) => f.name === "end_call")) this.onPeerWantsToEnd();
    }

    const sc = m.serverContent;
    if (!sc) return;

    if (sc.inputTranscription?.text) {
      this.userRaw += sc.inputTranscription.text;
      this.updateLine(this.userLineId, tidyZh(this.toTw(this.userRaw)));
    }
    for (const part of sc.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data;
      if (data) this.playAiAudio(data);
    }
    if (sc.outputTranscription?.text) {
      const id = this.ensureAiLine();
      this.aiRaw += sc.outputTranscription.text;
      this.updateLine(id, cleanAiText(this.aiRaw));
    }
    if (sc.interrupted) this.stopPlayback();
    if (sc.turnComplete) {
      this.aiTurnDone = true;
      this.checkAiDone();
    }
  }

  /** 對方做了一次壓力事件：記下來，回覆它已經幾次、還可以幾次（安靜地加進對話，不讓它再開口） */
  private onPressureReported(type: unknown) {
    this.pressureEvents.push({ type: toPressureType(type), at: Date.now(), lineId: this.aiLineId });
    console.info("[live] pressure", type, `${this.pressureEvents.length}/${this.pressureBudget}`);
    return {
      result: pressureReply(this.pressureEvents.length, this.pressureBudget),
      scheduling: "SILENT",
    };
  }

  /** 換你說了、但你一直沒開口：偷偷告訴對方，讓它決定要不要問「喂？還在嗎？」 */
  private sendNudge() {
    if (!this.session) return;
    this.nudgedThisWait = true;
    this.nudges++;
    this.aiTurnDone = false;
    this.replyingToUser = false;
    this.aiLineId = null;
    this.turnEndAt = Date.now();
    this.set({ status: "thinking", micLevel: 0 });
    console.info("[live] nudge", this.nudges);
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: nudgeText(REALISTIC.silenceNudgeSec) }] }],
      turnComplete: true,
    });
  }

  /** 對方說要掛電話了：等道別的話播完再掛 */
  private onPeerWantsToEnd() {
    if (this.endRequested) return;
    this.endRequested = true;
    // 保險：如果一直沒有聲音或結束訊號，12 秒後也會掛
    this.endTimer = setTimeout(() => this.finishByPeer(true), 12000);
    this.finishByPeer();
  }

  private finishByPeer(force = false) {
    if (this.isOver()) return;
    // 道別的話還在播，或還沒傳完，就先不掛
    if (!force && (this.sources.size > 0 || !this.aiTurnDone)) return;
    setTimeout(() => this.hangUp("對方掛斷了。"), 700);
  }

  private onClose(e: CloseEvent) {
    if (this.closedByUs || this.isOver()) return;
    console.warn("[live] closed", e.code, e.reason);
    const reason = e.reason || "";
    if (e.code === 1000 && !reason) return this.hangUp("對方掛斷了。");
    if (/quota|RESOURCE_EXHAUSTED|rate/i.test(reason)) return this.fail(apiErrorInfo("ai-quota"));
    this.fail({ ...apiErrorInfo("ai-error"), code: `${e.code} ${reason}`.slice(0, 200) });
  }

  private ensureAiLine(): number {
    if (this.aiLineId !== null) return this.aiLineId;
    const id = this.nextLineId++;
    this.aiLineId = id;
    this.aiRaw = "";
    // 對方有時先回報壓力事件、才開始說那句話：補上是哪一行
    for (const e of this.pressureEvents) if (e.lineId === null) e.lineId = id;
    this.set({ lines: [...this.state.lines, { id, who: "ai", text: "" }] });
    return id;
  }

  private updateLine(id: number | null, text: string) {
    if (id === null) return;
    this.set({ lines: this.state.lines.map((l) => (l.id === id ? { ...l, text } : l)) });
  }

  // ---- 播放對方的聲音（24kHz、16-bit） ----
  private playAiAudio(base64: string) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.state.status === "thinking") {
      const id = this.ensureAiLine();
      const latencyMs = Date.now() - this.turnEndAt;
      this.set({
        status: "ai-speaking",
        lines: this.replyingToUser
          ? this.state.lines.map((l) => (l.id === id ? { ...l, latencyMs } : l))
          : this.state.lines,
      });
    }
    const bin = atob(base64);
    const n = Math.floor(bin.length / 2);
    if (n === 0) return;
    const buf = ctx.createBuffer(1, n, 24000);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) {
      let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
      if (v >= 0x8000) v -= 0x10000;
      ch[i] = v / 32768;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    // 前面的聲音還沒播完：接在後面播。已經播完（剛開口，或網路慢接不上）：先存一小段再播，開頭才不會斷掉
    const at =
      this.playHead > ctx.currentTime + 0.02 ? this.playHead : ctx.currentTime + LIVE_SETTINGS.playStartBufferSec;
    src.start(at);
    this.playHead = at + buf.duration;
    this.sources.add(src);
    src.onended = () => {
      this.sources.delete(src);
      this.checkAiDone();
    };
  }

  private stopPlayback() {
    for (const s of this.sources) {
      s.onended = null;
      try {
        s.stop();
      } catch {
        // 還沒開始或已經停了
      }
    }
    this.sources.clear();
    this.playHead = 0;
  }

  private checkAiDone() {
    if (this.sources.size > 0) return;
    if (this.endRequested) return this.finishByPeer();
    if (!this.aiTurnDone) return;
    const s = this.state.status;
    if (s !== "thinking" && s !== "ai-speaking") return;
    // 保險：對方已經道別、但忘了呼叫 end_call（2026-11-30 測試時遇過一次），一樣掛電話
    if (this.aiLineId !== null && isGoodbye(cleanAiText(this.aiRaw))) {
      console.info("[live] goodbye without end_call");
      return this.onPeerWantsToEnd();
    }
    if (this.state.userTurns >= LIVE_SETTINGS.maxTurns)
      return this.hangUp(`已經來回 ${LIVE_SETTINGS.maxTurns} 輪，先練習到這裡。`);
    // aiLineId 留到你下次說完才清掉：對方的字幕有時會比聲音晚到
    this.preroll = [];
    this.voiceRun = 0;
    this.listenSince = Date.now();
    this.set({ status: "listening" });
  }
}
