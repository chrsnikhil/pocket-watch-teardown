"use client";

import { useRef, useState } from "react";
import { NOT_SENT, Refused } from "@/lib/refused";
import type { CardPerson } from "@/modules/card/person";
import { CardStudio } from "@/modules/card/CardStudio";
import type { Look } from "@/modules/card/traits";
import { saveLook } from "./actions";

/** The student's own card. The chosen face is saved so that teammates' team pictures show it too. */
export function MyCard({ team, index }: { team: CardPerson[]; index: number }) {
  const next = useRef<Look>(null);
  const saving = useRef(false);
  const [problem, setProblem] = useState("");
  const save = async (look: Look) => {
    next.current = look;
    if (saving.current) return; // the loop below picks up the newest choice
    saving.current = true;
    try {
      while (next.current) {
        const latest: Look = next.current;
        next.current = null;
        await saveLook(latest);
      }
      setProblem("");
    } catch (e) {
      setProblem(
        e instanceof Refused
          ? e.message
          : `Your face is not saved for the team picture. ${NOT_SENT}`,
      );
    } finally {
      saving.current = false;
    }
  };
  return (
    <CardStudio team={team} index={index} onLook={save}>
      <h2 id="card-title">Your ID card</h2>
      <p>
        It is yours now, {team[index].name}. Pull it, throw it, tap it to turn it over. Pick the
        face you like, then download it.
      </p>
      {problem && <p role="alert">{problem}</p>}
    </CardStudio>
  );
}
