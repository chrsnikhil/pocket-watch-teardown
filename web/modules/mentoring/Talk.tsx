"use client";

import { useRef, useState } from "react";
import { AnnouncementText } from "@/modules/announcements/Announcements";
import { type Message, saidAt } from "./help";
import styles from "./Mentoring.module.css";

/** A conversation. What the reader's own side said stands to the right. */
export function Talk({
  messages,
  now,
  reader,
}: {
  messages: Message[];
  now: number;
  reader: "team" | "mentor";
}) {
  if (!messages.length) return null;
  return (
    <ol className={styles.talk} aria-label="Conversation" aria-live="polite">
      {messages.map((m) => (
        <li key={m.id} data-own={m.mentor === (reader === "mentor")}>
          <p className={styles.said}>
            <strong>{m.by}</strong>
            {m.mentor && reader === "team" && ", mentor"}{" "}
            <time dateTime={m.at}>{saidAt(m.at, now)}</time>
          </p>
          <AnnouncementText body={m.body} />
        </li>
      ))}
    </ol>
  );
}

/** Tells whether the words arrived. */
type Send = (words: string) => Promise<boolean>;
/** Words for the other side. They stay in the box until they have arrived. */
export function WriteBox({
  label,
  placeholder,
  send,
  onSend,
  busy,
  finish,
  children,
}: {
  label: string;
  placeholder?: string;
  /** What the button says. */
  send: string;
  onSend: Send;
  busy: boolean;
  /** Offers a second button that also works without words. */
  finish?: Send;
  children?: React.ReactNode;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [empty, setEmpty] = useState(true);
  const pass = async (to: Send) => {
    const arrived = await to(box.current!.value);
    if (!arrived || !box.current) return; // the box may have gone with its question
    box.current.value = "";
    setEmpty(true);
  };
  return (
    <form
      className={styles.write}
      onSubmit={(e) => {
        e.preventDefault();
        pass(onSend);
      }}
    >
      <label className="field">
        <span>{label}</span>
        <textarea
          ref={box}
          rows={3}
          required
          maxLength={1000}
          placeholder={placeholder}
          onInput={(e) => setEmpty(!e.currentTarget.value.trim())}
        />
      </label>
      <div className={styles.actions}>
        <button className="button" data-kind="primary" disabled={busy}>
          {send}
        </button>
        {finish && (
          <button type="button" className="button" disabled={busy} onClick={() => pass(finish)}>
            {empty ? "Finish" : "Send and finish"}
          </button>
        )}
        {children}
      </div>
    </form>
  );
}
