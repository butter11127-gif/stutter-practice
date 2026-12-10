// 練習紀錄存錄音的格式。跑法：npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { fromStoredAudio, toStoredAudio } from "./storage.ts";

const WAV_BYTES = [82, 73, 70, 70, 1, 2, 3, 4];

test("錄音存成一般的位元組，不直接存 Blob（iPhone Safari 存 Blob 會失敗）", async () => {
  const blob = new Blob([new Uint8Array(WAV_BYTES)], { type: "audio/wav" });
  const rec = await toStoredAudio("r1", 3, blob);
  assert.equal(rec.key, "r1:3");
  assert.equal(rec.reportId, "r1");
  assert.equal(rec.lineId, 3);
  assert.ok(rec.bytes instanceof ArrayBuffer);
  assert.equal("blob" in rec, false);
});

test("讀回來還是同一段聲音", async () => {
  const blob = new Blob([new Uint8Array(WAV_BYTES)], { type: "audio/wav" });
  const back = fromStoredAudio(await toStoredAudio("r1", 3, blob));
  assert.equal(back.lineId, 3);
  assert.equal(back.blob.type, "audio/wav");
  assert.deepEqual([...new Uint8Array(await back.blob.arrayBuffer())], WAV_BYTES);
});

test("以前直接存 Blob 的舊紀錄也讀得出來", () => {
  const blob = new Blob([new Uint8Array(WAV_BYTES)], { type: "audio/wav" });
  const back = fromStoredAudio({ key: "r0:1", reportId: "r0", lineId: 1, blob });
  assert.equal(back.lineId, 1);
  assert.equal(back.blob, blob);
});
