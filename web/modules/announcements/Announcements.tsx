"use client";

import { useEffect, useState } from "react";
import { browserClient, patience } from "@/lib/supabase/browser";
import { dayText, timeText } from "@/modules/event/clock";
import styles from "./Announcements.module.css";
import { type Announcement, linkParts } from "./links";

const EVERY = 60_000;
const FIRST = 3;

export function AnnouncementText({ body }: { body: string }) {
  return (
    <p className={styles.body}>
      {linkParts(body).map(({ text, href }, i) =>
        href ? (
          <a key={i} href={href} target="_blank" rel="noreferrer">
            {text}
          </a>
        ) : (
          text
        ),
      )}
    </p>
  );
}

/** News from the organisers. Checks again each minute while the page is on screen, and at once when the reader returns. */
export function Announcements({ first }: { first: Announcement[] }) {
  const [news, setNews] = useState(first);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let gone = false;
    const check = async () => {
      if (document.hidden) return;
      const { data } = await browserClient()
        .from("announcements")
        .select("id, body, created_at")
        .order("id", { ascending: false })
        .limit(20)
        .abortSignal(patience());
      if (data && !gone) setNews(data);
    };
    const timer = setInterval(check, EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (!news.length) return null;
  return (
    <section className={styles.news} aria-labelledby="news">
      <h2 id="news">News</h2>
      <ul aria-live="polite">
        {news.slice(0, all ? undefined : FIRST).map(({ id, body, created_at }) => (
          <li key={id}>
            <time dateTime={created_at}>
              {dayText(new Date(created_at))}, {timeText(new Date(created_at))}
            </time>
            <AnnouncementText body={body} />
          </li>
        ))}
      </ul>
      {news.length > FIRST && !all && (
        <button type="button" className="button" onClick={() => setAll(true)}>
          Show older news
        </button>
      )}
    </section>
  );
}
