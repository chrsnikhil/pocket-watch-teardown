"use client";

import { useState } from "react";
import { useReady } from "@/modules/ui/useReady";
import { joinLink, showCode } from "./code";
import styles from "./TeamDesk.module.css";

/** The team's own code, covered until asked for, because this page is often on a shared screen. */
export function TeamCode({ code, team, waiting }: { code: string; team: string; waiting: number }) {
  const [shown, setShown] = useState(false);
  const [note, setNote] = useState("");
  const ready = useReady();
  const send = async () => {
    const text = `Join ${team} on Web Works: ${joinLink(location.origin, code)}\nTeam code: ${showCode(code)}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNote("Copied. Paste it in your team's chat.");
      }
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setShown(true);
        setNote("Copy the code yourself.");
      }
    }
  };
  return (
    <div className={styles.code}>
      <p>
        <span className="muted">Team code</span>{" "}
        <strong>{shown ? showCode(code) : "••••-••••"}</strong>
      </p>
      <button
        type="button"
        className="link"
        disabled={!ready}
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
      >
        {shown ? "Hide" : "Show"}
      </button>
      <button type="button" className="link" disabled={!ready} onClick={send}>
        {waiting ? `Invite ${waiting} teammate${waiting > 1 ? "s" : ""}` : "Share"}
      </button>
      <span role="status" className="muted">
        {note}
      </span>
    </div>
  );
}
