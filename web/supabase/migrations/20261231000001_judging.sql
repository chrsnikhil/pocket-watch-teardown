-- Judges read every project that was handed in and give it marks. A project ZIP is welcome but no longer needed, as the rules page has always said.

create or replace function private.hand_in(p_team uuid, p_by text) returns public.submissions language plpgsql security definer set search_path = '' as $$
declare v public.projects; r public.submissions;
begin
  select * into v from public.projects where team_id = p_team for update;
  if v.team_id is null or '' in (v.name, v.pitch, v.problem, v.live_url, v.repo_url) or v.slides is null then raise exception 'incomplete'; end if;
  insert into public.submissions (team_id, version, by_name, project, created_at)
  values (p_team, 1 + (select coalesce(max(s.version), 0) from public.submissions s where s.team_id = p_team), p_by, to_jsonb(v) - 'team_id' - 'updated_at', private.clock()) returning * into r;
  return r;
end $$;

-- ---------------------------------------------------------------- marks

create table public.scores (                         -- the limits are those of EVENT.scoring; a test compares them
  team_id uuid not null references public.teams on delete cascade,
  judge text not null,                               -- the judge's email address
  version int not null,                              -- what the judge was looking at
  product int not null check (product between 0 and 30),
  idea int not null check (idea between 0 and 25),
  code int not null check (code between 0 and 20),
  design int not null check (design between 0 and 15),
  presentation int not null check (presentation between 0 and 10),
  note text not null default '' check (char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (team_id, judge)
);

create function public.save_score(p_team uuid, p_version int, p_marks jsonb, p_note text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_staff('judge') then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.submissions s where s.team_id = p_team and s.version = p_version) then raise exception 'not_handed_in'; end if;
  insert into public.scores as s (team_id, judge, version, product, idea, code, design, presentation, note, updated_at)
  values (p_team, private.my_email(), p_version, (p_marks ->> 'product')::int, (p_marks ->> 'idea')::int, (p_marks ->> 'code')::int, (p_marks ->> 'design')::int,
    (p_marks ->> 'presentation')::int, btrim(coalesce(p_note, '')), private.clock())
  on conflict (team_id, judge) do update set version = excluded.version, product = excluded.product, idea = excluded.idea, code = excluded.code, design = excluded.design,
    presentation = excluded.presentation, note = excluded.note, updated_at = excluded.updated_at;
end $$;

-- Everything a judge needs in one trip, without phone numbers, email addresses or team codes. Only an admin sees everybody's marks, so that judges
-- do not follow one another. Marks count while their judge is on the list of organisers: removing a judge takes them out.
create function public.judge_desk() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me text := private.my_email(); v_admin boolean := private.is_staff('admin');
begin
  if not private.is_staff('admin', 'judge') then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('deadlineAt', e.deadline_at, 'canScore', private.is_staff('judge'), 'all', (select count(*) from public.teams),
    'judges', case when v_admin then (select coalesce(jsonb_agg(jsonb_build_object('id', r.email, 'name', coalesce(nullif(r.name, ''), r.email)) order by lower(r.name), r.email), '[]') from public.staff_roles r where r.role = 'judge') end,
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'name', t.name, 'track', t.track, 'closesAt', coalesce(t.deadline_at, e.deadline_at),
        'brief', (select b.body from public.track_briefs b where b.track = t.track),
        'members', (select jsonb_agg(m.name order by m.position) from public.team_members m where m.team_id = t.id),
        'submission', jsonb_build_object('version', x.version, 'by', x.by_name, 'at', x.created_at, 'project', x.project),
        'checkIns', (select coalesce(jsonb_agg(jsonb_build_object('day', c.day, 'by', m.name, 'line', c.line, 'late', c.late) order by c.day, m.position), '[]')
          from public.check_ins c join public.team_members m on m.id = c.member_id where c.team_id = t.id and c.line is not null),
        'scores', (select coalesce(jsonb_agg(jsonb_build_object('judge', s.judge, 'mine', s.judge = v_me, 'version', s.version, 'at', s.updated_at, 'note', s.note,
            'marks', jsonb_build_object('product', s.product, 'idea', s.idea, 'code', s.code, 'design', s.design, 'presentation', s.presentation)) order by s.judge), '[]')
          from public.scores s join public.staff_roles r on r.email = s.judge and r.role = 'judge' where s.team_id = t.id and (v_admin or s.judge = v_me))) order by t.number), '[]')
      from public.teams t join lateral (select * from public.submissions x where x.team_id = t.id order by x.version desc limit 1) x on true))
    from public.event_settings e);
end $$;

-- ---------------------------------------------------------------- who may touch what

revoke all on public.scores from public, anon, authenticated;
revoke all on function public.save_score(uuid, int, jsonb, text), public.judge_desk() from public, anon, authenticated;
grant select on public.scores to authenticated;
grant execute on function public.save_score(uuid, int, jsonb, text), public.judge_desk() to authenticated;

alter table public.scores enable row level security;
create policy "own marks, or admins" on public.scores for select to authenticated
  using ((select private.is_staff('admin')) or ((select private.is_staff('judge')) and judge = (select private.my_email())));

drop policy "teams and organisers open project files" on storage.objects;
create policy "teams and organisers open project files" on storage.objects for select to authenticated
  using (bucket_id = 'projects' and (split_part(name, '/', 1) = (select private.my_team())::text or (select private.is_staff('admin', 'mentor', 'judge'))));

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.scores;
  end if;
end $$;
