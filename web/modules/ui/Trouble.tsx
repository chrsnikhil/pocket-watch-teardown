"use client";

import { useEffect } from "react";
import { EVENT } from "@/modules/event/config";
import styles from "@/modules/teams/TeamDesk.module.css";

let tries = 0; // outlives one showing of this page, so that a long trouble is asked about less and less

/** Shown in place of a page that could not be read. It tries again by itself, as soon as there is a connection. */
export function Trouble({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  useEffect(() => {
    const again = () => {
      if (navigator.onLine) retry();
    };
    const pause = Math.min(60_000, 4_000 * 2 ** tries++) * (0.75 + Math.random() / 2);
    const timer = setTimeout(again, pause);
    addEventListener("online", again);
    return () => {
      clearTimeout(timer);
      removeEventListener("online", again);
    };
  }, [error, retry]);
  return (
    <div className={styles.page}>
      <h1>This page did not open</h1>
      <p>
        It tries again by itself in a few seconds. If it keeps happening, write to{" "}
        <a href={`mailto:${EVENT.contact.email}`}>{EVENT.contact.email}</a>.
      </p>
      <p>
        <button type="button" className="button" data-kind="primary" onClick={retry}>
          Try again
        </button>
      </p>
    </div>
  );
}
