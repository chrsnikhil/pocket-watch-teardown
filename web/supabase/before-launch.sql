-- Run once, before the first real teams are added. It removes everything the preview made up: teams, check-ins, news,
-- the record of changes, the problem statements and the made-up accounts, and sets the planned event times.
-- It stops without changing anything if a real student is already in the database.
begin;

do $$ begin
  if exists (select 1 from public.team_members where email not like '%@example.com') then
    raise exception 'Real students are in the database. Nothing was removed.';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'projects') then      -- files can only be removed through Storage itself
    raise exception 'Preview files are still stored. In Supabase open Storage, projects, delete everything there, then run this again.';
  end if;
end $$;

delete from public.teams;                                  -- students, their accounts, codes, check-ins and projects go with their team
delete from public.announcements;
delete from public.staff_roles where email like '%@example.com';
delete from private.staff_invites where email like '%@example.com';
delete from auth.users where email like '%@example.com' or email like '%@students.web-works.invalid';
update public.track_briefs set body = '';
update public.event_settings set starts_at = '2026-12-29 09:00+05:30', deadline_at = '2026-12-31 18:00+05:30';
delete from public.audit_log;

commit;
