import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

const GATHER = 600;
const EVERY = 60_000;
const TEAMS = ["check_ins", "team_members", "teams", "projects", "submissions"];

/** Reloads when one of these tables changes, gathering bursts into one reload. A slow timer covers a dropped line. */
export function useLive(reload: () => Promise<void>, tables: readonly string[] = TEAMS): boolean {
  const [live, setLive] = useState(false);
  const names = tables.join(" "); // text, so that a list written in place does not start it again
  useEffect(() => {
    const client = browserClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      timer ??= setTimeout(() => {
        timer = undefined;
        reload().catch((e: unknown) => console.warn("Could not refresh this page", e));
      }, GATHER);
    };
    const channel = client.channel(`desk ${names}`);
    for (const table of names.split(" "))
      channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    channel.subscribe((status) => {
      setLive(status === "SUBSCRIBED");
      if (status === "SUBSCRIBED") soon();
    }); // catches anything missed while connecting
    const each = setInterval(() => {
      if (!document.hidden) soon();
    }, EVERY);
    return () => {
      clearTimeout(timer);
      clearInterval(each);
      client.removeChannel(channel);
    };
  }, [reload, names]);
  return live;
}
