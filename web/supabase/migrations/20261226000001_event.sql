-- Web Works, milestone 1: teams, daily check-ins, announcements.
-- The database is the authority: row-level security decides who reads, and every rule that involves time or
-- more than one table is a function that uses the server's clock.

create schema private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ---------------------------------------------------------------- tables

create table public.event_settings (
  only_row boolean primary key default true check (only_row),
  starts_at timestamptz not null,
  deadline_at timestamptz not null check (deadline_at > starts_at)
);
insert into public.event_settings (starts_at, deadline_at) values ('2026-12-29 09:00+05:30', '2026-12-31 18:00+05:30');

-- Keyed by email, so staff can be named before they first sign in.
create table public.staff_roles (
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  role text not null check (role in ('admin', 'mentor', 'judge')),
  primary key (email, role)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  form_key text not null unique,                    -- leader's email as typed in the form; never changes, so a second import finds the team
  name text not null check (name = btrim(name) and char_length(name) between 1 and 60),
  track text not null check (track in ('EdTech & Smart Learning', 'HealthTech & Wellness', 'FinTech & Personal Finance', 'E-Commerce & Local Commerce',
    'Productivity & Developer Tools', 'Sustainability & Green Tech', 'Student Innovation')),
  wants_mentor boolean not null default false,
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index teams_name on public.teams (lower(name));

-- Admins only. Kept apart from teams so no policy on teams can ever expose a phone number.
create table public.team_contacts (
  team_id uuid primary key references public.teams on delete cascade,
  phone text not null default '',
  query text not null default ''
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  position int not null check (position between 0 and 3),      -- four places, 0 is the leader
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  email text not null unique check (email = lower(btrim(email)) and email like '%_@_%'),   -- one team per student
  section text not null default '',
  look jsonb not null default '{}',
  user_id uuid unique references auth.users on delete set null,
  joined_at timestamptz,
  unique (team_id, position)
);

create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.team_members on delete cascade,
  team_id uuid not null references public.teams on delete cascade,
  day int not null check (day between 1 and 3),
  work text check (work in ('code', 'design', 'research', 'slides')),
  line text check (char_length(line) between 1 and 120),
  mood text check (mood in ('on_track', 'stuck')),
  late boolean not null default false,
  excused boolean not null default false,
  excuse_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (member_id, day),
  check (excused or (work is not null and line is not null and mood is not null)),
  check (not excused or excuse_reason is not null)
);
create index check_ins_team on public.check_ins (team_id, day);

create table public.help_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  member_id uuid not null references public.team_members on delete cascade,
  day int not null,
  body text not null,
  status text not null default 'open' check (status in ('open', 'claimed', 'closed')),
  created_at timestamptz not null default now(),
  unique (member_id, day)
);
create index help_requests_team on public.help_requests (team_id);

create table public.announcements (
  id bigint generated always as identity primary key,
  body text not null check (char_length(btrim(body)) between 1 and 600),
  created_by text,
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text,
  action text not null,
  detail jsonb not null default '{}'
);

-- A private way in for a student whose college account cannot use Google sign-in. Only a fingerprint of the code is kept.
create table private.place_codes (
  member_id uuid primary key references public.team_members on delete cascade,
  code_hash bytea not null unique,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- who is asking

-- Accounts come from Google only. With passwords, someone could register a student's address before the student does.
-- The setting is for test accounts made by the database owner; nothing on the internet can set it.
create function private.google_only() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'google' and coalesce(current_setting('web_works.test_account', true), '') <> 'on'
    then raise exception 'Sign in with Google'; end if;
  return new;
end $$;
create trigger google_only before insert on auth.users for each row execute function private.google_only();

create function private.clock() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;

-- Only an address the sign-in provider has confirmed counts as an identity.
create function private.my_email() returns text language sql stable security definer set search_path = '' as $$
  select lower(btrim(u.email)) from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;
create function private.is_staff(variadic wanted text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_roles s where s.email = private.my_email() and s.role = any (wanted))
$$;
-- A student's place in a team: the one they confirmed, or one waiting for their address.
create function private.my_member() returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.team_members m
  where m.user_id = (select auth.uid()) or (m.user_id is null and m.email = private.my_email())
  order by m.user_id nulls last limit 1
$$;
create function private.my_team() returns uuid language sql stable security definer set search_path = '' as $$
  select m.team_id from public.team_members m where m.id = private.my_member()
$$;

-- ---------------------------------------------------------------- time

-- The same windows as modules/event/clock.ts; a test compares the two at every boundary.
create function private.day_state(p_day int, p_at timestamptz) returns text language sql stable security definer set search_path = '' as $$
  select case
    when p_at < w.opens then 'early'
    when p_at < w.closes then 'open'
    when p_at < w.late_until then 'late'
    else 'closed' end
  from (
    select s.starts_at + (p_day - 1) * interval '24 hours' as opens,
      case when p_day = 3 then s.deadline_at else s.starts_at + ((p_day - 1) * 24 + 15) * interval '1 hour' end as closes,
      case when p_day = 3 then s.deadline_at else s.starts_at + ((p_day - 1) * 24 + 25) * interval '1 hour' end as late_until
    from public.event_settings s
  ) w
$$;

-- ---------------------------------------------------------------- what a student may do

create function public.confirm_team() returns public.teams language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.my_member(); v_team public.teams;
begin
  if v_member is null then raise exception 'not_in_team'; end if;
  update public.team_members set user_id = auth.uid(), joined_at = coalesce(joined_at, private.clock()) where id = v_member and user_id is distinct from auth.uid();
  update public.teams set confirmed_at = coalesce(confirmed_at, private.clock()) where id = private.my_team() returning * into v_team;
  return v_team;
end $$;

create function public.check_in(p_day int, p_work text, p_line text, p_mood text) returns public.check_ins language plpgsql security definer set search_path = '' as $$
declare v_member public.team_members; v_state text; v_line text := btrim(coalesce(p_line, '')); v_row public.check_ins; v_now timestamptz := private.clock();
begin
  select * into v_member from public.team_members where user_id = auth.uid();
  if v_member.id is null then raise exception 'not_in_team'; end if;
  if p_day is null or p_day not between 1 and 3 or char_length(v_line) not between 1 and 120
    or coalesce(p_work, '') not in ('code', 'design', 'research', 'slides') or coalesce(p_mood, '') not in ('on_track', 'stuck')
    then raise exception 'bad_input'; end if;
  v_state := private.day_state(p_day, v_now);
  if v_state = 'early' then raise exception 'too_early'; elsif v_state = 'closed' then raise exception 'closed'; end if;

  insert into public.check_ins as c (member_id, team_id, day, work, line, mood, late, created_at, updated_at)
  values (v_member.id, v_member.team_id, p_day, p_work, v_line, p_mood, v_state = 'late', v_now, v_now)
  on conflict (member_id, day) do update set work = excluded.work, line = excluded.line, mood = excluded.mood, updated_at = excluded.updated_at
  returning * into v_row;

  if p_mood = 'stuck' then
    insert into public.help_requests as h (team_id, member_id, day, body, created_at) values (v_member.team_id, v_member.id, p_day, v_line, v_now)
    on conflict (member_id, day) do update set body = excluded.body, status = case when h.status = 'closed' then 'open' else h.status end;
  else
    update public.help_requests set status = 'closed' where member_id = v_member.id and day = p_day and status = 'open';
  end if;
  return v_row;
end $$;

create function public.set_card_look(p_look jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(p_look ->> 'eyes', '') not in ('round', 'sleepy', 'wink', 'loupe') or coalesce(p_look ->> 'mouth', '') not in ('dates', 'smile', 'moon')
    or coalesce(p_look ->> 'numerals', '') not in ('roman', 'arabic', 'baton') then raise exception 'bad_input'; end if;
  update public.team_members set look = jsonb_build_object('eyes', p_look -> 'eyes', 'mouth', p_look -> 'mouth', 'numerals', p_look -> 'numerals') where user_id = auth.uid();
  if not found then raise exception 'not_in_team'; end if;
end $$;

create function private.fingerprint(p_code text) returns bytea language sql immutable set search_path = '' as $$
  select sha256(convert_to(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g'), 'UTF8'))
$$;
create function public.use_code(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if private.my_email() is null then raise exception 'not_allowed'; end if;
  if private.my_member() is not null then raise exception 'already_in_team'; end if;
  delete from private.place_codes where code_hash = private.fingerprint(p_code) returning member_id into v_member;
  if v_member is null then raise exception 'bad_code'; end if;
  update public.team_members set user_id = auth.uid(), joined_at = private.clock() where id = v_member;
  perform public.confirm_team();
end $$;

-- Everything the student pages show, in one trip. Runs with the reader's own permissions.
create function public.my_desk() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'email', private.my_email(),
    'roles', (select coalesce(jsonb_agg(s.role order by s.role), '[]') from public.staff_roles s where s.email = private.my_email()),
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'team', (
      select jsonb_build_object('name', t.name, 'track', t.track, 'members', (
        select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'section', m.section, 'look', m.look, 'joined', m.user_id is not null, 'me', m.id = private.my_member(),
          'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'work', c.work, 'line', c.line, 'mood', c.mood, 'late', c.late, 'excused', c.excused) order by c.day), '[]')
            from public.check_ins c where c.member_id = m.id)) order by m.position)
        from public.team_members m where m.team_id = t.id))
      from public.teams t where t.id = private.my_team())
  )
$$;

-- ---------------------------------------------------------------- what an admin may do

create function public.admin_desk() returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('startsAt', s.starts_at, 'deadlineAt', s.deadline_at,
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'track', t.track, 'wantsMentor', t.wants_mentor, 'phone', k.phone, 'query', k.query, 'members', (
        select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'position', m.position, 'name', m.name, 'email', m.email, 'section', m.section, 'joined', m.user_id is not null,
          'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'work', c.work, 'line', c.line, 'mood', c.mood, 'late', c.late, 'excused', c.excused, 'reason', c.excuse_reason) order by c.day), '[]')
            from public.check_ins c where c.member_id = m.id)) order by m.position), '[]')
        from public.team_members m where m.team_id = t.id)) order by lower(t.name)), '[]')
      from public.teams t left join public.team_contacts k on k.team_id = t.id))
    from public.event_settings s);
end $$;

-- Ten characters from a strong random source, without 0, 1 or letters that look like them. A new code replaces the old one.
create function public.make_code(p_member uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.team_members where id = p_member) then raise exception 'bad_input'; end if;
  v_code := upper(translate(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10), '01', 'xy'));
  insert into private.place_codes (member_id, code_hash) values (p_member, private.fingerprint(v_code))
  on conflict (member_id) do update set code_hash = excluded.code_hash, created_at = now();
  insert into public.audit_log (actor, action, detail) values (private.my_email(), 'make_code', jsonb_build_object('member', p_member));
  return substr(v_code, 1, 5) || '-' || substr(v_code, 6);
end $$;

create function public.excuse_check_in(p_member uuid, p_day int, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  select team_id into v_team from public.team_members where id = p_member;
  if v_team is null or p_day is null or p_day not between 1 and 3 or char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'bad_input'; end if;
  insert into public.check_ins (member_id, team_id, day, excused, excuse_reason) values (p_member, v_team, p_day, true, btrim(p_reason))
  on conflict (member_id, day) do update set excused = true, excuse_reason = excluded.excuse_reason;
  insert into public.audit_log (actor, action, detail) values (private.my_email(), 'excuse_check_in', jsonb_build_object('member', p_member, 'day', p_day, 'reason', btrim(p_reason)));
end $$;

-- Each team stands alone: one bad row is reported and the rest are still added.
create function public.import_teams(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_key text; v_team uuid; v_taken text; v_added int := 0; v_same int := 0; v_problems jsonb := '[]'; v_message text;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or private.is_staff('admin')) then raise exception 'not_allowed'; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_key := lower(btrim(r #>> '{members,0,email}'));
      if exists (select 1 from public.teams where form_key = v_key) then v_same := v_same + 1; continue; end if;
      if jsonb_array_length(r -> 'members') not between 2 and 4 then raise exception 'A team needs 2 to 4 members'; end if;
      select string_agg(m.email || ' is already in ' || t.name, ', ') into v_taken from public.team_members m join public.teams t on t.id = m.team_id
        where m.email in (select lower(btrim(x ->> 'email')) from jsonb_array_elements(r -> 'members') x);
      if v_taken is not null then raise exception '%', v_taken; end if;
      insert into public.teams (form_key, name, track, wants_mentor) values (v_key, btrim(r ->> 'name'), r ->> 'track', coalesce((r ->> 'mentor')::boolean, false)) returning id into v_team;
      insert into public.team_contacts values (v_team, coalesce(r ->> 'phone', ''), coalesce(r ->> 'query', ''));
      insert into public.team_members (team_id, position, name, email, section)
        select v_team, (x.n - 1)::int, btrim(x.m ->> 'name'), lower(btrim(x.m ->> 'email')), coalesce(x.m ->> 'section', '') from jsonb_array_elements(r -> 'members') with ordinality x(m, n);
      v_added := v_added + 1;
    exception
      when unique_violation then v_problems := v_problems || jsonb_build_object('team', r ->> 'name', 'message', 'Another team has this name, or an email appears twice');
      when others then get stacked diagnostics v_message = message_text; v_problems := v_problems || jsonb_build_object('team', r ->> 'name', 'message', v_message);
    end;
  end loop;
  return jsonb_build_object('added', v_added, 'unchanged', v_same, 'problems', v_problems);
end $$;

-- The address is the identity, so a corrected address must be confirmed afresh by its owner.
create function private.new_address() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.email is distinct from old.email then new.user_id := null; new.joined_at := null; end if;
  return new;
end $$;
create trigger new_address before update on public.team_members for each row execute function private.new_address();

-- ---------------------------------------------------------------- the record

create function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  -- a student confirming a place or choosing a face is not an admin's change
  if coalesce(auth.role(), '') = 'authenticated' and not private.is_staff('admin') then return null; end if;
  insert into public.audit_log (actor, action, detail)
  values (coalesce(private.my_email(), auth.role(), 'database owner'), lower(tg_op) || ' ' || tg_table_name, jsonb_strip_nulls(jsonb_build_object('before', v_old, 'after', v_new)));
  return null;
end $$;
create trigger audit after insert or update or delete on public.teams for each row execute function private.audit();
create trigger audit after insert or update or delete on public.team_members for each row execute function private.audit();
create trigger audit after insert or update or delete on public.staff_roles for each row execute function private.audit();
create trigger audit after insert or update or delete on public.event_settings for each row execute function private.audit();
create trigger audit after insert or update or delete on public.announcements for each row execute function private.audit();

create function private.sign_announcement() returns trigger language plpgsql set search_path = '' as $$
begin new.created_by := private.my_email(); return new; end $$;
create trigger sign before insert on public.announcements for each row execute function private.sign_announcement();

-- ---------------------------------------------------------------- permissions: nothing by default, then exactly what is needed

revoke all on all tables in schema public from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on public.audit_log from service_role;
grant select, insert on public.audit_log to service_role;

grant select on public.event_settings to anon, authenticated;
grant select (id, body, created_at) on public.announcements to anon, authenticated;
grant select on public.teams, public.team_members, public.team_contacts, public.check_ins, public.help_requests, public.staff_roles, public.audit_log to authenticated;
grant insert (body), delete on public.announcements to authenticated;
grant update (starts_at, deadline_at) on public.event_settings to authenticated;
grant insert, delete on public.staff_roles to authenticated;
grant update (name, track, wants_mentor), delete on public.teams to authenticated;
grant insert (team_id, position, name, email, section), update (position, name, email, section, user_id), delete on public.team_members to authenticated;
grant update (phone, query) on public.team_contacts to authenticated;
grant update (status) on public.help_requests to authenticated;
grant execute on function public.confirm_team(), public.check_in(int, text, text, text), public.set_card_look(jsonb), public.excuse_check_in(uuid, int, text), public.import_teams(jsonb),
  public.my_desk(), public.admin_desk(), public.make_code(uuid), public.use_code(text) to authenticated, service_role;

alter table public.event_settings enable row level security;
alter table public.staff_roles enable row level security;
alter table public.teams enable row level security;
alter table public.team_contacts enable row level security;
alter table public.team_members enable row level security;
alter table public.check_ins enable row level security;
alter table public.help_requests enable row level security;
alter table public.announcements enable row level security;
alter table public.audit_log enable row level security;

-- (select f()) makes Postgres call the function once per query instead of once per row
create policy "anyone reads the settings" on public.event_settings for select to anon, authenticated using (true);
create policy "admins change the settings" on public.event_settings for update to authenticated using ((select private.is_staff('admin')));
create policy "staff see their own role, admins see all" on public.staff_roles for select to authenticated using (email = (select private.my_email()) or (select private.is_staff('admin')));
create policy "admins add roles" on public.staff_roles for insert to authenticated with check ((select private.is_staff('admin')));
create policy "admins remove roles" on public.staff_roles for delete to authenticated using ((select private.is_staff('admin')) and not (email = (select private.my_email()) and role = 'admin'));
create policy "own team, or staff" on public.teams for select to authenticated using (id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));
create policy "admins correct teams" on public.teams for update to authenticated using ((select private.is_staff('admin')));
create policy "admins remove teams" on public.teams for delete to authenticated using ((select private.is_staff('admin')));
create policy "admins read contacts" on public.team_contacts for select to authenticated using ((select private.is_staff('admin')));
create policy "admins correct contacts" on public.team_contacts for update to authenticated using ((select private.is_staff('admin')));
create policy "own team, or staff" on public.team_members for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));
create policy "admins add members" on public.team_members for insert to authenticated with check ((select private.is_staff('admin')));
create policy "admins correct members" on public.team_members for update to authenticated using ((select private.is_staff('admin')));
create policy "admins remove members" on public.team_members for delete to authenticated using ((select private.is_staff('admin')));
create policy "own team, or staff" on public.check_ins for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));
create policy "own team, or staff" on public.help_requests for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));
create policy "staff answer requests" on public.help_requests for update to authenticated using ((select private.is_staff('admin', 'mentor')));
create policy "anyone reads announcements" on public.announcements for select to anon, authenticated using (true);
create policy "admins announce" on public.announcements for insert to authenticated with check ((select private.is_staff('admin')));
create policy "admins withdraw announcements" on public.announcements for delete to authenticated using ((select private.is_staff('admin')));
create policy "admins read the record" on public.audit_log for select to authenticated using ((select private.is_staff('admin')));

-- ---------------------------------------------------------------- live updates for the admin desk

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.check_ins, public.team_members, public.teams;
  end if;
end $$;
