import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

const GATHER = 600;
const EVERY = 60_000;

/**
 * Reads again when one of these tables changes, gathering bursts into one reading. A slow timer covers a dropped line. It
 * rests while the page is out of sight, unless `always` is set. Without tables, it does nothing.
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
    const read = async () => {
      timer = undefined;
      try {
        await reload();
      } catch (e) {
        console.warn("Could not refresh this page", e);
      }
    };
    const soon = () => {
      timer ??= setTimeout(read, GATHER);
    };
    const channel = client.channel(`live ${names}`);
    for (const table of names.split(" "))
      channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    channel.subscribe((status) => {
      setLive(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") soon(); // catches anything missed while connecting
    });
    const each = setInterval(() => {
      if (always || !document.hidden) soon();
    }, EVERY);
    return () => {
      clearTimeout(timer);
      clearInterval(each);
      client.removeChannel(channel);
    };
  }, [reload, names, always]);
  return live;
}
