// 開發測試用（只在開發模式有效，部署後不存在）：把手機上的一次練習報告和錄音傳到這台電腦，
// 存在專案的 debug-uploads/ 資料夾（不會進 git），讓 Claude 分析報告漏標的地方。

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { checkPasscode, errorResponse } from "@/lib/server/http";

const MAX_FILE = 4 * 1024 * 1024;
const MAX_FILES = 30;

export async function POST(req: Request) {
  if (process.env.NODE_ENV === "production") return new NextResponse(null, { status: 404 });
  const denied = checkPasscode(req);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return errorResponse("no-audio");
  }
  const report = form.get("report");
  if (typeof report !== "string" || report.length > 500_000) return errorResponse("no-audio");
  const id = String((JSON.parse(report) as { id?: unknown }).id ?? "").replace(/[^a-zA-Z0-9-]/g, "").slice(0, 60);
  if (!id) return errorResponse("no-audio");

  const dir = path.join(process.cwd(), "debug-uploads", id);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, "report.json"), report, "utf8");
  let saved = 0;
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("line-") || !(value instanceof File) || value.size > MAX_FILE || saved >= MAX_FILES) continue;
    const lineId = key.slice(5).replace(/\D/g, "");
    await writeFile(path.join(dir, `line-${lineId}.wav`), Buffer.from(await value.arrayBuffer()));
    saved++;
  }
  return NextResponse.json({ ok: true, files: saved });
}
