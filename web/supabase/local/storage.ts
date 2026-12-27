import { type Asked, NOT_FOUND, read, run, type Service } from "./answer";

const files = new Map<string, Buffer>();

/** Project files, kept in memory. The database's own rules decide who may add, list, open and remove them. */
export const storage: Service = async (asked, db) => {
  const [object, first, second, ...rest] = asked.path;
  if (object !== "object") return NOT_FOUND;
  if (first === "list") {
    const { prefix } = read<{ prefix: string }>(asked);
    const rows = await run(
      asked,
      db,
      "select id, substr(name, length($1) + 2) as name, metadata from storage.objects where bucket_id = $2 and starts_with(name, $1 || '/')",
      [prefix, second],
    );
    return { status: 200, body: rows };
  }
  if (first === "sign") return asked.method === "POST" ? lend(asked) : open(asked);

  const path = [second, ...rest].join("/");
  if (asked.method === "DELETE") {
    const { prefixes } = read<{ prefixes: string[] }>(asked);
    const gone = await run(
      asked,
      db,
      "delete from storage.objects where bucket_id = $1 and name = any ($2::text[]) returning name",
      [first, prefixes],
    );
    for (const { name } of gone) files.delete(name as string);
    return { status: 200, body: gone };
  }
  const type = asked.headers["content-type"] ?? "";
  const [bucket] = await db.owner(
    "select $2 = any (allowed_mime_types) and $3::int <= file_size_limit as fits from storage.buckets where id = $1",
    [first, type, asked.body.length],
  );
  if (!bucket?.fits) return { status: 400, body: { message: "Wrong type, or too big" } };
  await run(
    asked,
    db,
    "insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)",
    [first, path, JSON.stringify({ size: asked.body.length, mimetype: type })],
  );
  files.set(path, asked.body);
  return { status: 200, body: { Key: `${first}/${path}` } };

  /** An address that opens one file without signing in, for whoever may read it now. */
  async function lend({ path: [, , of, ...name] }: Asked) {
    const wanted = name.join("/");
    const found = await run(asked, db, "select 1 from storage.objects where name = $1", [wanted]);
    return found.length
      ? { status: 200, body: { signedURL: `/object/sign/${of}/${wanted}?token=local` } }
      : NOT_FOUND;
  }
};

function open({ path: [, , , ...name], query }: Asked) {
  const file = files.get(name.join("/"));
  if (!file) return NOT_FOUND;
  const saved = encodeURIComponent(query.get("download") ?? "file");
  return {
    status: 200,
    body: file,
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename*=UTF-8''${saved}`,
    },
  };
}
