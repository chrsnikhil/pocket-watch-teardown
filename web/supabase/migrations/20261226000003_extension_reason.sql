-- More time for one team always carries the reason, which the record of changes then keeps.
alter table public.teams add column deadline_reason text not null default '' check (char_length(deadline_reason) <= 200),
  add constraint teams_deadline_has_reason check (deadline_at is null or char_length(btrim(deadline_reason)) >= 3);
grant update (deadline_reason) on public.teams to authenticated;

create or replace function public.admin_desk() returns jsonb language plpgsql stable set search_path = '' as $$
begin
  if not private.is_staff('admin') then raise exception 'not_allowed'; end if;
  return (select jsonb_build_object('startsAt', s.starts_at, 'deadlineAt', s.deadline_at,
    'days', (select jsonb_agg(private.day_state(d, private.clock()) order by d) from generate_series(1, 3) d),
    'teams', (
      select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'number', t.number, 'name', t.name, 'track', t.track, 'wantsMentor', t.wants_mentor, 'deadlineAt', t.deadline_at, 'deadlineReason', t.deadline_reason,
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
