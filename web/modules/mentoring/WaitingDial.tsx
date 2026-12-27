"use client";

import { animate, spring } from "animejs";
import { useEffect, useRef } from "react";
import { teamId } from "@/modules/teams/code";
import { arcPath, CENTRE, JEWEL, placeJewels, pointAt, shareOf } from "./dial";
import { type MentoredTeam, minutesSince, type Question, TOO_LONG, waited } from "./help";
import styles from "./MentorDesk.module.css";

/** Each mark with its place: the middle ones outside the scale, the outer two in line with it, clear of any jewel. */
const MARKS = [
  { text: "0", at: pointAt(-0.06) },
  ...[15, 30, 45].map((m) => ({ text: String(m), at: pointAt(shareOf(m), 153) })),
  { text: "1 h", at: pointAt(1.06) },
];
const LATE = shareOf(TOO_LONG);

/** Every waiting question is a jewel with its team's number, and moves round as the wait grows. Tapping one leads to it. */
export function WaitingDial({
  questions,
  teamOf,
  now,
}: {
  questions: Question[];
  teamOf: (q: Question) => MentoredTeam;
  now: number;
}) {
  const waits = questions.map((q) => minutesSince(q.since, now));
  const places = placeJewels(waits);
  const longest = shareOf(waits[0] ?? 0);
  return (
    <svg
      className={styles.dial}
      viewBox="0 0 320 290"
      aria-label="How long each question has waited"
    >
      <path className={styles.scale} d={arcPath(0, 1)} />
      {longest > 0 && <path className={styles.spent} d={arcPath(0, Math.min(longest, LATE))} />}
      {longest > LATE && <path className={styles.spent} data-late d={arcPath(LATE, longest)} />}
      <g aria-hidden="true">
        {MARKS.map(({ text, at }) => (
          <text key={text} className={styles.mark} {...at}>
            {text}
          </text>
        ))}
        <text className={styles.count} x={CENTRE} y={CENTRE - 4}>
          {questions.length}
        </text>
        <text className={styles.unit} x={CENTRE} y={CENTRE + 58}>
          waiting
        </text>
      </g>
      {questions.map((q, i) => (
        <Jewel
          key={q.id}
          to={q.id}
          at={places[i]}
          late={waits[i] >= TOO_LONG}
          number={teamOf(q).number}
          label={`${teamId(teamOf(q).number)} ${teamOf(q).name}, waiting ${waited(q.since, now)}`}
        />
      ))}
    </svg>
  );
}

function Jewel({
  to,
  at,
  late,
  number,
  label,
}: {
  to: string;
  at: { x: number; y: number };
  late: boolean;
  number: number;
  label: string;
}) {
  const stone = useRef<SVGGElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const drop = animate(stone.current!, {
      scale: [0, 1],
      ease: spring({ bounce: 0.5, duration: 700 }),
    });
    return () => {
      drop.revert();
    };
  }, []);
  return (
    <a
      href={`#question-${to}`}
      aria-label={label}
      className={styles.jewel}
      data-late={late}
      style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
    >
      <title>{label}</title>
      <g ref={stone}>
        <circle r={JEWEL} />
        <text>{number}</text>
      </g>
    </a>
  );
}
