"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { pickQuality, readDevice } from "@/modules/watch/quality";
import { type CardKind, cardFileName, postCaption } from "./caption";
import styles from "./CardStudio.module.css";
import type { CardPerson } from "./person";
import { exportCard, paintBack, paintFront } from "./exportCard";
import type { HangingCard } from "./hangCard";
import { EYES, type Look, MOUTHS, NUMERALS, traits } from "./traits";

const CHOICES = [
  {
    key: "eyes",
    label: "Eyes",
    options: EYES,
    names: { round: "Awake", sleepy: "Sleepy", wink: "Wink", loupe: "Loupe" },
  },
  {
    key: "mouth",
    label: "Mouth",
    options: MOUTHS,
    names: { dates: "Event dates", smile: "Smile", moon: "Moon" },
  },
  {
    key: "numerals",
    label: "Numbers",
    options: NUMERALS,
    names: { roman: "Roman", arabic: "Arabic", baton: "Lines" },
  },
] as const;

/** One student's card: play with it, choose the face, download it. */
export function CardStudio({
  team,
  index,
  onLook,
  children,
}: {
  team: readonly CardPerson[];
  index: number;
  onLook?: (look: Look) => void;
  children?: React.ReactNode;
}) {
  const stageRef = useRef<HTMLCanvasElement>(null);
  const flatRef = useRef<HTMLDivElement>(null);
  const hangingRef = useRef<HangingCard>(null);
  const [looks, setLooks] = useState<Record<number, Partial<Look>>>({});
  const [state, setState] = useState<"loading" | "live" | "still">("loading");
  const [back, setBack] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const people = useMemo(
    () => team.map((p, i) => ({ ...p, look: { ...p.look, ...looks[i] } })),
    [team, looks],
  );
  const me = people[index];
  const chosen = traits(me);
  const caption = postCaption(me);

  useEffect(() => {
    const canvas = stageRef.current;
    let gone = false;
    queueMicrotask(() => {
      const probe = new File([""], "card.png", { type: "image/png" });
      setCanShare(!!navigator.canShare?.({ files: [probe] }));
      if (pickQuality(readDevice()) === "still") setState("still");
    });
    if (!canvas || pickQuality(readDevice()) === "still") return;
    import("./hangCard")
      .then(({ hangCard }) => {
        if (gone) return;
        hangingRef.current = hangCard(canvas, { onLost: () => setState("still"), onFlip: setBack });
        setState("live");
      })
      .catch((e: unknown) => {
        console.warn("The 3D card could not start, showing it flat.", e);
        setState("still");
      });
    return () => {
      gone = true;
      hangingRef.current?.dispose();
      hangingRef.current = null;
    };
  }, []);

  useEffect(() => {
    let old = false;
    Promise.all([paintFront(people[index]), paintBack(people)])
      .then(([front, reverse]) => {
        if (old) return;
        flatRef.current?.replaceChildren(back && state === "still" ? reverse : front);
        hangingRef.current?.setFaces(front, reverse);
      })
      .catch((e: unknown) => {
        console.error(e);
        setNote("The card could not be drawn. Reload the page to try again.");
      });
    return () => {
      old = true;
    };
  }, [people, index, state, back]);

  const choose = (part: Partial<Look>) => {
    setLooks((all) => ({ ...all, [index]: { ...all[index], ...part } }));
    onLook?.({ eyes: chosen.eyes, mouth: chosen.mouth, numerals: chosen.numerals, ...part });
  };
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setNote("Drawing your picture");
    try {
      setNote(await work());
    } catch (e) {
      setNote(
        e instanceof DOMException && e.name === "AbortError"
          ? ""
          : "That did not work. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const download = (kind: CardKind) =>
    run(async () => {
      const url = URL.createObjectURL(await exportCard(people, index, kind));
      const a = document.createElement("a");
      a.href = url;
      a.download = cardFileName(kind === "team" ? me.team : me.name, kind);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return "Saved to your downloads";
    });
  const share = () =>
    run(async () => {
      const file = new File(
        [await exportCard(people, index, "post")],
        cardFileName(me.name, "post"),
        { type: "image/png" },
      );
      await navigator.share({ files: [file], text: caption });
      return "";
    });
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(caption);
      return "Caption copied";
    });

  return (
    <div className={styles.studio} data-state={state} data-testid="card-studio">
      <div
        className={styles.stage}
        role="img"
        aria-label={
          back
            ? `Team side of the card: ${people.map((p) => p.name).join(", ")}`
            : `ID card for ${me.name}, ${me.team}, ${me.track}`
        }
      >
        <div ref={flatRef} className={styles.flat} />
        <canvas ref={stageRef} className={styles.canvas} />
      </div>
      <div className={styles.controls}>
        {children}
        <button
          type="button"
          className="button"
          onClick={() => (hangingRef.current ? hangingRef.current.flip() : setBack(!back))}
        >
          {back ? "Show my side" : "Show team side"}
        </button>
        {CHOICES.map(({ key, label, options, names }) => (
          <fieldset key={key} className="choice">
            <legend>{label}</legend>
            {options.map((o) => (
              <label key={o}>
                <input
                  type="radio"
                  name={`${key}-${index}`}
                  checked={chosen[key] === o}
                  onChange={() => choose({ [key]: o })}
                />
                <span>{(names as Record<string, string>)[o]}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <div className={styles.actions}>
          <button
            type="button"
            className="button"
            data-kind="primary"
            disabled={busy}
            onClick={() => download("post")}
          >
            Download card
          </button>
          {canShare && (
            <button type="button" className="button" disabled={busy} onClick={share}>
              Share
            </button>
          )}
          <button type="button" className="button" disabled={busy} onClick={() => download("team")}>
            Team picture
          </button>
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => download("print")}
          >
            Print size
          </button>
        </div>
        <label className={styles.caption}>
          <span>Caption for LinkedIn</span>
          <textarea readOnly value={caption} rows={8} />
        </label>
        <div className={styles.actions}>
          <button type="button" className="button" disabled={busy} onClick={copy}>
            Copy caption
          </button>
        </div>
        <p role="status" className="muted">
          {note}
        </p>
      </div>
    </div>
  );
}
