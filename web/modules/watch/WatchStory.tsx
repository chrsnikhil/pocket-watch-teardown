"use client";

import { useEffect, useRef, useState } from "react";
import { theme } from "@/modules/ui/theme";
import type { Watch } from "./engine";
import { pickQuality, readDevice } from "./quality";
import { CHAPTERS, type Chapter, type Stop, storyAt } from "./story";
import styles from "./WatchStory.module.css";

declare global {
  interface Window {
    __watch?: Watch;
  }
}

/**
 * The watch behind the home page. It reads the sections marked data-chapter, follows the scroll between them, and
 * answers buttons and list items marked data-watch-*. The page is complete without it: a still picture stands in.
 */
export function WatchStory({ still }: { still: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const [state, setState] = useState<"loading" | "live" | "still">("loading");
  const [ticking, setTicking] = useState(true);

  useEffect(() => {
    const quality = pickQuality(readDevice());
    const canvas = canvasRef.current;
    if (quality === "still" || !canvas) {
      queueMicrotask(() => setState("still"));
      return;
    }
    const off = new AbortController();
    let watch: Watch | undefined;

    import("./engine")
      .then(async ({ createWatch }) => {
        const made = await createWatch(canvas, { quality, onLost: () => setState("still") });
        if (off.signal.aborted) return made.dispose();
        watch = made;
        window.__watch = made;
        const light = (instantly = false) => made.glow(theme.now() === "lume" ? 1 : 0, instantly);
        light(true);
        off.signal.addEventListener("abort", theme.watch(light));
        connect(made, canvas, lineRef.current, off.signal, setTicking);
        setState("live");
      })
      .catch((e: unknown) => {
        console.warn("The 3D watch could not start, showing the picture instead.", e);
        setState("still");
      });

    return () => {
      off.abort();
      watch?.dispose();
      delete window.__watch;
    };
  }, []);

  return (
    <div
      className={styles.stage}
      data-state={state}
      data-ticking={ticking}
      data-testid="watch"
      aria-hidden="true"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative poster, sized by CSS */}
      <img src={still} alt="" className={styles.still} />
      <canvas ref={canvasRef} className={styles.canvas} />
      <svg className={styles.leader}>
        <line ref={lineRef} />
      </svg>
    </div>
  );
}

function connect(
  watch: Watch,
  canvas: HTMLCanvasElement,
  line: SVGLineElement | null,
  signal: AbortSignal,
  setTicking: (on: boolean) => void,
) {
  const sections = [...document.querySelectorAll<HTMLElement>("[data-chapter]")];
  let stops: Stop[] = [];
  let current = "";
  let pointed: HTMLElement | null = null;
  const on = <K extends keyof WindowEventMap>(name: K, fn: (e: WindowEventMap[K]) => void) =>
    addEventListener(name, fn, { passive: true, signal });

  const measure = () => {
    stops = sections.map((s) => {
      const { time, shift } = CHAPTERS[s.dataset.chapter as Chapter];
      const box = s.getBoundingClientRect();
      return { at: Math.max(0, box.top + scrollY + box.height / 2 - innerHeight / 2), time, shift };
    });
  };
  const follow = (instantly = false) => {
    const { time, shift, index } = storyAt(scrollY, stops);
    watch.goTo(time, shift, instantly);
    const chapter = sections[index]?.dataset.chapter ?? "";
    if (chapter === current) return;
    if (chapter === "wind") watch.setWind(0);
    else if (current === "wind") watch.windUp(); // left unwound, the watch runs down and stops
    current = chapter;
  };
  const layout = new ResizeObserver(() => {
    measure();
    follow();
  });
  layout.observe(document.body);
  signal.addEventListener("abort", () => layout.disconnect());
  measure();
  follow(true);

  let lastY = scrollY;
  let lastX = 0;
  on("scroll", () => {
    watch.push(0, Math.max(-0.03, Math.min(0.03, (scrollY - lastY) / 900)));
    lastY = scrollY;
    follow();
  });
  on("pointermove", (e) => {
    if (e.pointerType !== "touch" && lastX)
      watch.push(Math.max(-0.05, Math.min(0.05, (e.clientX - lastX) / innerWidth)) * 1.6);
    lastX = e.clientX;
  });
  document.addEventListener(
    "click",
    (e) => {
      if ((e.target as Element).closest("[data-watch-wind]")) watch.windUp();
    },
    { signal },
  );

  const point = (el: HTMLElement | null) => {
    pointed = el;
    watch.highlight(el?.dataset.watchPart ?? null);
  };
  for (const el of document.querySelectorAll<HTMLElement>("[data-watch-part]")) {
    el.addEventListener("pointerenter", () => point(el), { signal });
    el.addEventListener("pointerleave", () => point(null), { signal });
    el.addEventListener("focus", () => point(el), { signal });
    el.addEventListener("blur", () => point(null), { signal });
  }

  let ticking = true;
  let frame = 0;
  const tend = () => {
    frame = requestAnimationFrame(tend);
    if (watch.running !== ticking) {
      ticking = watch.running;
      setTicking(ticking);
    }
    if (!line) return;
    line.style.opacity = pointed ? "1" : "0";
    if (pointed) {
      const from = pointed.getBoundingClientRect();
      const to = watch.locate(pointed.dataset.watchPart!);
      for (const [k, v] of Object.entries({
        x1: from.right,
        y1: from.top + from.height / 2,
        x2: to.x,
        y2: to.y,
      }))
        line.setAttribute(k, String(v));
    }
  };
  const show = () => {
    if (document.hidden) {
      watch.stop();
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      watch.start();
      if (!frame) tend();
    }
  };
  document.addEventListener("visibilitychange", show, { signal });
  signal.addEventListener("abort", () => cancelAnimationFrame(frame));
  canvas.dataset.ready = "true";
  show();
}
