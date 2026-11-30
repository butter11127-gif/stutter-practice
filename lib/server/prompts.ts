import "server-only";

// 讀 prompts/ 資料夾裡的角色設定（每次都重新讀，改了檔案下一通電話就生效）。

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { LevelId, ScenarioId } from "@/lib/scenarios";

const DIR = path.join(process.cwd(), "prompts");

async function read(name: string): Promise<string> {
  return readFile(path.join(DIR, name), "utf8");
}

/** 取出「## 標題」底下到下一個「## 」之前的內容 */
function section(md: string, title: string): string {
  const lines = md.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `## ${title}`);
  if (start < 0) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => l.startsWith("## "));
  return (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
}

/** 拿掉「# 標題」和「可以用的大括號：」那一行，只留內容 */
function body(md: string): string {
  return md
    .split(/\r?\n/)
    .filter((l) => !/^#\s/.test(l) && !l.startsWith("可以用的大括號"))
    .join("\n")
    .trim();
}

/** 讀 prompts/ 裡某個檔案的某個「## 標題」段落 */
export async function promptSection(file: string, title: string): Promise<string> {
  return section(await read(file), title);
}

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** 把 {名字} 換成實際內容 */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{([^{}]+)\}/g, (m, key: string) => values[key] ?? m);
}

/** 給「編情境的 AI」看的說明；「- 靈感：」那一行會隨機挑一個 */
export async function generatorBrief(id: ScenarioId): Promise<string> {
  const raw = section(await read(`${id}.md`), "隨機編設定");
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/^\s*-\s*靈感[:：](.+)$/);
      if (!m) return line;
      const options = m[1].split(/[、,，]/).map((s) => s.trim()).filter(Boolean);
      return options.length ? `- 這次的方向：${pick(options)}` : "";
    })
    .join("\n");
}

/** 組出給「扮演對方的 AI」的完整角色設定 */
export async function systemPrompt(
  id: ScenarioId,
  level: LevelId,
  values: Record<string, string>,
  today: string,
): Promise<string> {
  const [common, scenario, lv] = await Promise.all([
    read("common.md"),
    read(`${id}.md`),
    read(`level-${level}.md`),
  ]);
  return [
    fill(section(scenario, "角色設定"), values),
    fill(body(lv), values),
    body(common),
    `今天是 ${today}。`,
  ].join("\n\n");
}
