"use client";

import { useEffect, useRef, useState } from "react";
import { theme } from "@/modules/ui/theme";
import { pickQuality, readDevice } from "@/modules/watch/quality";
import { type Stop, storyAt } from "@/modules/watch/story";
import { say, setStage } from "./live";
import type { Stage } from "./stage";
import styles from "./Tracks.module.css";

declare global {
  interface Window {
    __tracks?: Stage;
  }
}

/** The machines behind the tracks page. It follows the sections marked data-place. Without it each section shows a still. */
export function TracksStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "live" | "still">("loading");
  useEffect(() => {
    const quality = pickQuality(readDevice());
    const canvas = canvasRef.current;
    if (quality === "still" || !canvas) {
      queueMicrotask(() => setState("still"));
      return;
    }
    const off = new AbortController();
    let stage: Stage | undefined;
    import("./stage")
      .then(async ({ createStage }) => {
        const made = await createStage(canvas, {
          quality,
          say,
          onLost: () => {
            setState("still");
            setStage(null);
          },
        });
        if (off.signal.aborted) return made.dispose();
        stage = made;
        window.__tracks = made;
        connect(made, off.signal);
        setStage(made);
        setState("live");
      })
      .catch((e: unknown) => {
        console.warn("The machines could not start, showing pictures instead.", e);
        setState("still");
      });
    return () => {
      off.abort();
      setStage(null);
      stage?.dispose();
      delete window.__tracks;
    };
  }, []);
  return (
    <div className={styles.stage} data-state={state} data-testid="tracks">
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}

function connect(stage: Stage, signal: AbortSignal) {
  const sections = [...document.querySelectorAll<HTMLElement>("[data-place]")];
  let stops: Stop[] = [];
  const measure = () => {
    const most = document.documentElement.scrollHeight - innerHeight;
    const down =
      innerWidth <= 860
        ? () => innerHeight * 0.06
        : (s: HTMLElement) => (s.offsetHeight - innerHeight) / 2; // phones: words just under the machine. Else: words and machine side by side
    stops = sections.map((s) => ({
      at: Math.max(0, Math.min(most, s.offsetTop + down(s))),
      time: Number(s.dataset.place),
      shift: 0,
    }));
  };
  const follow = (instantly = false) => stage.goTo(storyAt(scrollY, stops, 0.3).time, instantly);
  const light = (instantly = false) => stage.darken(theme.now() === "lume" ? 1 : 0, instantly);
  measure();
  follow(true);
  light(true);
  addEventListener("scroll", () => follow(), { passive: true, signal });
  addEventListener(
    "pointermove",
    (e) => stage.point((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2),
    { passive: true, signal },
  );
  const sizes = new ResizeObserver(() => {
    measure();
    follow();
  });
  sizes.observe(document.body);
  const show = () => (document.hidden ? stage.stop() : stage.start());
  document.addEventListener("visibilitychange", show, { signal });
  const unwatch = theme.watch(light);
  signal.addEventListener("abort", () => {
    sizes.disconnect();
    unwatch();
  });
  show();
}
