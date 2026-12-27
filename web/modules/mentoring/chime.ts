import { strike } from "@/modules/physics/gong";

/**
 * A repeater's gongs. The high one strikes once for each question that waits, as a repeater strikes the hours, so a mentor can
 * count them from across the room. The low one means that a team they are helping wrote back.
 */
const HIGH = 172;
const LOW = 129; // a fourth below
const BETWEEN = 0.42;
const MOST = 6;
const KEY = "web-works-chime";
const CHANGED = "web-works-chime";

let audio: AudioContext | undefined;
const gongs = new Map<number, AudioBuffer>();
const changed = () => dispatchEvent(new Event(CHANGED));

/** Browsers let a page make a sound only after its reader has touched it. */
function wake() {
  audio ??= new AudioContext();
  audio.onstatechange = changed;
  audio.resume().catch((e: unknown) => console.warn("The chime cannot sound", e));
}
function ring(hertz: number, after: number) {
  if (!audio) return;
  let gong = gongs.get(hertz);
  if (!gong) {
    const samples = strike(hertz, 3, audio.sampleRate);
    gong = audio.createBuffer(1, samples.length, audio.sampleRate);
    gong.copyToChannel(samples, 0);
    gongs.set(hertz, gong);
  }
  const source = audio.createBufferSource();
  source.buffer = gong;
  source.connect(audio.destination);
  source.start(audio.currentTime + after);
}

export type ChimeState = "off" | "asleep" | "on";
let on: boolean | undefined;
const isOn = () => {
  if (on === undefined)
    try {
      on = localStorage.getItem(KEY) === "on";
    } catch {
      on = false;
    }
  return on;
};
export const chime = {
  /** "asleep" is switched on, but waiting for the first touch on this page. */
  now: (): ChimeState => (!isOn() ? "off" : audio?.state === "running" ? "on" : "asleep"),
  /** Switching it on strikes once, so the reader knows how it sounds and how loud it is. */
  set(next: boolean) {
    on = next;
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {
      /* private browsing: it lasts until the page closes */
    }
    if (next) {
      wake();
      ring(HIGH, 0.05);
    }
    changed();
  },
  tell({ waiting, replied }: { waiting: number; replied: boolean }) {
    if (chime.now() !== "on") return;
    for (let i = 0; i < Math.min(waiting, MOST); i++) ring(HIGH, i * BETWEEN);
    if (replied) ring(LOW, Math.min(waiting, MOST) * BETWEEN);
  },
  /** Calls back at each change, and wakes the sound at the first touch. Returns the way to stop. */
  watch(fn: () => void) {
    const touched = () => {
      if (chime.now() === "asleep") wake();
    };
    addEventListener(CHANGED, fn);
    addEventListener("pointerdown", touched);
    addEventListener("keydown", touched);
    return () => {
      removeEventListener(CHANGED, fn);
      removeEventListener("pointerdown", touched);
      removeEventListener("keydown", touched);
    };
  },
};
