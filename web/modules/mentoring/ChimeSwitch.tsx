"use client";

import { useSyncExternalStore } from "react";
import { chime } from "./chime";
import styles from "./MentorDesk.module.css";

const NOTE = {
  off: "It strikes once for each question that waits, like a watch that strikes the hours.",
  on: "It strikes once for each question that waits. A low note means a team wrote back.",
  asleep: "Touch this page once. Browsers keep a page silent until you do.",
};

export function ChimeSwitch() {
  const state = useSyncExternalStore(chime.watch, chime.now, () => "off" as const);
  return (
    <div className={styles.chime}>
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={state !== "off"}
          onChange={(e) => chime.set(e.currentTarget.checked)}
        />
        <span>Chime when a team asks</span>
      </label>
      <p className="muted">{NOTE[state]}</p>
    </div>
  );
}
