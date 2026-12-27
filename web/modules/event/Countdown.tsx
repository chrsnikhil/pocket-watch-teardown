"use client";

import { useSyncExternalStore } from "react";
import { timeLeft } from "./clock";

let now = 0;
const tick = (fn: () => void) => {
  now = Date.now();
  const timer = setInterval(() => {
    now = Date.now();
    fn();
  }, 1000);
  return () => clearInterval(timer);
};

/** Time left until `to`. `readAt` is the server's clock when the page was made, for the reader whose own clock is wrong. */
export function Countdown({ to, readAt }: { to: string; readAt: number }) {
  const shown = useSyncExternalStore(
    tick,
    () => now || (now = Date.now()),
    () => readAt,
  );
  const wrong = Math.abs(shown - readAt) > 6 * 3_600_000 ? shown - readAt : 0; // hours away from the server: this device's date is wrong
  return <span suppressHydrationWarning>{timeLeft(Date.parse(to) - shown + wrong)}</span>;
}
