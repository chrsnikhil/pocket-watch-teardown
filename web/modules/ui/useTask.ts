import { useCallback, useRef, useState } from "react";
import { NOT_SENT, Refused } from "@/lib/refused";
import { useReady } from "./useReady";

/** Runs one piece of work at a time and keeps what the button and the message beside it need to show. `run` tells if it worked.
 * Work that takes long can `say` something meanwhile. */
export function useTask() {
  const [state, setState] = useState({ busy: false, problem: "" });
  const running = useRef(false);
  const ready = useReady();
  const run = useCallback(
    async (work: (say: (words: string) => void) => Promise<unknown>): Promise<boolean> => {
      if (running.current) return false;
      running.current = true;
      setState({ busy: true, problem: "" });
      let problem = "";
      try {
        await work((words) => setState({ busy: true, problem: words }));
      } catch (e) {
        problem = e instanceof Refused ? e.message : NOT_SENT;
        if (!(e instanceof Refused)) console.error(e);
      } finally {
        running.current = false;
        setState({ busy: false, problem });
      }
      return !problem;
    },
    [],
  );
  return { problem: state.problem, busy: state.busy || !ready, run };
}
