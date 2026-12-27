import Link from "next/link";
import { EVENT } from "@/modules/event/config";
import { WatchStory } from "@/modules/watch/WatchStory";
import { WindAgain } from "@/modules/watch/WindAgain";
import styles from "./home.module.css";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const DAYS = [
  {
    date: "29 December",
    title: "Start building at 9 AM",
    text: "All work begins now. Link your GitHub repository and wind your watch before midnight.",
  },
  {
    date: "30 December",
    title: "Keep it ticking",
    text: "Push as you go, ask a mentor when you are stuck, and wind your watch again.",
  },
  {
    date: "31 December",
    title: "Submit by 6 PM",
    text: "Send your live link, repository and slides. The last version before 6 PM counts.",
  },
];

const DELIVERABLES = [
  ["Live link", "Your project, open to anyone"],
  ["GitHub repository", "Public, with a README and steady progress over three days"],
  ["Slides", "PDF or PPT, up to 5 MB"],
  ["Project ZIP", "Up to 10 MB, without node_modules"],
  ["Demo video", "Optional, as a link"],
];

/** Each section is one chapter of the watch story. `data-chapter` ties it to the scroll timeline. */
export default function HomePage() {
  return (
    <div className={styles.story}>
      <WatchStory still="/watch/stills/w7.jpg" />
      <section data-chapter="hero" className={`${styles.chapter} ${styles.hero}`}>
        <div className={styles.panel}>
          <h1>{EVENT.name}</h1>
          <p className={styles.lead}>
            Three days to build a web project that works. Online, for 1st and 2nd year CSE students
            in teams of {EVENT.team.min} to {EVENT.team.max}.
          </p>
          <p className={styles.dates}>{EVENT.dates}</p>
          <div className={styles.actions}>
            <a className="button" data-kind="primary" href={EVENT.registerUrl}>
              Register now
            </a>
            <a className="button" href="#tracks">
              See the tracks
            </a>
          </div>
        </div>
      </section>

      <div className={styles.runway} aria-hidden="true" />

      <section id="tracks" data-chapter="tracks" className={styles.chapter}>
        <div className={styles.panel}>
          <h2>Seven tracks, one machine</h2>
          <p className="muted">Pick the problem your team cares about.</p>
          <ul className={styles.tracks}>
            {EVENT.tracks.map((t) => (
              <li key={t.name} tabIndex={0} data-watch-part={t.slot}>
                {t.name}
              </li>
            ))}
          </ul>
          <p>
            <Link className="button" href="/tracks">
              Play with all seven
            </Link>
          </p>
        </div>
      </section>

      <section
        id="schedule"
        data-chapter="schedule"
        className={`${styles.chapter} ${styles.right}`}
      >
        <div className={styles.panel}>
          <h2>Three days, always moving</h2>
          <ol className={styles.days}>
            {DAYS.map((d) => (
              <li key={d.date}>
                <span className="muted">{d.date}</span>
                <h3>{d.title}</h3>
                <p>{d.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="check-in" data-chapter="wind" className={styles.chapter}>
        <div className={styles.panel}>
          <h2>Miss a day and the watch stops</h2>
          <p>
            Every team has its own watch. Each member winds it once a day: say what you worked on,
            and whether you are on track or stuck. If you are stuck, a mentor hears about it.
          </p>
          <p className="muted">There is no video call to attend. It takes about a minute.</p>
          <WindAgain />
          <p>
            <Link href="/practice">Practise a check-in</Link>
          </p>
        </div>
      </section>

      <section id="submit" data-chapter="submit" className={`${styles.chapter} ${styles.right}`}>
        <div className={styles.panel}>
          <h2>What you hand in</h2>
          <dl className={styles.facts}>
            {DELIVERABLES.map(([name, text]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          <p>
            <Link href="/rules">Read the full rules</Link>
          </p>
        </div>
      </section>

      <section id="prizes" data-chapter="prizes" className={`${styles.chapter} ${styles.finale}`}>
        <div className={styles.panel}>
          <h2>Prizes worth {rupees(EVENT.prizes.reduce((sum, p) => sum + p.rupees, 0))}</h2>
          <ol className={styles.prizes}>
            {EVENT.prizes.map((p) => (
              <li key={p.place}>
                <strong>{rupees(p.rupees)}</strong>
                <span>{p.place}</span>
              </li>
            ))}
          </ol>
          <p className="muted">Every valid submission earns an e-certificate.</p>
          <h3 className={styles.sub}>How projects are scored</h3>
          <dl className={styles.scores}>
            {EVENT.scoring.map((s) => (
              <div key={s.name}>
                <dt>{s.name}</dt>
                <dd>{s.points}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.actions}>
            <a className="button" data-kind="primary" href={EVENT.registerUrl}>
              Register now
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
