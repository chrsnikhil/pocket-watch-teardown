"use client";

import { useEffect } from "react";
import { EVENT } from "@/modules/event/config";
import styles from "@/modules/teams/TeamDesk.module.css";

/** Shown in place of a signed-in page that could not be read. */
export function Trouble({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className={styles.page}>
      <h1>This page did not open</h1>
      <p>
        Your work is safe. Try again in a moment. If it keeps happening, write to{" "}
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
