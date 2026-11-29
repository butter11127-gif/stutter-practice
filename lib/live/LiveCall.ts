"use client";

// 一通「即時對話」電話：麥克風 → Google（即時）→ 播放對方的聲音。
// 「什麼時候算你說完了」由這裡決定：安靜超過 waitSec 秒，才告訴 Google「換你說」。
// Google 自己的判斷已經關掉，所以對方不會在你卡住時自己插嘴。

import { GoogleGenAI, type LiveServerMessage, type Session } from "@google/genai";
import { apiErrorInfo, isApiErrorInfo } from "@/lib/apiErrors";
import { classifyMicError, micError } from "@/lib/audio/micErrors";
import type { LevelId } from "@/lib/scenarios";
import { LIVE_SETTINGS } from "@/lib/live/settings";

export type CallStatus =
  | "idle"
  | "connecting" // 準備中：開麥克風、拿通行證、連線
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
  /** 通話秒數 */
  callSec: number;
  /** 結束的原因（掛斷、時間到等） */
  endNote: string;
  /** 這通電話對方用的聲音 */
  voice: string;
};

const CHUNK_SEC = 0.04;

type ToTraditional = (s: string) => string;

export class LiveCall {
  private state: LiveCallState;
  private listeners = new Set<() => void>();

  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private worklet: AudioWorkletNode | null = null;
  private session: Session | null = null;
  private toTw: ToTraditional = (s) => s;

  private setupDone = false;
  private greeted = false;
  private closedByUs = false;
  private callTimer: ReturnType<typeof setInterval> | null = null;
  private callStartAt = 0;

  // 判斷有沒有在說話
  private noiseDb = -60;
  private voiceRun = 0;
  private preroll: Int16Array[] = [];
  private silenceMs = 0;
  private turnStartAt = 0;
  private turnEndAt = 0;

  // 對方的聲音
  private playHead = 0;
  private sources = new Set<AudioBufferSourceNode>();
  private aiTurnDone = false;
  /** 這一輪對方是在回你的話（不是開場白），才記錄回話等了多久 */
  private replyingToUser = false;
  private aiLineId: number | null = null;
  private userLineId: number | null = null;
  private userRaw = "";
  private nextLineId = 1;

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
    };
  }

  // ---- 給畫面用 ----
  getState = (): LiveCallState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(patch: Partial<LiveCallState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }
  setWaitSec(sec: number) {
    this.set({ waitSec: sec });
  }

  // ---- 開始、結束 ----
  /** voice 是空字串時，由伺服器隨機挑一種聲音 */
  async start(level: LevelId, passcode: string, voice = "") {
    if (this.state.status !== "idle") return;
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

    // 3. 臨時通行證＋簡轉繁（同時進行）
    let token: string;
    let model: string;
    try {
      const [res, conv] = await Promise.all([
        fetch("/api/live-token", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-demo-passcode": encodeURIComponent(passcode),
          },
          body: JSON.stringify({ level, voice }),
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
      const got = body as { token: string; model: string; voice?: string };
      ({ token, model } = got);
      this.set({ voice: got.voice ?? "" });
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
    this.callStartAt = Date.now();
    this.callTimer = setInterval(() => {
      const callSec = Math.floor((Date.now() - this.callStartAt) / 1000);
      this.set({ callSec });
      if (callSec >= LIVE_SETTINGS.maxCallMin * 60)
        this.hangUp(`通話已經 ${LIVE_SETTINGS.maxCallMin} 分鐘，先自動結束。`);
    }, 1000);
    this.maybeGreet();
  }

  hangUp(note = "已經掛斷。") {
    if (this.isOver() || this.state.status === "idle") return;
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
    this.callTimer = null;
    try {
      this.session?.close();
    } catch {
      // 已經關了
    }
    this.session = null;
    this.stopPlayback();
    this.releaseMedia();
  }

  private releaseMedia() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.worklet) this.worklet.port.onmessage = null;
    this.worklet = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  // ---- 對方先開口 ----
  private maybeGreet() {
    if (!this.setupDone || !this.session || this.greeted) return;
    this.greeted = true;
    this.aiTurnDone = false;
    this.replyingToUser = false;
    this.turnEndAt = Date.now();
    this.set({ status: "thinking" });
    this.session.sendClientContent({
      turns: [{ role: "user", parts: [{ text: "（電話接通了，請你先開口打招呼）" }] }],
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
    if (status === "listening") {
      this.preroll.push(chunk);
      if (this.preroll.length > LIVE_SETTINGS.prerollChunks) this.preroll.shift();
      if (this.voiceRun >= LIVE_SETTINGS.startChunks) this.startUserTurn();
      this.set({ micLevel });
      return;
    }
    if (status === "user-speaking") {
      this.sendAudio(chunk);
      if (this.voiceRun >= LIVE_SETTINGS.startChunks) this.silenceMs = 0;
      else if (!isVoice) this.silenceMs += CHUNK_SEC * 1000;
      const silenceSec = this.silenceMs / 1000;
      const turnSec = (Date.now() - this.turnStartAt) / 1000;
      if (silenceSec >= this.state.waitSec || turnSec >= LIVE_SETTINGS.maxTurnSec) {
        this.endUserTurn();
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
    for (const c of this.preroll) this.sendAudio(c);
    this.preroll = [];
    this.silenceMs = 0;
    this.turnStartAt = Date.now();
    this.userRaw = "";
    const id = this.nextLineId++;
    this.userLineId = id;
    this.set({
      status: "user-speaking",
      silenceSec: 0,
      lines: [...this.state.lines, { id, who: "user", text: "" }],
    });
  }

  private endUserTurn() {
    if (!this.session) return;
    this.session.sendRealtimeInput({ activityEnd: {} });
    this.turnEndAt = Date.now();
    this.aiTurnDone = false;
    this.replyingToUser = true;
    this.aiLineId = null;
    this.set({ status: "thinking", silenceSec: 0 });
  }

  // ---- Google 傳來的訊息 ----
  private onServerMessage(m: LiveServerMessage) {
    if (m.setupComplete) {
      this.setupDone = true;
      this.maybeGreet();
    }
    if (m.goAway) console.warn("[live] goAway", m.goAway);
    const sc = m.serverContent;
    if (!sc) return;

    if (sc.inputTranscription?.text) {
      this.userRaw += sc.inputTranscription.text;
      this.updateLine(this.userLineId, this.toTw(this.userRaw.trim()));
    }
    for (const part of sc.modelTurn?.parts ?? []) {
      const data = part.inlineData?.data;
      if (data) this.playAiAudio(data);
    }
    if (sc.outputTranscription?.text) {
      const id = this.ensureAiLine();
      const line = this.state.lines.find((l) => l.id === id);
      this.updateLine(id, (line?.text ?? "") + sc.outputTranscription.text);
    }
    if (sc.interrupted) this.stopPlayback();
    if (sc.turnComplete) {
      this.aiTurnDone = true;
      this.checkAiDone();
    }
  }

  private onClose(e: CloseEvent) {
    if (this.closedByUs || this.isOver()) return;
    console.warn("[live] closed", e.code, e.reason);
    const reason = e.reason || "";
    if (e.code === 1000 && !reason) return this.hangUp("對方把電話掛了。");
    if (/quota|RESOURCE_EXHAUSTED|rate/i.test(reason)) return this.fail(apiErrorInfo("ai-quota"));
    this.fail({ ...apiErrorInfo("ai-error"), code: `${e.code} ${reason}`.slice(0, 200) });
  }

  private ensureAiLine(): number {
    if (this.aiLineId !== null) return this.aiLineId;
    const id = this.nextLineId++;
    this.aiLineId = id;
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
    const at = Math.max(ctx.currentTime + 0.05, this.playHead);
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
    if (!this.aiTurnDone || this.sources.size > 0) return;
    const s = this.state.status;
    if (s !== "thinking" && s !== "ai-speaking") return;
    // aiLineId 留到你下次說完才清掉：對方的字幕有時會比聲音晚到
    this.preroll = [];
    this.voiceRun = 0;
    this.set({ status: "listening" });
  }
}
