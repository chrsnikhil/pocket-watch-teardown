"use client";

import { useSyncExternalStore } from "react";
import styles from "./SiteFrame.module.css";
import { theme } from "./theme";

/** A small dial that is dark until it is charged. */
export function ThemeSwitch() {
  const on = useSyncExternalStore(
    theme.watch,
    () => theme.now() === "lume",
    () => false,
  );
  return (
    <button
      type="button"
      className={styles.lume}
      aria-pressed={on}
      aria-label="High contrast"
      title="High contrast"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        theme.set(on ? "studio" : "lume", { x: r.x + r.width / 2, y: r.y + r.height / 2 });
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9.2" />
        <path d="M12 12V6.2M12 12l4 2.6" />
        {[0, 90, 180, 270].map((a) => (
          <path key={a} d="M12 3.6v1.6" transform={`rotate(${a} 12 12)`} />
        ))}
      </svg>
    </button>
  );
}
