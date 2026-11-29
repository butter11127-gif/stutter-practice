"use client";

// 網頁剛載入時，伺服器先畫出一份畫面，瀏覽器接手（hydrate）後才讀得到這台電腦記住的東西。
// 用這個判斷「瀏覽器接手了沒」，避免一載入就閃一下錯的畫面（例如明明記住了通行碼，卻閃出通行碼表單）。

import { useSyncExternalStore } from "react";

const noop = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
