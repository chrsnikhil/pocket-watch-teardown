"use client";

import { useStage } from "./live";
import type { Track } from "./tracks";
import styles from "./Tracks.module.css";

/** The seven names. Pointing at one brings its colour to the top of the wheel. */
export function TrackIndex({ tracks }: { tracks: Pick<Track, "id" | "name" | "glow">[] }) {
  const stage = useStage();
  return (
    <ul className={styles.index}>
      {tracks.map((t, i) => (
        <li key={t.id} style={{ "--tone": t.glow } as React.CSSProperties}>
          <a
            href={`#${t.id}`}
            onPointerEnter={() => stage?.choose(i)}
            onPointerLeave={() => stage?.choose(null)}
            onFocus={() => stage?.choose(i)}
            onBlur={() => stage?.choose(null)}
          >
            {t.name}
          </a>
        </li>
      ))}
    </ul>
  );
}
