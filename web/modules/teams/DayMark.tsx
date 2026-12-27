import styles from "./DayMark.module.css";
import { type Mark, MARK_LABEL } from "./desk";

/** One day on a small dial. The shape differs for each state as well as the colour. */
export function DayDial({ mark, label }: { mark: Mark; label?: string }) {
  return (
    <svg
      className={styles.dial}
      data-mark={mark}
      viewBox="0 0 24 24"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {label && <title>{label}</title>}
      <circle cx="12" cy="12" r="9" />
      {(mark === "wound" || mark === "late") && <path d="M12 12V6.5M12 12l3.8 2.4" />}
      {mark === "missed" && <path d="M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4" />}
      {mark === "excused" && <path d="M8 12h8" />}
    </svg>
  );
}
export function DayMark({ mark }: { mark: Mark }) {
  return (
    <span className={styles.mark}>
      <DayDial mark={mark} />
      {MARK_LABEL[mark]}
    </span>
  );
}
