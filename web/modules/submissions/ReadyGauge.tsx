import styles from "./Project.module.css";

const FROM = 210;
const SWEEP = 300;
const R = 52; // degrees clockwise from the top; the gap is at the bottom
const at = (share: number, r = R) => {
  const a = ((FROM + share * SWEEP) * Math.PI) / 180;
  return [60 + r * Math.sin(a), 60 - r * Math.cos(a)] as const;
};
const arc = (to: number) => {
  const [x0, y0] = at(0);
  const [x1, y1] = at(to);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${to * SWEEP > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};

/** How ready the project is, on the kind of dial that shows how much spring a watch has left. */
export function ReadyGauge({ done, of }: { done: number; of: number }) {
  return (
    <div className={styles.gauge}>
      <svg viewBox="0 0 120 112" role="img" aria-label={`${done} of ${of} parts ready`}>
        <path d={arc(1)} className={styles.track} />
        <path
          d={arc(1)}
          className={styles.fill}
          pathLength={of}
          strokeDasharray={`${done} ${of}`}
          data-empty={!done}
        />
        {Array.from({ length: of + 1 }, (_, i) => {
          const [x0, y0] = at(i / of, 42);
          const [x1, y1] = at(i / of, 38);
          return (
            <path
              key={i}
              d={`M${x0.toFixed(2)} ${y0.toFixed(2)}L${x1.toFixed(2)} ${y1.toFixed(2)}`}
              className={styles.tick}
            />
          );
        })}
        <g
          style={{ transform: `rotate(${FROM - 360 + (done / of) * SWEEP}deg)` }}
          className={styles.needle}
        >
          <path d="M60 66V26" />
          <circle cx="60" cy="60" r="4" />
        </g>
      </svg>
      <p>
        <strong>
          {done} of {of}
        </strong>
        <br />
        parts ready
      </p>
    </div>
  );
}
