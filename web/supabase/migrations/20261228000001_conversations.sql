-- Web Works, milestone 3: a question to a mentor is a conversation until it is solved, and a mentor can look after a team.

-- ---------------------------------------------------------------- questions that go back and forth

alter table public.help_requests
  add column waiting_since timestamptz not null default now(),             -- starts afresh when a team asks again
  add column closed_by text check (closed_by in ('team', 'mentor'));
update public.help_requests set waiting_since = created_at,
  closed_by = case when status = 'closed' then case when answer = '' then 'team' else 'mentor' end end;

create table public.help_messages (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.help_requests on delete cascade,
  from_mentor boolean not null,
  by_name text not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index help_messages_request on public.help_messages (request_id, id);
insert into public.help_messages (request_id, from_mentor, by_name, body, created_at)
  select id, true, coalesce(claimed_name, 'A mentor'), answer, coalesce(closed_at, now()) from public.help_requests where answer <> '';
drop function public.answer_help(uuid, text);
alter table public.help_requests drop column answer;

-- ---------------------------------------------------------------- a mentor who looks after a team

create table public.team_mentors (
  team_id uuid primary key references public.teams on delete cascade,      -- one mentor a team
  email text not null,
  name text not null,
  since timestamptz not null default now()
);

create function private.my_staff_name() returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(max(s.name), ''), 'A mentor') from public.staff_roles s where s.email = private.my_email()
$$;
create function public.look_after(p_team uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  if p_on then
    insert into public.team_mentors (team_id, email, name) values (p_team, private.my_email(), private.my_staff_name()) on conflict do nothing;
    if not found then raise exception 'already_taken'; end if;             -- two mentors tapping together: the first one gets the team
  else
    delete from public.team_mentors where team_id = p_team and (email = private.my_email() or private.is_staff('admin'));
    if not found then raise exception 'not_allowed'; end if;
  end if;
end $$;

-- A mentor who is removed leaves nobody waiting: their questions go back in the list and their teams are free again.
create function private.free_teams() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.staff_roles s where s.email = old.email and s.role in ('admin', 'mentor')) then return null; end if;
  update public.help_requests set status = 'open', claimed_by = null, claimed_name = null, claimed_at = null where claimed_by = old.email and status = 'claimed';
  delete from public.team_mentors where email = old.email;
  return null;
end $$;
create trigger free_teams after delete on public.staff_roles for each row execute function private.free_teams();

-- ---------------------------------------------------------------- writing

create function private.write_help(p_request uuid, p_from_mentor boolean, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) not between 1 and 1000 then raise exception 'bad_input'; end if;
  if (select count(*) from public.help_messages where request_id = p_request) >= 100 then raise exception 'too_long'; end if;
  insert into public.help_messages (request_id, from_mentor, by_name, body, created_at) values (p_request, p_from_mentor,
    case when p_from_mentor then private.my_staff_name() else (select m.name from public.team_members m where m.id = private.my_member()) end, v_body, private.clock());
end $$;
-- The question, locked, if this person may write in it: its own team, the mentor who took it, or an admin.
create function private.open_help(p_id uuid) returns public.help_requests language plpgsql security definer set search_path = '' as $$
declare h public.help_requests;
begin
  select * into h from public.help_requests where id = p_id for update;
  if h.id is null or not (coalesce(h.team_id = private.my_team(), false) or private.is_staff('admin') or (private.is_staff('mentor') and coalesce(h.claimed_by = private.my_email(), false)))
    then raise exception 'not_allowed'; end if;
  if h.status = 'closed' then raise exception 'finished'; end if;
  return h;
end $$;
create function private.may_ask() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if private.my_member() is null then raise exception 'not_in_team'; end if;
  if (select count(*) from public.help_requests where team_id = private.my_team() and source = 'asked' and status <> 'closed') >= 3 then raise exception 'too_many'; end if;
end $$;

create or replace function public.ask_for_help(p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare v_day int; v_now timestamptz := private.clock();
begin
  perform private.may_ask();
  if char_length(btrim(coalesce(p_body, ''))) not between 5 and 500 then raise exception 'bad_input'; end if;
  select greatest(1, least(3, 1 + floor(extract(epoch from v_now - starts_at) / 86400)::int)) into v_day from public.event_settings;
  insert into public.help_requests (team_id, member_id, day, body, source, created_at, waiting_since) values (private.my_team(), private.my_member(), v_day, btrim(p_body), 'asked', v_now, v_now);
end $$;
create function public.say_in_help(p_id uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare h public.help_requests := private.open_help(p_id);
begin
  perform private.write_help(h.id, not coalesce(h.team_id = private.my_team(), false), p_body);
end $$;
-- Still stuck after it was finished. It goes back in the list with everything that was said, and any mentor can take it.
create function public.ask_again(p_id uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.may_ask();
  update public.help_requests set status = 'open', waiting_since = private.clock(), closed_at = null, closed_by = null where id = p_id and team_id = private.my_team() and status = 'closed';
  if not found then raise exception 'not_allowed'; end if;
  perform private.write_help(p_id, false, p_body);
end $$;
create or replace function public.close_help(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.help_requests set status = 'closed', closed_at = private.clock(), closed_by = 'team' where id = p_id and team_id = private.my_team() and status <> 'closed';
  if not found then raise exception 'bad_input'; end if;
end $$;
create or replace function public.claim_help(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  update public.help_requests set status = 'claimed', claimed_by = private.my_email(), claimed_at = private.clock(), claimed_name = private.my_staff_name() where id = p_id and status = 'open';
  if not found then raise exception 'already_taken'; end if;               -- two mentors tapping together: the first one gets it
end $$;
-- The last words may come with it, so that they arrive together or not at all.
create function public.finish_help(p_id uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare h public.help_requests := private.open_help(p_id);
begin
  if h.status <> 'claimed' or not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  if btrim(coalesce(p_body, '')) <> '' then perform private.write_help(h.id, true, p_body); end if;
  update public.help_requests set status = 'closed', closed_at = private.clock(), closed_by = 'mentor' where id = h.id;
end $$;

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
    insert into public.help_requests as h (team_id, member_id, day, body, created_at, waiting_since) values (v_member.team_id, v_member.id, p_day, v_line, v_now, v_now)
    on conflict (member_id, day) where source = 'check_in' do update set body = excluded.body, closed_at = null, closed_by = null,
      status = case when h.status = 'closed' then 'open' else h.status end, waiting_since = case when h.status = 'closed' then excluded.waiting_since else h.waiting_since end;
  else
    update public.help_requests set status = 'closed', closed_at = v_now, closed_by = 'team' where member_id = v_member.id and day = p_day and source = 'check_in' and status = 'open';
  end if;
  return v_row;
end $$;

-- ---------------------------------------------------------------- invitations: whose it is, before a password is chosen

create function public.open_invite(p_code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select jsonb_build_object('email', i.email, 'known', exists (select 1 from auth.users u where u.email = i.email),
      'name', (select max(s.name) from public.staff_roles s where s.email = i.email), 'roles', (select jsonb_agg(s.role order by s.role) from public.staff_roles s where s.email = i.email))
    into v from private.staff_invites i where i.code_hash = private.fingerprint(p_code) and i.created_at > now() - interval '7 days';
  if v is null then raise exception 'bad_code'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- what the pages read

create function private.help_talk(p_request uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'mentor', x.from_mentor, 'by', x.by_name, 'body', x.body, 'at', x.created_at) order by x.id), '[]') from public.help_messages x where x.request_id = p_request
$$;

-- Questions still open or finished within a day, and the teams that belong to them, asked for a mentor in the form, or have one.
-- A mentor sees the phone number only of a team they are helping or look after.
drop function public.mentor_desk();
create function public.mentor_desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me text := private.my_email(); v_admin boolean := private.is_staff('admin');
begin
  if not private.is_staff('admin', 'mentor') then raise exception 'not_allowed'; end if;
  return (with questions as (
      select * from public.help_requests x where x.status <> 'closed' or x.closed_at > private.clock() - interval '1 day'
    )
    select jsonb_build_object(
      'now', private.clock(), 'startsAt', (select s.starts_at from public.event_settings s),
      'briefs', (select coalesce(jsonb_object_agg(b.track, b.body), '{}') from public.track_briefs b where b.body <> ''),
      'questions', (
        select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'team', h.team_id, 'status', h.status, 'body', h.body, 'by', m.name, 'askedAt', h.created_at, 'since', h.waiting_since,
          'closedAt', h.closed_at, 'closedBy', h.closed_by, 'mentor', h.claimed_name, 'mine', coalesce(h.claimed_by = v_me, false), 'messages', private.help_talk(h.id)) order by h.waiting_since), '[]')
        from questions h join public.team_members m on m.id = h.member_id),
      'teams', (
        select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'name', t.name, 'track', t.track, 'asked', t.wants_mentor,
          'project', coalesce(p.name, ''), 'pitch', coalesce(p.pitch, ''), 'live', coalesce(p.live_url, ''), 'repo', coalesce(p.repo_url, ''),
          'handedIn', exists (select 1 from public.submissions s where s.team_id = t.id), 'mentor', a.name, 'mine', coalesce(a.email = v_me, false),
          'phone', case when v_admin or a.email = v_me or exists (select 1 from questions q where q.team_id = t.id and q.status = 'claimed' and q.claimed_by = v_me) then nullif(k.phone, '') end,
          'members', (select jsonb_agg(m.name order by m.position) from public.team_members m where m.team_id = t.id),
          'lines', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'by', cm.name, 'line', c.line, 'stuck', c.mood = 'stuck') order by c.day desc, cm.position), '[]')
            from public.check_ins c join public.team_members cm on cm.id = c.member_id where c.team_id = t.id and c.line is not null)) order by t.number), '[]')
        from public.teams t left join public.projects p on p.team_id = t.id left join public.team_contacts k on k.team_id = t.id left join public.team_mentors a on a.team_id = t.id
        where t.wants_mentor or a.team_id is not null or exists (select 1 from questions q where q.team_id = t.id))
    ));
end $$;

create or replace function public.my_desk() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'startsAt', s.starts_at, 'deadlineAt', private.deadline(private.my_team()),
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'team', (
      select jsonb_build_object('id', t.id, 'number', t.number, 'code', private.my_code(), 'name', t.name, 'track', t.track, 'projectState', private.project_state(t.id),
        'brief', coalesce((select b.body from public.track_briefs b where b.track = t.track), ''),
        'project', (select to_jsonb(p) - 'team_id' from public.projects p where p.team_id = t.id),
        'submission', (select jsonb_build_object('version', x.version, 'by', x.by_name, 'at', x.created_at, 'project', x.project) from public.submissions x where x.team_id = t.id order by x.version desc limit 1),
        'mentor', (select a.name from public.team_mentors a where a.team_id = t.id),
        'help', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'body', h.body, 'status', h.status, 'mentor', h.claimed_name, 'closedBy', h.closed_by, 'at', h.created_at,
            'messages', private.help_talk(h.id)) order by h.status = 'closed', h.created_at desc), '[]')
          from public.help_requests h where h.team_id = t.id),
        'members', (
          select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name, 'section', m.section, 'look', m.look, 'joined', m.user_id is not null, 'me', m.id = private.my_member(),
            'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'work', c.work, 'line', c.line, 'mood', c.mood, 'late', c.late, 'excused', c.excused) order by c.day), '[]')
              from public.check_ins c where c.member_id = m.id)) order by m.position)
          from public.team_members m where m.team_id = t.id))
      from public.teams t where t.id = private.my_team())
  ) from public.event_settings s
$$;

-- ---------------------------------------------------------------- who may touch what

revoke all on public.help_messages, public.team_mentors from public, anon, authenticated;
revoke all on function public.look_after(uuid, boolean), public.say_in_help(uuid, text), public.ask_again(uuid, text), public.finish_help(uuid, text), public.open_invite(text), public.mentor_desk() from public, anon, authenticated;
revoke all on function private.write_help(uuid, boolean, text), private.open_help(uuid) from public, anon, authenticated;

grant select on public.help_messages to authenticated;
grant select (team_id, name) on public.team_mentors to authenticated;
revoke select on public.help_requests from authenticated;                  -- everything but the mentor's email address
grant select (id, team_id, member_id, day, body, status, source, created_at, waiting_since, claimed_name, claimed_at, closed_at, closed_by) on public.help_requests to authenticated;
grant execute on function public.look_after(uuid, boolean), public.say_in_help(uuid, text), public.ask_again(uuid, text), public.finish_help(uuid, text), public.mentor_desk() to authenticated;
grant execute on function public.open_invite(text) to anon, authenticated;

alter table public.help_messages enable row level security;
alter table public.team_mentors enable row level security;
create policy "whoever reads the question reads its conversation" on public.help_messages for select to authenticated using (exists (select 1 from public.help_requests h where h.id = request_id));
create policy "own team, or staff" on public.team_mentors for select to authenticated using (team_id = (select private.my_team()) or (select private.is_staff('admin', 'mentor')));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.help_messages, public.team_mentors;
  end if;
end $$;
