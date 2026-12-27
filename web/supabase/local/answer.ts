import type { IncomingMessage } from "node:http";
import type { Claims, Database, Rows } from "./database";

/** One request, already read, and the person it comes from. */
export interface Asked {
  method: string;
  /** The parts of the path after the service's own name. */
  path: string[];
  query: URLSearchParams;
  headers: IncomingMessage["headers"];
  body: Buffer;
  claims: Claims;
}
export interface Answer {
  status: number;
  /** Sent as JSON, unless it is a file. Nothing is sent when it is undefined. */
  body?: unknown;
  headers?: Record<string, string>;
}
export type Service = (asked: Asked, db: Database) => Promise<Answer>;

export const NOT_FOUND: Answer = { status: 404, body: { message: "Not found" } };
export const read = <T>(asked: Asked) => JSON.parse(asked.body.toString() || "{}") as T;
/** Runs one statement as the person who asked. */
export const run = (asked: Asked, db: Database, sql: string, params: unknown[] = []) =>
  db.withRights(asked.claims, sql, params) as Promise<Rows>;
