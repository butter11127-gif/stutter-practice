// 「真實」難度的壓力次數和沉默提醒規則。跑法：npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  PRESSURE_TOOL,
  isGoodbye,
  nudgeText,
  pickPressureBudget,
  pressureReply,
  shouldNudge,
  toPressureType,
} from "./pressure.ts";

test("角色設定檔用的名字跟程式一致（{壓力次數}、工具名稱、沉默提示句）", () => {
  const md = readFileSync(new URL("../../prompts/level-realistic.md", import.meta.url), "utf8");
  assert.ok(md.includes("{壓力次數}"));
  assert.ok(md.includes(PRESSURE_TOOL));
  assert.ok(md.includes("（對方已經幾秒沒有出聲）"));
  for (const t of ["silence", "rush", "interrupt", "wrong_guess"]) assert.ok(md.includes(t), t);
});

test("每通的壓力次數落在設定的最少～最多之間", () => {
  assert.equal(pickPressureBudget(2, 3, () => 0), 2);
  assert.equal(pickPressureBudget(2, 3, () => 0.999), 3);
});

test("AI 回報的種類：認得的照收，不認得或沒帶就記成 unknown", () => {
  assert.equal(toPressureType("rush"), "rush");
  assert.equal(toPressureType("wrong_guess"), "wrong_guess");
  assert.equal(toPressureType("abc"), "unknown");
  assert.equal(toPressureType(undefined), "unknown");
});

test("工具回覆：告訴 AI 已經幾次、還需要再做幾次", () => {
  const reply = pressureReply(1, 3);
  assert.match(reply, /已經做了 1 次/);
  assert.match(reply, /還需要再做 2 次/);
});

test("工具回覆：明確要求下一次回話不能再施壓（避免連續兩輪）", () => {
  assert.match(pressureReply(1, 3), /下一次回話一定要是正常的回話/);
});

test("工具回覆：做滿或超過時，叫 AI 不要再安排，而且提醒最後要掛電話", () => {
  for (const reply of [pressureReply(3, 3), pressureReply(4, 3)]) {
    assert.match(reply, /已經做滿了/);
    assert.match(reply, /end_call/);
  }
});

test("對方道別（說了再見、掰掰、拜拜）才算要掛電話", () => {
  assert.equal(isGoodbye("好的，那就幫您訂好了，謝謝您，再見。"), true);
  assert.equal(isGoodbye("好，掰掰"), true);
  assert.equal(isGoodbye("拜拜～"), true);
  assert.equal(isGoodbye("好，請問聯絡電話是？"), false);
  assert.equal(isGoodbye(""), false);
});

test("「再見」出現在句子中間不算道別（避免通話中途被掛斷）", () => {
  assert.equal(isGoodbye("那就禮拜六再見囉，還有其他需要嗎？"), false);
  assert.equal(isGoodbye("您好，再見咖啡，請問有什麼需要？"), false);
  assert.equal(isGoodbye("好的，謝謝您，再見！"), true);
  assert.equal(isGoodbye("好，拜拜～ "), true);
});

test("沉默提示句要跟 prompts/level-realistic.md 寫的一致", () => {
  assert.equal(nudgeText(4), "（對方已經 4 秒沒有出聲）");
});

const base = { silentMs: 4000, nudgeSec: 4, nudgedThisWait: false, nudgesSoFar: 0, maxNudges: 2, ending: false };

test("開口前沉默滿 4 秒才提醒", () => {
  assert.equal(shouldNudge({ ...base, silentMs: 3999 }), false);
  assert.equal(shouldNudge(base), true);
});

test("同一次等待只提醒一次", () => {
  assert.equal(shouldNudge({ ...base, nudgedThisWait: true }), false);
});

test("一通電話提醒次數有上限", () => {
  assert.equal(shouldNudge({ ...base, nudgesSoFar: 2 }), false);
});

test("對方要掛電話時不提醒", () => {
  assert.equal(shouldNudge({ ...base, ending: true }), false);
});
