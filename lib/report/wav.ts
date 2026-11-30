// 把麥克風的聲音（16-bit、單聲道）包成 WAV 檔，送去轉文字、存起來回放都用它。

export function pcmToWav(pcm: Int16Array, sampleRate: number): Blob {
  const dataBytes = pcm.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const ascii = (o: number, s: string) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  ascii(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  v.setUint32(16, 16, true); // fmt 區塊長度
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // 單聲道
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); // 每秒 bytes
  v.setUint16(32, 2, true); // 每個樣本 bytes
  v.setUint16(34, 16, true); // 16-bit
  ascii(36, "data");
  v.setUint32(40, dataBytes, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: "audio/wav" });
}
