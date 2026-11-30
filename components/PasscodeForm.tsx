"use client";

// 輸入 Demo 通行碼的表單。輸入一次就會記在這台電腦的瀏覽器裡。

import { useState } from "react";
import { savePasscode } from "@/lib/passcode";

export default function PasscodeForm({
  wrong,
  onSaved,
  hint = "要轉成文字，需要先輸入通行碼（就是 .env.local 裡的 DEMO_PASSCODE）。輸入一次就會記住。",
}: {
  wrong: boolean;
  onSaved: () => void;
  /** 還沒輸入過時，顯示在標題下面的說明 */
  hint?: string;
}) {
  const [value, setValue] = useState("");
  const [show, setShow] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = value.normalize("NFKC").trim();
        if (!v) return;
        savePasscode(v);
        onSaved();
      }}
      className="mt-2 rounded-[1.75rem] bg-accent-soft p-5"
    >
      <label htmlFor="demo-passcode" className="font-bold">
        {wrong ? "通行碼不對，請重新輸入" : "請輸入 Demo 通行碼"}
      </label>
      <p className="mt-1 text-sm text-muted">
        {wrong
          ? "要跟 .env.local 裡 DEMO_PASSCODE= 後面的字一樣（不分大小寫）。可以按「顯示」檢查有沒有打錯。"
          : hint}
      </p>
      <div className="mt-3 flex gap-2">
        <input
          id="demo-passcode"
          type={show ? "text" : "password"}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 rounded-full border-2 border-line bg-surface px-4 py-2"
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          className="rounded-full border-2 border-line bg-surface px-4 py-2 text-sm font-bold transition-colors hover:border-accent/50"
        >
          {show ? "隱藏" : "顯示"}
        </button>
        <button
          type="submit"
          className="rounded-lg bg-accent px-5 py-2 font-bold text-white transition-colors hover:bg-accent-strong"
        >
          確定
        </button>
      </div>
    </form>
  );
}
