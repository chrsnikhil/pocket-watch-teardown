"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import { createCrown } from "@/modules/physics/crown";
import { createEscapement } from "@/modules/physics/escapement";
import { createStepper } from "@/modules/physics/stepper";
import { theme } from "@/modules/ui/theme";
import styles from "./CheckInForm.module.css";
import { CROWN, drawWinder, WINDER } from "./drawWinder";

const TEETH = 24;
const TURNS = 2.5;
const PIXELS_PER_RADIAN = 40;
const SELF_WIND = 13;

export interface Winder {
  windFully(): void;
  reset(): void;
}

/**
 * The crown and balance, on the same physics as the 3D watch. Dragging winds; the ratchet holds every click.
 * It asks `allowed` before it moves and calls `onFull` once, when the spring is full.
 */
export function WindCrown({
  ref,
  wound,
  allowed,
  onFull,
}: {
  ref: React.Ref<Winder>;
  wound: boolean;
  allowed: () => boolean;
  onFull: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ allowed, onFull });
  const controls = useRef<Winder>(null);
  const startWound = useRef(wound);
  useEffect(() => {
    callbacks.current = { allowed, onFull };
  });
  useImperativeHandle(
    ref,
    () => ({
      windFully: () => controls.current?.windFully(),
      reset: () => controls.current?.reset(),
    }),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const c = canvas?.getContext("2d");
    if (!canvas || !c) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const off = new AbortController();
    const { signal } = off;
    let crown = createCrown({ teeth: TEETH, turns: TURNS });
    const balance = createEscapement({ wind: 0 });
    let auto = false;
    let full = startWound.current;
    let held = -1;
    let lastX = 0;
    let clicks = 0;
    let frame = 0;
    let last = 0;
    if (full) {
      crown.drag(1e3);
      crown.release();
    }

    const simulate = createStepper(480, (dt) => {
      if (auto) {
        crown.drag(SELF_WIND * dt);
        if (crown.wind >= 1) {
          auto = false;
          crown.release();
        }
      }
      crown.step(dt);
      balance.wind = crown.wind;
      balance.step(dt);
    });
    const draw = () =>
      drawWinder(c, {
        crown: crown.angle,
        wind: crown.wind,
        theta: still ? 0 : balance.theta,
        dark: theme.now() === "lume",
      });
    const resize = () => {
      const k = Math.min(devicePixelRatio || 1, 2.5) * (canvas.clientWidth / WINDER.width);
      canvas.width = WINDER.width * k;
      canvas.height = WINDER.height * k;
      c.setTransform(k, 0, 0, k, 0, 0);
      draw();
    };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      simulate(last ? Math.min(0.1, (now - last) / 1000) : 1 / 60);
      last = now;
      if (crown.wind > 0.2 && !balance.running) balance.kick(9); // enough torque to carry the balance: it starts
      if (crown.clicks !== clicks) {
        clicks = crown.clicks;
        if (held >= 0) navigator.vibrate?.(6);
      }
      if (!full && crown.wind >= 1) {
        full = true;
        callbacks.current.onFull();
      }
      draw();
    };

    const overCrown = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const k = WINDER.width / r.width;
      return (
        Math.abs((e.clientX - r.left) * k - CROWN.x) < CROWN.width / 2 + 24 &&
        Math.abs((e.clientY - r.top) * k - CROWN.y) < CROWN.height / 2 + 14
      );
    };
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (full || auto || held >= 0 || !overCrown(e) || !callbacks.current.allowed()) return;
        held = e.pointerId;
        lastX = e.clientX;
        canvas.setPointerCapture(held);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (e) => {
        canvas.style.cursor = !full && overCrown(e) ? "ew-resize" : "";
        if (e.pointerId !== held) return;
        crown.drag((e.clientX - lastX) / PIXELS_PER_RADIAN);
        lastX = e.clientX;
      },
      { signal },
    );
    const letGo = (e: PointerEvent) => {
      if (e.pointerId === held) {
        held = -1;
        crown.release();
      }
    };
    canvas.addEventListener("pointerup", letGo, { signal });
    canvas.addEventListener("pointercancel", letGo, { signal });

    controls.current = {
      windFully() {
        if (full || auto) return;
        if (still) {
          crown.drag(1e3);
          crown.release();
        } else auto = true;
      },
      reset() {
        full = false;
        auto = false;
        clicks = 0;
        crown = createCrown({ teeth: TEETH, turns: TURNS });
      },
    };
    const start = () => {
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()), {
      signal,
    });
    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    start();
    return () => {
      off.abort();
      stop();
      sizes.disconnect();
      controls.current = null;
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={styles.winder}
      width={WINDER.width}
      height={WINDER.height}
      aria-hidden="true"
      data-testid="winder"
    />
  );
}
