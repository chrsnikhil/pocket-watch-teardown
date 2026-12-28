import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

const GATHER = 600;
const REST = 4_000;
const EVERY = 60_000;

/**
 * Reads again when one of these tables changes. The first change is read almost at once; after that at most one reading at a
 * time, with a rest in between, so a hundred check-ins in a minute stay a few readings. A slow timer covers a dropped line.
 * It rests while the page is out of sight, unless `always` is set. Without tables, it does nothing.
 */
export function useLive(
  reload: () => unknown,
  tables: readonly string[],
  { always = false } = {},
): boolean {
  const [live, setLive] = useState(false);
  const names = tables.join(" "); // text, so that a list written in place does not start it again
  useEffect(() => {
    if (!names) return;
    const client = browserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let reading = false;
    let missed = false; // something changed while it was reading or out of sight
    let gone = false;
    let rested = 0;
    const read = async () => {
      timer = undefined;
      if (document.hidden && !always) return void (missed = true);
      reading = true;
      missed = false;
      try {
        await reload();
      } catch (e) {
        console.warn("Could not refresh this page", e);
      }
      reading = false;
      rested = performance.now() + REST;
      if (missed) soon();
    };
    const soon = () => {
      if (gone) return;
      if (reading) missed = true;
      else timer ??= setTimeout(read, Math.max(GATHER, rested - performance.now()));
    };
    const seen = () => {
      if (!document.hidden && missed) soon();
    };
    const channel = client.channel(`live ${names}`);
    for (const table of names.split(" "))
      channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    channel.subscribe((status) => {
      setLive(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") soon(); // catches anything missed while connecting
    });
    const each = setInterval(soon, EVERY);
    document.addEventListener("visibilitychange", seen);
    return () => {
      gone = true;
      clearTimeout(timer);
      clearInterval(each);
      document.removeEventListener("visibilitychange", seen);
      client.removeChannel(channel);
    };
  }, [reload, names, always]);
  return live;
}
