"use client";

import { useState } from "react";
import { useStage, useWords } from "./live";
import type { Control } from "./tracks";
import styles from "./Tracks.module.css";

/** Works the machine beside the text. Hidden where there is only a still picture. */
export function TrackControl({ track, control }: { track: number; control: Control }) {
  const stage = useStage();
  const words = useWords(track);
  if (!stage) return null;
  return (
    <div className={styles.control}>
      {control.kind === "press" && (
        <button type="button" className="button" onClick={() => stage.act(track)}>
          {control.label}
        </button>
      )}
      {control.kind === "type" && (
        <form
          className={styles.type}
          onSubmit={(e) => {
            e.preventDefault();
            stage.act(track, String(new FormData(e.currentTarget).get("words")));
          }}
        >
          <label className="field">
            <span>{control.label}</span>
            <input
              name="words"
              maxLength={control.most}
              autoComplete="off"
              placeholder="Hello, world!"
            />
          </label>
          <button className="button">{control.button}</button>
        </form>
      )}
      {control.kind === "turn" && <Turn {...control} onTurn={(v) => stage.act(track, String(v))} />}
      <p role="status" className={styles.words}>
        {words}
      </p>
    </div>
  );
}

function Turn({
  label,
  from,
  to,
  start,
  step,
  onTurn,
}: Extract<Control, { kind: "turn" }> & { onTurn: (value: number) => void }) {
  const [value, setValue] = useState(start);
  const set = (v: number) => {
    setValue(v);
    onTurn(v);
  };
  return (
    <div className={styles.turn}>
      <label className="field">
        <span>
          {label}: {value.toFixed(1)}°
        </span>
        <input
          type="range"
          min={from}
          max={to}
          step={step}
          value={value}
          aria-label={label}
          aria-valuetext={`${value.toFixed(1)} degrees`}
          onChange={(e) => set(Number(e.target.value))}
        />
      </label>
      <button
        type="button"
        className="link"
        style={{ visibility: value === start ? "hidden" : undefined }}
        onClick={() => set(start)}
      >
        Back to {start}°
      </button>
    </div>
  );
}
