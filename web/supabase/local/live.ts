import type { Server } from "node:http";
import { type WebSocket, WebSocketServer } from "ws";
import type { Database } from "./database";

type Message = [
  joined: string | null,
  ref: string | null,
  topic: string,
  event: string,
  payload: { config?: { postgres_changes?: Watched[] } },
];
interface Watched {
  event: string;
  schema: string;
  table: string;
}

/**
 * Tells open pages which table has changed, over the same line as Supabase. It does not send the row itself: the sites only
 * use the news to read again, with their own rights.
 */
export async function goLive(server: Server, db: Database) {
  const listeners = new Set<(table: string) => void>();
  await db.owner(`create function private.tell() returns trigger language plpgsql as $$
    begin perform pg_notify('changes', tg_table_name); return null; end $$`);
  for (const { tablename } of await db.owner(
    "select tablename from pg_publication_tables where pubname = 'supabase_realtime'",
  ))
    await db.owner(
      `create trigger tell after insert or update or delete on public.${tablename as string} for each statement execute function private.tell()`,
    );
  await db.listen("changes", (table) => {
    for (const tell of listeners) tell(table);
  });

  new WebSocketServer({ server, path: "/realtime/v1/websocket" }).on("connection", (line) => {
    const send = (...message: unknown[]) => line.send(JSON.stringify(message));
    const channels = new Map<string, (table: string) => void>();
    line.on("message", (data: Parameters<WebSocket["send"]>[0]) => {
      const [joined, ref, topic, event, payload] = JSON.parse(String(data)) as Message;
      const reply = (response: object = {}) =>
        send(joined, ref, topic, "phx_reply", { status: "ok", response });
      const leave = () => {
        listeners.delete(channels.get(topic)!);
        channels.delete(topic);
      };
      if (event === "phx_join") {
        leave();
        const watched = (payload.config?.postgres_changes ?? []).map((w, i) => ({
          ...w,
          id: i + 1,
        }));
        const tell = (table: string) => {
          const ids = watched.filter((w) => w.table === table).map((w) => w.id);
          if (ids.length)
            send(joined, null, topic, "postgres_changes", {
              ids,
              data: { schema: "public", table, type: "UPDATE", columns: [], record: {} },
            });
        };
        channels.set(topic, tell);
        listeners.add(tell);
        reply({ postgres_changes: watched });
      } else if (event === "phx_leave") {
        leave();
        reply();
      } else if (event === "heartbeat") reply();
    });
    line.on("close", () => {
      for (const tell of channels.values()) listeners.delete(tell);
    });
  });
}
