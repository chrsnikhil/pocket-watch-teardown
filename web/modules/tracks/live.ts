import { useSyncExternalStore } from "react";
import type { Stage } from "./stage";

/** Joins the moving picture behind the page to the controls in its text. There is one stage, or none on devices that show stills. */
let stage: Stage | null = null;
const words = new Map<number, string>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const setStage = (next: Stage | null) => {
  stage = next;
  if (!next) words.clear();
  changed();
};
export const say = (track: number, text: string) => {
  words.set(track, text);
  changed();
};
export const useStage = () =>
  useSyncExternalStore(
    subscribe,
    () => stage,
    () => null,
  );
export const useWords = (track: number) =>
  useSyncExternalStore(
    subscribe,
    () => words.get(track) ?? "",
    () => "",
  );
