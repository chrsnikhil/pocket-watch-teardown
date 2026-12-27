-- Web Works, milestone 2: team codes instead of Google, projects, mentors, problem statements.

-- ---------------------------------------------------------------- accounts
-- A student's account is made with the team's code, an organiser's with an invitation. Nobody can sign up by themselves.
-- raw_app_meta_data cannot be set through the public sign-up address, so it proves that one of the functions below made the account.

drop trigger google_only on auth.users;
drop function private.google_only();
create function private.our_accounts_only() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'web_works', '') not in ('student', 'staff') then raise exception 'Accounts are made with a team code or an invitation'; end if;
  return new;
end $$;
create trigger our_accounts_only before insert on auth.users for each row execute function private.our_accounts_only();

-- Written straight to the sign-in tables so that taking a place and getting an account happen together or not at all.
create function private.make_account(p_email text, p_password text, p_kind text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', p_email, private.hash_password(p_password), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'web_works', p_kind), '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email', jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true), now(), now(), now());
  return v_id;
end $$;
create function private.hash_password(p_password text) returns text language plpgsql set search_path = '' as $$
begin
  if char_length(coalesce(p_password, '')) < 8 or octet_length(p_password) > 72 then raise exception 'weak_password'; end if;   -- bcrypt reads 72 bytes
  return extensions.crypt(p_password, extensions.gen_salt('bf', 10));
end $$;

-- Letters and digits that cannot be mistaken for one another. Eight of them give 850 thousand million codes.
create function private.new_code(p_length int default 8) returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('23456789ABCDEFGHJKMNPQRSTUVWXYZ', 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 31, 1), '') from generate_series(1, p_length)
$$;
create function private.tidy_code(p_code text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g')
$$;

-- ---------------------------------------------------------------- teams: a number everyone may see, a code only the team may

alter table public.teams add column number int unique, add column deadline_at timestamptz;      -- deadline_at only when this team was given more time
update public.teams t set number = n.n from (select id, row_number() over (order by created_at, name) n from public.teams) n where n.id = t.id;
alter table public.teams alter column number set not null;
alter table public.team_contacts add column code text not null unique default private.new_code(), add column code_sent_at timestamptz;

drop function public.use_code(text), public.make_code(uuid), public.confirm_team();
drop table private.place_codes;
drop trigger new_address on public.team_members;
drop function private.new_address();

create or replace function private.my_member() returns uuid language sql stable security definer set search_path = '' as $$
  select m.id from public.team_members m where m.user_id = (select auth.uid())
$$;
create function private.my_code() returns text language sql stable security definer set search_path = '' as $$
  select k.code from public.team_contacts k where k.team_id = private.my_team()
$$;

create function public.open_team(p_code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select jsonb_build_object('number', t.number, 'name', t.name, 'track', t.track, 'members',
      (select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'joined', m.user_id is not null) order by m.position) from public.team_members m where m.team_id = t.id))
    into v from public.teams t join public.team_contacts k on k.team_id = t.id where k.code = private.tidy_code(p_code);
  if v is null then raise exception 'bad_code'; end if;
  return v;
end $$;

-- The first visit: take your place and choose a password. After this the place opens only with that password.
create function public.join_team(p_code text, p_member uuid, p_password text) returns void language plpgsql security definer set search_path = '' as $$
declare v public.team_members;
begin
  select m.* into v from public.team_members m join public.team_contacts k on k.team_id = m.team_id
    where m.id = p_member and k.code = private.tidy_code(p_code) for update of m;
  if v.id is null then raise exception 'bad_code'; end if;
  if v.user_id is not null then raise exception 'taken'; end if;
  update public.team_members set user_id = private.make_account(p_member || '@students.web-works.invalid', p_password, 'student'), joined_at = private.clock() where id = p_member;
  update public.teams set confirmed_at = coalesce(confirmed_at, private.clock()) where id = v.team_id;
end $$;

-- An account goes when its place goes.
create function private.close_account() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from auth.users where id = old.user_id; return null; end $$;
create trigger close_account after delete on public.team_members for each row when (old.user_id is not null) execute function private.close_account();

create function public.reset_sign_in(p_member uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_name text;
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  select user_id, name into v_user, v_name from public.team_members where id = p_member;
  if v_user is null then raise exception 'bad_input'; end if;
  update public.team_members set user_id = null, joined_at = null where id = p_member;
  delete from auth.users where id = v_user;
  insert into public.audit_log (actor, action, detail) values (private.my_email(), 'reset_sign_in', jsonb_build_object('name', v_name));
end $$;
create function public.new_team_code(p_team uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  update public.team_contacts set code = private.new_code(), code_sent_at = null where team_id = p_team returning code into v_code;
  if v_code is null then raise exception 'bad_input'; end if;
  insert into public.audit_log (actor, action, detail) select private.my_email(), 'new_team_code', jsonb_build_object('name', name) from public.teams where id = p_team;
  return v_code;
end $$;

-- ---------------------------------------------------------------- organisers: invited, never signed up

alter table public.staff_roles add column name text not null default '' check (char_length(name) <= 80);
create table private.staff_invites (email text primary key, code_hash bytea not null unique, created_at timestamptz not null default now());

create or replace function private.is_staff(variadic wanted text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u join public.staff_roles s on s.email = lower(btrim(u.email))
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null and u.raw_app_meta_data ->> 'web_works' = 'staff' and s.role = any (wanted))
$$;
-- The database owner calls this one for the first admin. It returns the invitation code, of which only a fingerprint is kept.
create function private.invite(p_email text, p_name text, p_role text) returns text language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(btrim(p_email)); v_code text := private.new_code(12);
begin
  insert into public.staff_roles (email, name, role) values (v_email, btrim(coalesce(p_name, '')), p_role) on conflict (email, role) do update set name = excluded.name;
  insert into private.staff_invites (email, code_hash) values (v_email, private.fingerprint(v_code))
  on conflict (email) do update set code_hash = excluded.code_hash, created_at = now();
  return substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4) || '-' || substr(v_code, 9);
end $$;
create function public.invite_organiser(p_email text, p_name text, p_role text) returns text language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  return private.invite(p_email, p_name, p_role);
end $$;
-- Works once, for seven days. A second invitation to the same person sets a new password and signs their devices out.
create function public.accept_invite(p_code text, p_password text) returns text language plpgsql security definer set search_path = '' as $$
declare v_email text; v_user uuid;
begin
  delete from private.staff_invites where code_hash = private.fingerprint(p_code) and created_at > now() - interval '7 days' returning email into v_email;
  if v_email is null then raise exception 'bad_code'; end if;
  if char_length(coalesce(p_password, '')) < 10 then raise exception 'weak_password'; end if;
  select id into v_user from auth.users where email = v_email;
  if v_user is null then perform private.make_account(v_email, p_password, 'staff');
  else
    update auth.users set encrypted_password = private.hash_password(p_password), updated_at = now() where id = v_user;
    delete from auth.sessions where user_id = v_user;
  end if;
  return v_email;
end $$;
create function public.who_am_i() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('email', private.my_email(), 'name', (select max(s.name) from public.staff_roles s where s.email = private.my_email()),
    'roles', case when private.is_staff('admin', 'mentor', 'judge') then (select jsonb_agg(s.role order by s.role) from public.staff_roles s where s.email = private.my_email()) else '[]' end)
$$;

-- ---------------------------------------------------------------- the problem each track is asked to solve

create table public.track_briefs (
  track text primary key,
  body text not null default '' check (char_length(body) <= 4000)
);
insert into public.track_briefs (track) values ('EdTech & Smart Learning'), ('HealthTech & Wellness'), ('FinTech & Personal Finance'), ('E-Commerce & Local Commerce'),
  ('Productivity & Developer Tools'), ('Sustainability & Green Tech'), ('Student Innovation');

-- ---------------------------------------------------------------- projects

create table public.projects (                       -- what the team is working on now
  team_id uuid primary key references public.teams on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  pitch text not null default '' check (char_length(pitch) <= 160),
  problem text not null default '' check (char_length(problem) <= 1500),
  live_url text not null default '' check (live_url = '' or (char_length(live_url) <= 300 and live_url ~ '^https?://[^\s"<>]+\.[^\s"<>]+$')),
  repo_url text not null default '' check (repo_url = '' or (char_length(repo_url) <= 300 and repo_url ~ '^https://(github|gitlab)\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$')),
  video_url text not null default '' check (video_url = '' or (char_length(video_url) <= 300 and video_url ~ '^https?://[^\s"<>]+\.[^\s"<>]+$')),
  slides jsonb, zip jsonb,                            -- {path, name, size}
  updated_at timestamptz not null default now()
);
create table public.submissions (                    -- every version handed in, never changed; the newest one counts
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams on delete cascade,
  version int not null,
  by_name text not null,
  project jsonb not null,
  created_at timestamptz not null default now(),
  unique (team_id, version)
);

create function private.deadline(p_team uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select coalesce((select t.deadline_at from public.teams t where t.id = p_team), (select s.deadline_at from public.event_settings s))
$$;
create function private.project_state(p_team uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when private.clock() < s.starts_at then 'early' when private.clock() < private.deadline(p_team) then 'open' else 'closed' end from public.event_settings s
$$;

-- Changes only the fields it is given, so two teammates can fill in different parts at the same time.
create function private.write_project(p_team uuid, p jsonb) returns public.projects language plpgsql security definer set search_path = '' as $$
declare v public.projects; k text; f jsonb; v_size bigint;
begin
  if jsonb_typeof(p) <> 'object' or exists (select 1 from jsonb_object_keys(p) x where x not in ('name', 'pitch', 'problem', 'live_url', 'repo_url', 'video_url', 'slides', 'zip')) then raise exception 'bad_input'; end if;
  insert into public.projects (team_id) values (p_team) on conflict do nothing;
  select * into v from public.projects where team_id = p_team for update;
  foreach k in array array['slides', 'zip'] loop
    if not p ? k then continue; end if;
    f := nullif(p -> k, 'null');
    if f is not null then
      select (o.metadata ->> 'size')::bigint into v_size from storage.objects o where o.bucket_id = 'projects' and o.name = f ->> 'path' and o.name like p_team || '/' || k || '/%';
      if v_size is null or v_size > (case k when 'slides' then 5242880 else 10485760 end) then raise exception 'bad_file'; end if;
      f := jsonb_build_object('path', f ->> 'path', 'name', left(coalesce(f ->> 'name', k), 120), 'size', v_size);
    end if;
    if k = 'slides' then v.slides := f; else v.zip := f; end if;
  end loop;
  update public.projects set slides = v.slides, zip = v.zip, updated_at = private.clock(),
    name = btrim(coalesce(p ->> 'name', name)), pitch = btrim(coalesce(p ->> 'pitch', pitch)), problem = btrim(coalesce(p ->> 'problem', problem)),
    live_url = btrim(coalesce(p ->> 'live_url', live_url)), repo_url = btrim(coalesce(p ->> 'repo_url', repo_url)), video_url = btrim(coalesce(p ->> 'video_url', video_url))
  where team_id = p_team returning * into v;
  return v;
end $$;
create function private.hand_in(p_team uuid, p_by text) returns public.submissions language plpgsql security definer set search_path = '' as $$
declare v public.projects; r public.submissions;
begin
  select * into v from public.projects where team_id = p_team for update;
  if v.team_id is null or '' in (v.name, v.pitch, v.problem, v.live_url, v.repo_url) or v.slides is null or v.zip is null then raise exception 'incomplete'; end if;
  insert into public.submissions (team_id, version, by_name, project, created_at)
  values (p_team, 1 + (select coalesce(max(s.version), 0) from public.submissions s where s.team_id = p_team), p_by, to_jsonb(v) - 'team_id' - 'updated_at', private.clock()) returning * into r;
  return r;
end $$;

create function private.may_work() returns void language plpgsql stable security definer set search_path = '' as $$
declare v_state text := private.project_state(private.my_team());
begin
  if private.my_member() is null then raise exception 'not_in_team'; end if;
  if v_state = 'early' then raise exception 'too_early'; elsif v_state = 'closed' then raise exception 'closed'; end if;
end $$;
create function public.save_project(p jsonb) returns public.projects language plpgsql security definer set search_path = '' as $$
begin perform private.may_work(); return private.write_project(private.my_team(), p); end $$;
create function public.submit_project() returns public.submissions language plpgsql security definer set search_path = '' as $$
begin perform private.may_work(); return private.hand_in(private.my_team(), (select name from public.team_members where id = private.my_member())); end $$;

-- An organiser may do both for any team at any time. It is recorded.
create function public.admin_save_project(p_team uuid, p jsonb) returns public.projects language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  insert into public.audit_log (actor, action, detail) select private.my_email(), 'save_project', jsonb_build_object('name', name, 'changed', p) from public.teams where id = p_team;
  if not found then raise exception 'bad_input'; end if;
  return private.write_project(p_team, p);
end $$;
create function public.admin_submit_project(p_team uuid) returns public.submissions language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  insert into public.audit_log (actor, action, detail) select private.my_email(), 'submit_project', jsonb_build_object('name', name) from public.teams where id = p_team;
  return private.hand_in(p_team, 'an organiser');
end $$;

-- ---------------------------------------------------------------- project files: private, straight from the browser to storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('projects', 'projects', false, 10485760,
  array['application/pdf', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip']);

create function private.may_store(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_name ~ '^[0-9a-f-]{36}/(slides/[0-9a-f-]{36}\.(pdf|ppt|pptx)|zip/[0-9a-f-]{36}\.zip)$'
    and (private.is_staff('admin') or (split_part(p_name, '/', 1) = private.my_team()::text and private.project_state(private.my_team()) = 'open'))
    and (select count(*) from storage.objects o where o.bucket_id = 'projects' and o.name like split_part(p_name, '/', 1) || '/%') < 10      -- one team cannot fill the shared space
$$;
create function private.file_in_use(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects p where p_name in (p.slides ->> 'path', p.zip ->> 'path'))
    or exists (select 1 from (select distinct on (s.team_id) s.project from public.submissions s where s.team_id::text = split_part(p_name, '/', 1) order by s.team_id, s.version desc) l
      where p_name in (l.project -> 'slides' ->> 'path', l.project -> 'zip' ->> 'path'))
$$;
create policy "teams add project files" on storage.objects for insert to authenticated with check (bucket_id = 'projects' and private.may_store(name));
create policy "teams and organisers open project files" on storage.objects for select to authenticated
  using (bucket_id = 'projects' and (split_part(name, '/', 1) = (select private.my_team())::text or (select private.is_staff('admin', 'mentor'))));
create policy "replaced project files are removed" on storage.objects for delete to authenticated
  using (bucket_id = 'projects' and ((select private.is_staff('admin')) or (split_part(name, '/', 1) = (select private.my_team())::text and not private.file_in_use(name))));

-- ---------------------------------------------------------------- help from mentors

alter table public.help_requests
  add column source text not null default 'check_in' check (source in ('check_in', 'asked')),
  add column claimed_by text, add column claimed_name text, add column claimed_at timestamptz, add column answer text not null default '' check (char_length(answer) <= 1000), add column closed_at timestamptz,
  add check (char_length(body) between 1 and 500), drop constraint help_requests_member_id_day_key;
create unique index help_from_check_in on public.help_requests (member_id, day) where source = 'check_in';
drop policy "staff answer requests" on public.help_requests;

create or replace function public.check_in(p_day int, p_work text, p_line text, p_mood text) returns public.check_ins language plpgsql security definer set search_path = '' as $$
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
    on conflict (member_id, day) where source = 'check_in' do update set body = excluded.body, status = case when h.status = 'closed' then 'open' else h.status end;
  else
    update public.help_requests set status = 'closed', closed_at = v_now where member_id = v_member.id and day = p_day and source = 'check_in' and status = 'open';
  end if;
  return v_row;
end $$;

create function public.ask_for_help(p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare v_member uuid := private.my_member(); v_team uuid := private.my_team(); v_day int;
begin
  if v_member is null then raise exception 'not_in_team'; end if;
  if char_length(btrim(coalesce(p_body, ''))) not between 5 and 500 then raise exception 'bad_input'; end if;
  if (select count(*) from public.help_requests where team_id = v_team and source = 'asked' and status <> 'closed') >= 3 then raise exception 'too_many'; end if;
  select greatest(1, least(3, 1 + floor(extract(epoch from private.clock() - starts_at) / 86400)::int)) into v_day from public.event_settings;
  insert into public.help_requests (team_id, member_id, day, body, source, created_at) values (v_team, v_member, v_day, btrim(p_body), 'asked', private.clock());
end $$;
create function public.close_help(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.help_requests set status = 'closed', closed_at = private.clock() where id = p_id and team_id = private.my_team() and status <> 'closed';
  if not found then raise exception 'bad_input'; end if;
end $$;
create function public.claim_help(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  update public.help_requests set status = 'claimed', claimed_by = private.my_email(), claimed_at = private.clock(),
    claimed_name = (select coalesce(nullif(max(s.name), ''), 'A mentor') from public.staff_roles s where s.email = private.my_email())
  where id = p_id and status = 'open';
  if not found then raise exception 'already_taken'; end if;            -- two mentors tapping together: the first one gets it
end $$;
create function public.release_help(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.help_requests set status = 'open', claimed_by = null, claimed_name = null, claimed_at = null
  where id = p_id and status = 'claimed' and (private.is_staff('admin') or (private.is_staff('mentor') and claimed_by = private.my_email()));
  if not found then raise exception 'not_allowed'; end if;
end $$;
create function public.answer_help(p_id uuid, p_answer text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.help_requests set status = 'closed', closed_at = private.clock(), answer = btrim(coalesce(p_answer, ''))
  where id = p_id and status = 'claimed' and (private.is_staff('admin') or (private.is_staff('mentor') and claimed_by = private.my_email()));
  if not found then raise exception 'not_allowed'; end if;
end $$;

-- A mentor sees a phone number only for a request they have taken.
create function public.mentor_desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'status', h.status, 'body', h.body, 'day', h.day, 'createdAt', h.created_at, 'closedAt', h.closed_at, 'answer', h.answer,
      'by', m.name, 'claimedName', h.claimed_name, 'mine', coalesce(h.claimed_by = private.my_email(), false),
      'team', jsonb_build_object('number', t.number, 'name', t.name, 'track', t.track, 'project', coalesce(p.name, ''), 'live', coalesce(p.live_url, ''), 'repo', coalesce(p.repo_url, '')),
      'phone', case when h.status = 'claimed' and (h.claimed_by = private.my_email() or private.is_staff('admin')) then nullif(k.phone, '') end,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'name', cm.name, 'line', c.line) order by c.day desc, cm.position), '[]')
        from public.check_ins c join public.team_members cm on cm.id = c.member_id where c.team_id = t.id and c.line is not null))
      order by h.status = 'closed', case when h.status = 'closed' then -extract(epoch from h.closed_at) else extract(epoch from h.created_at) end), '[]')
    from (select * from public.help_requests x where x.status <> 'closed' or x.closed_at > private.clock() - interval '1 day') h
    join public.team_members m on m.id = h.member_id join public.teams t on t.id = h.team_id
    left join public.projects p on p.team_id = t.id left join public.team_contacts k on k.team_id = t.id);
end $$;

-- ---------------------------------------------------------------- what the pages read

create or replace function public.my_desk() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'startsAt', s.starts_at, 'deadlineAt', private.deadline(private.my_team()),
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'team', (
      select jsonb_build_object('id', t.id, 'number', t.number, 'code', private.my_code(), 'name', t.name, 'track', t.track, 'projectState', private.project_state(t.id),
        'brief', coalesce((select b.body from public.track_briefs b where b.track = t.track), ''),
        'project', (select to_jsonb(p) - 'team_id' from public.projects p where p.team_id = t.id),
        'submission', (select jsonb_build_object('version', x.version, 'by', x.by_name, 'at', x.created_at, 'project', x.project) from public.submissions x where x.team_id = t.id order by x.version desc limit 1),
        'help', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'body', h.body, 'status', h.status, 'mentor', h.claimed_name, 'answer', h.answer, 'at', h.created_at) order by h.created_at desc), '[]')
          from public.help_requests h where h.team_id = t.id),
        'members', (
          select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'section', m.section, 'look', m.look, 'joined', m.user_id is not null, 'me', m.id = private.my_member(),
            'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'work', c.work, 'line', c.line, 'mood', c.mood, 'late', c.late, 'excused', c.excused) order by c.day), '[]')
              from public.check_ins c where c.member_id = m.id)) order by m.position)
          from public.team_members m where m.team_id = t.id))
      from public.teams t where t.id = private.my_team())
  ) from public.event_settings s
$$;

create or replace function public.admin_desk() returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('startsAt', s.starts_at, 'deadlineAt', s.deadline_at,
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'name', t.name, 'track', t.track, 'wantsMentor', t.wants_mentor, 'deadlineAt', t.deadline_at,
        'phone', k.phone, 'query', k.query, 'code', k.code, 'codeSentAt', k.code_sent_at,
        'project', (select to_jsonb(p) - 'team_id' from public.projects p where p.team_id = t.id),
        'submissions', (select coalesce(jsonb_agg(jsonb_build_object('version', x.version, 'by', x.by_name, 'at', x.created_at, 'project', x.project) order by x.version desc), '[]') from public.submissions x where x.team_id = t.id),
        'members', (
          select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'position', m.position, 'name', m.name, 'email', m.email, 'section', m.section, 'joined', m.user_id is not null,
            'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'work', c.work, 'line', c.line, 'mood', c.mood, 'late', c.late, 'excused', c.excused, 'reason', c.excuse_reason) order by c.day), '[]')
              from public.check_ins c where c.member_id = m.id)) order by m.position), '[]')
          from public.team_members m where m.team_id = t.id)) order by t.number), '[]')
      from public.teams t left join public.team_contacts k on k.team_id = t.id))
    from public.event_settings s);
end $$;

create or replace function public.import_teams(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_key text; v_team uuid; v_taken text; v_added int := 0; v_same int := 0; v_problems jsonb := '[]'; v_message text;
begin
  if not (coalesce(auth.role(), '') = 'service_role' or private.is_staff('admin')) then raise exception 'not_allowed'; end if;
  perform pg_advisory_xact_lock(6497);                                   -- two imports at once would hand out the same number
  for r in select value from jsonb_array_elements(p_rows) loop
    begin
      v_key := lower(btrim(r #>> '{members,0,email}'));
      if exists (select 1 from public.teams where form_key = v_key) then v_same := v_same + 1; continue; end if;
      if jsonb_array_length(r -> 'members') not between 2 and 4 then raise exception 'A team needs 2 to 4 members'; end if;
      select string_agg(m.email || ' is already in ' || t.name, ', ') into v_taken from public.team_members m join public.teams t on t.id = m.team_id
        where m.email in (select lower(btrim(x ->> 'email')) from jsonb_array_elements(r -> 'members') x);
      if v_taken is not null then raise exception '%', v_taken; end if;
      insert into public.teams (form_key, number, name, track, wants_mentor)
        values (v_key, 1 + (select coalesce(max(number), 0) from public.teams), btrim(r ->> 'name'), r ->> 'track', coalesce((r ->> 'mentor')::boolean, false)) returning id into v_team;
      insert into public.team_contacts (team_id, phone, query) values (v_team, coalesce(r ->> 'phone', ''), coalesce(r ->> 'query', ''));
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

-- ---------------------------------------------------------------- the record

create or replace function private.audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end; v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  -- a student taking a place or choosing a face is not an organiser's change
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not private.is_staff('admin') then return null; end if;
  insert into public.audit_log (actor, action, detail)
  values (coalesce(private.my_email(), auth.role(), 'database owner'), lower(tg_op) || ' ' || tg_table_name, jsonb_strip_nulls(jsonb_build_object('before', v_old, 'after', v_new)));
  return null;
end $$;
create trigger audit after update on public.track_briefs for each row execute function private.audit();

-- ---------------------------------------------------------------- who may touch what
-- New tables and functions are open to everyone by default on Supabase, so everything is closed first and opened by name.

revoke all on public.track_briefs, public.projects, public.submissions from public, anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on function private.make_account(text, text, text), private.hash_password(text), private.invite(text, text, text), private.write_project(uuid, jsonb), private.hand_in(uuid, text) from public, anon, authenticated;

grant select on public.track_briefs, public.projects, public.submissions to authenticated;
grant update (body) on public.track_briefs to authenticated;
grant update (deadline_at) on public.teams to authenticated;
grant update (code_sent_at) on public.team_contacts to authenticated;
revoke insert, update on public.staff_roles from authenticated;
revoke update (user_id) on public.team_members from authenticated;
revoke update (status) on public.help_requests from authenticated;

grant execute on function public.open_team(text), public.join_team(text, uuid, text), public.accept_invite(text, text) to anon, authenticated;
grant execute on function public.check_in(int, text, text, text), public.set_card_look(jsonb), public.my_desk(), public.save_project(jsonb), public.submit_project(), public.ask_for_help(text), public.close_help(uuid),
  public.who_am_i(), public.claim_help(uuid), public.release_help(uuid), public.answer_help(uuid, text), public.mentor_desk(),
  public.admin_desk(), public.excuse_check_in(uuid, int, text), public.reset_sign_in(uuid), public.new_team_code(uuid), public.invite_organiser(text, text, text),
  public.admin_save_project(uuid, jsonb), public.admin_submit_project(uuid) to authenticated;
grant execute on function public.import_teams(jsonb) to authenticated, service_role;

alter table public.track_briefs enable row level security;
alter table public.projects enable row level security;
alter table public.submissions enable row level security;
drop policy "admins add roles" on public.staff_roles;
create policy "own track once it has started, or organisers" on public.track_briefs for select to authenticated
  using ((select private.is_staff('admin', 'mentor')) or (track = (select t.track from public.teams t where t.id = (select private.my_team())) and (select private.project_state(private.my_team())) <> 'early'));
create policy "admins write the problems" on public.track_briefs for update to authenticated using ((select private.is_staff('admin')));
create policy "own team, or staff" on public.projects for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));
create policy "own team, or staff" on public.submissions for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.help_requests, public.projects, public.submissions;
  end if;
end $$;
