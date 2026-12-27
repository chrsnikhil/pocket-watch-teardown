"use client";

import { useSyncExternalStore } from "react";

const subscribe = (changed: () => void) => {
  const stage = document.querySelector("[data-testid=watch]");
  if (!stage) return () => {};
  const seen = new MutationObserver(changed);
  seen.observe(stage, { attributes: true, attributeFilter: ["data-state", "data-ticking"] });
  return () => seen.disconnect();
};
const read = () => {
  const stage = document.querySelector<HTMLElement>("[data-testid=watch]");
  return stage?.dataset.state === "live"
    ? stage.dataset.ticking === "true"
      ? "ticking"
      : "stopped"
    : "off";
};

/** Lets the reader wind the stopped watch. Hidden when there is no live watch to wind. */
export function WindAgain() {
  const state = useSyncExternalStore(subscribe, read, () => "off");
  if (state === "off") return null;
  return (
    <div>
      <button type="button" className="button" data-watch-wind>
        {state === "stopped" ? "It stopped. Wind it" : "Wind it"}
      </button>
    </div>
  );
}
