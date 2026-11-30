"use client";

import { useSyncExternalStore } from "react";
import { todayInSeattle } from "./events";

const noopSubscribe = () => () => {};

/**
 * Today's date as YYYY-MM-DD in Seattle. During server rendering it uses
 * `serverToday`, then the browser's clock — so "this week" stays current
 * even if a page was rendered a while ago.
 */
export function useToday(serverToday: string) {
  return useSyncExternalStore(noopSubscribe, () => todayInSeattle(), () => serverToday);
}
