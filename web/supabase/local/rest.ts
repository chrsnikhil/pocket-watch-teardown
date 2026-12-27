import { type Answer, type Asked, NOT_FOUND, read, run, type Service } from "./answer";
import type { Database } from "./database";

/** The small part of Supabase's data address that the sites use: functions, and rows found by "column = value". */
export const rest: Service = async (asked, db) => {
  const [first, name] = asked.path;
  if (first === "rpc" && name) return callFunction(asked, db, plain(name));
  return first ? table(asked, db, plain(first)) : NOT_FOUND;
};

/** Names go into the statement as they are, so only names that need no quotes are let through. */
function plain(name: string): string {
  if (!/^[a-z_]+$/.test(name)) throw new Error(`Not a plain name: ${name}`);
  return name;
}

async function callFunction(asked: Asked, db: Database, name: string): Promise<Answer> {
  const [fn] = (await db.owner(
    `select p.prorettype = 'void'::regtype as silent, coalesce(p.proargnames, '{}') as names,
       array(select format_type(t, null) from unnest(p.proargtypes) t) as types
     from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = $1`,
    [name],
  )) as { silent: boolean; names: string[]; types: string[] }[];
  if (!fn) return NOT_FOUND;
  const given = Object.entries(read<Record<string, unknown>>(asked));
  const parts = given.map(
    ([key], i) => `${plain(key)} => $${i + 1}::text::${fn.types[fn.names.indexOf(key)]}`,
  );
  const values = given.map(([, v]) =>
    v === null || typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v),
  );
  const [row] = await run(
    asked,
    db,
    `select to_jsonb(answer) as answer from public.${name}(${parts.join(", ")}) as answer`,
    values,
  );
  return fn.silent ? { status: 204 } : { status: 200, body: row.answer };
}

async function table(asked: Asked, db: Database, name: string): Promise<Answer> {
  const params: unknown[] = [];
  const param = (value: unknown) => `$${params.push(value)}::text`;
  const columns = (asked.query.get("select") ?? "*")
    .split(",")
    .map((c) => (c === "*" ? c : `t.${plain(c.trim())}`))
    .join(", ");
  const where = () => {
    const tests = [...asked.query].flatMap(([key, value]) =>
      value.startsWith("eq.") ? [`t.${plain(key)}::text = ${param(value.slice(3))}`] : [],
    );
    return tests.length ? `where ${tests.join(" and ")}` : "";
  };

  let sql: string;
  if (asked.method === "GET") {
    const [column, way] = (asked.query.get("order") ?? "").split(".");
    const order = column ? `order by t.${plain(column)} ${way === "desc" ? "desc" : "asc"}` : "";
    const limit = Number(asked.query.get("limit")) || 1000;
    sql = `select ${columns} from public.${name} t ${where()} ${order} limit ${limit}`;
  } else if (asked.method === "DELETE") {
    sql = `delete from public.${name} t ${where()} returning ${columns}`;
  } else {
    const row = read<Record<string, unknown>>(asked);
    const keys = Object.keys(row).map(plain);
    const from = `jsonb_populate_record(null::public.${name}, ${param(JSON.stringify(row))}::jsonb) v`;
    const values = keys.map((k) => `v.${k}`).join(", ");
    sql =
      asked.method === "POST"
        ? `insert into public.${name} as t (${keys.join(", ")}) select ${values} from ${from} returning ${columns}`
        : `update public.${name} t set ${keys.map((k) => `${k} = v.${k}`).join(", ")} from ${from} ${where()} returning ${columns}`;
  }
  const rows = await run(
    asked,
    db,
    `with t as (${sql}) select coalesce(jsonb_agg(t), '[]') as rows from t`,
    params,
  );
  const found = rows[0].rows as unknown[];
  const status = asked.method === "POST" ? 201 : 200;
  if (!asked.headers.accept?.includes("vnd.pgrst.object")) return { status, body: found };
  return found.length === 1
    ? { status, body: found[0] }
    : { status: 406, body: { code: "PGRST116", message: `${found.length} rows, not one` } };
}
