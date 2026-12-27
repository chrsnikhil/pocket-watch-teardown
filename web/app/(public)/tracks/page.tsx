import type { Metadata } from "next";
import Link from "next/link";
import { EVENT } from "@/modules/event/config";
import { TrackControl } from "@/modules/tracks/TrackControl";
import { TrackIndex } from "@/modules/tracks/TrackIndex";
import { TRACKS } from "@/modules/tracks/tracks";
import styles from "@/modules/tracks/Tracks.module.css";
import { TracksStage } from "@/modules/tracks/TracksStage";

export const metadata: Metadata = {
  title: "Tracks",
  description: `The seven tracks of ${EVENT.name}, each with a working machine to play with and ideas to start from.`,
};

export default function TracksPage() {
  return (
    <div className={styles.page}>
      <TracksStage />
      <section data-place={0} className={styles.place}>
        <Still id="wheel" />
        <div className={styles.text}>
          <h1>Pick your track</h1>
          <p className={styles.lead}>
            Seven machines run from one shaft. Scroll down and work each of them.
          </p>
          <TrackIndex tracks={TRACKS.map(({ id, name, glow }) => ({ id, name, glow }))} />
        </div>
      </section>
      {TRACKS.map((t, i) => (
        <section
          key={t.id}
          id={t.id}
          data-place={i + 1}
          className={styles.place}
          style={{ "--tone": t.glow } as React.CSSProperties}
          aria-labelledby={`${t.id}-name`}
        >
          <Still id={t.id} />
          <div className={styles.text}>
            <h2 id={`${t.id}-name`}>{t.name}</h2>
            <p className={styles.lead}>{t.line}</p>
            <div className={styles.start}>
              <h3>Ideas to start from</h3>
              <ul className={styles.ideas}>
                {t.ideas.map((idea) => (
                  <li key={idea}>{idea}</li>
                ))}
              </ul>
            </div>
            <p className="muted">{t.machine}</p>
            <TrackControl track={i} control={t.control} />
          </div>
        </section>
      ))}
      <div className={styles.end}>
        <h2>Found yours?</h2>
        <p>
          Choose one track when you register. The full problem appears on your team page when the
          hackathon starts.
        </p>
        <div className={styles.actions}>
          <a className="button" data-kind="primary" href={EVENT.registerUrl}>
            Register now
          </a>
          <Link className="button" href="/rules">
            Read the rules
          </Link>
        </div>
      </div>
    </div>
  );
}
/** Shown where the machines cannot run. Small finished pictures, so an optimiser would have nothing to do. */
const Still = ({ id }: { id: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- see above
  <img
    className={styles.still}
    src={`/tracks/${id}.webp`}
    alt=""
    width={900}
    height={900}
    loading="lazy"
    decoding="async"
  />
);
