import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Answer, Service } from "./answer";
import { auth } from "./auth";
import type { Claims, Database } from "./database";
import { goLive } from "./live";
import { rest } from "./rest";
import { storage } from "./storage";
import { readToken } from "./tokens";

const SERVICES: Record<string, Service> = { auth, rest, storage };
const OPEN = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*, authorization",
  "access-control-allow-methods": "*",
};

/**
 * A stand-in for Supabase on this computer: the repository's real tables, rules and functions behind the few addresses that
 * the sites use. It holds made-up people only, in memory, and forgets them when it stops.
 */
export async function serveDatabase(db: Database, port: number) {
  const server = createServer((request, response) => {
    answer(request, db)
      .catch(problem)
      .then((a) => send(response, a));
  });
  await goLive(server, db);
  await new Promise<void>((ready, failed) => {
    server.once("error", failed);
    server.listen(port, "127.0.0.1", ready);
  });
}

async function answer(request: IncomingMessage, db: Database): Promise<Answer> {
  if (request.method === "OPTIONS") return { status: 204 };
  const url = new URL(request.url!, "http://localhost");
  const [service, , ...path] = decodeURIComponent(url.pathname).slice(1).split("/"); // "rest", "v1", then what is asked for
  const bearer = request.headers.authorization?.replace("Bearer ", "") ?? "";
  const token = bearer.includes(".") ? readToken(bearer) : null;
  if (bearer.includes(".") && !token)
    return { status: 401, body: { code: "PGRST303", message: "JWT expired" } };
  const claims: Claims = token ? { role: "authenticated", sub: token.sub } : { role: "anon" };
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const asked = {
    method: request.method!,
    path,
    query: url.searchParams,
    headers: request.headers,
    body: Buffer.concat(chunks),
    claims,
  };
  return SERVICES[service] ? SERVICES[service](asked, db) : { status: 404 };
}

/** Postgres says what went wrong with a code of its own. The sites read the code and the message. */
function problem(e: unknown): Answer {
  const { code = "XX000", message } = e as Error & { code?: string };
  if (code !== "P0001") console.warn("The database refused a request:", code, message); // P0001 is one of our own rules
  return { status: code === "42501" ? 403 : 400, body: { code, message } };
}

function send(response: ServerResponse, { status, body, headers }: Answer) {
  const file = Buffer.isBuffer(body);
  response.writeHead(status, {
    ...OPEN,
    ...(body !== undefined && !file && { "content-type": "application/json" }),
    ...headers,
  });
  response.end(body === undefined || file ? body : JSON.stringify(body));
}
