import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const MIGRATIONS = new URL("../migrations/", import.meta.url);

/** The parts of Supabase that the migrations lean on: its roles, sign-in tables, file storage, live updates and the request's identity. */
const PLATFORM = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create schema extensions; create extension pgcrypto schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text unique, encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
  create table auth.identities (id uuid primary key, user_id uuid not null references auth.users on delete cascade, provider_id text, provider text, identity_data jsonb,
    last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade);
  create schema storage; grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets, name text, metadata jsonb, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  create publication supabase_realtime;
`;

export type Who = "visitor" | "service" | string;
export type Rows = Record<string, unknown>[];
/** Who a request comes from, as Supabase tells the database. */
export interface Claims {
  role: "anon" | "authenticated" | "service_role";
  sub?: string;
}

/** The repository's own migrations on an embedded Postgres: for the tests of the rules, and for the preview on this computer. */
export async function openDatabase() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(PLATFORM);
  for (const f of readdirSync(MIGRATIONS)
    .filter((n) => n.endsWith(".sql"))
    .sort())
    await db.exec(
      readFileSync(new URL(f, MIGRATIONS), "utf8").replace(
        "gen_salt('bf', 10)",
        "gen_salt('bf', 4)",
      ),
    ); // hashing is slow on purpose; the tests need the check, not the wait

  /** Runs one statement with a person's own rights, so that the rules decide what it may do. */
  const withRights = (claims: Claims, sql: string, params: unknown[] = []): Promise<Rows> =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.exec(`set local role ${claims.role}`);
      return (await tx.query<Record<string, unknown>>(sql, params)).rows;
    });

  return {
    withRights,
    /** Calls back with the text of every pg_notify on this channel. */
    listen: (channel: string, heard: (text: string) => void) => db.listen(channel, heard),
    /** Runs as the database owner, for arranging a test. */
    async owner(sql: string, params: unknown[] = []): Promise<Rows> {
      return (await db.query<Record<string, unknown>>(sql, params)).rows;
    },
    /** Runs one of the repository's own scripts, such as "before-launch.sql". */
    async script(name: string) {
      try {
        await db.exec(readFileSync(new URL(`../${name}`, import.meta.url), "utf8"));
      } catch (e) {
        await db.exec("rollback");
        throw e;
      }
    },
    /** Runs exactly as the website would for this person: a student's or organiser's email, "visitor" or "service". */
    async as(who: Who, sql: string, params: unknown[] = []): Promise<Rows> {
      const role =
        who === "visitor" ? "anon" : who === "service" ? "service_role" : "authenticated";
      const user =
        role === "authenticated"
          ? (
              await db.query<{ id: string }>(
                "select id from auth.users where email = $1 union all select user_id from team_members where email = $1 and user_id is not null",
                [who],
              )
            ).rows[0]
          : null;
      if (role === "authenticated" && !user) throw new Error(`No such user: ${who}`);
      return withRights({ role, sub: user?.id ?? "" }, sql, params);
    },
    /** Gives an organiser a role and an account, without the slow step of hashing a password. */
    async staff(email: string, role: string) {
      await db.query(
        "insert into staff_roles (email, name, role) values ($1, initcap(split_part($1, '@', 1)), $2)",
        [email, role],
      );
      await db.query(
        'insert into auth.users (email, email_confirmed_at, raw_app_meta_data) values ($1, now(), \'{"web_works":"staff"}\')',
        [email],
      );
    },
    /** Sets the clock that the rules read. Without a time, it runs again. */
    async setClock(at?: string | Date) {
      const time = at ? `'${new Date(at).toISOString()}'::timestamptz` : "now()";
      await db.exec(
        `create or replace function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select ${time} $$`,
      );
    },
    close: () => db.close(),
  };
}
export type Database = Awaited<ReturnType<typeof openDatabase>>;
