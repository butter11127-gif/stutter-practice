// 麥克風聲音處理（在瀏覽器的音訊執行緒裡跑）：
// 把麥克風的聲音轉成 Google 要的格式（16kHz、16-bit），每 0.04 秒（640 個取樣）送一塊出去。

class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.targetRate = opts.targetRate || 16000;
    this.chunkSamples = opts.chunkSamples || 640;
    this.step = sampleRate / this.targetRate; // sampleRate 是瀏覽器提供的全域變數
    this.pos = 0; // 下一個要取的位置（相對於 this.prev 之後的輸入）
    this.prev = 0; // 上一塊最後一個取樣，用來內插
    this.out = new Int16Array(this.chunkSamples);
    this.outLen = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;
    // 線性內插重新取樣：位置 -1 代表 this.prev，0..n-1 代表這一塊的取樣
    let pos = this.pos;
    while (pos < input.length - 1) {
      const i0 = Math.floor(pos);
      const frac = pos - i0;
      const a = i0 < 0 ? this.prev : input[i0];
      const b = input[i0 + 1];
      const v = a + (b - a) * frac;
      const s = Math.max(-1, Math.min(1, v));
      this.out[this.outLen++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.outLen === this.chunkSamples) {
        const chunk = this.out;
        this.port.postMessage(chunk.buffer, [chunk.buffer]);
        this.out = new Int16Array(this.chunkSamples);
        this.outLen = 0;
      }
      pos += this.step;
    }
    this.prev = input[input.length - 1];
    this.pos = pos - input.length;
    return true;
  }
}

registerProcessor("pcm-capture", PcmCaptureProcessor);
