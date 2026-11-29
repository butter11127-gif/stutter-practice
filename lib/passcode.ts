"use client";

// Demo 通行碼：存在這台電腦的瀏覽器裡，輸入一次就會記住。
// 如果瀏覽器不讓存（例如無痕模式），就只記在這次開著的頁面裡。

import { useSyncExternalStore } from "react";

const KEY = "demo-passcode";
const listeners = new Set<() => void>();
let memory = "";

export function getPasscode(): string {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

export function savePasscode(value: string): void {
  memory = value;
  try {
    if (value) localStorage.setItem(KEY, value);
    else localStorage.removeItem(KEY);
  } catch {
    // 存不了就只用 memory
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePasscode(): string {
  return useSyncExternalStore(subscribe, getPasscode, () => "");
}
