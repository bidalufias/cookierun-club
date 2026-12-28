begin;
create table cookie_club.events (
  event_id uuid primary key,
  logged_at timestamptz not null default now(),
  visitor_id uuid not null, session_id uuid not null,
  run_id uuid, referral_id uuid,
  event text not null check (event in ('visit','menu_ready','challenge_open','run_start','second_start','ticket_ok','ticket_failed','run_finish','run_fail','score_posted','share')),
  source varchar(24), medium varchar(16), campaign varchar(6) check(campaign ~ '^CRC(00[1-9]|01[0-2])$'),
  country varchar(2), route varchar(42), mode varchar(8), bib smallint, attempt smallint,
  elapsed_ms integer check (elapsed_ms between 0 and 600000),
  distance_m integer check (distance_m between 0 and 20000),
  cookies smallint check (cookies in (0,1)), outcome varchar(12)
);
alter table cookie_club.events enable row level security;
revoke all on cookie_club.events from anon, authenticated, public;
grant select, insert, delete on cookie_club.events to service_role;
create index crc_events_time on cookie_club.events (logged_at);
create index crc_events_session on cookie_club.events(session_id,logged_at);
create index crc_events_visitor on cookie_club.events(visitor_id,logged_at);
create index crc_events_referral on cookie_club.events(referral_id) where referral_id is not null;
-- No public table, no arbitrary JSON storage, no access to race credentials.
create function public.crc_record_event(data jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
  entry cookie_club.events;
  saved integer;
begin
  entry:=jsonb_populate_record(null::cookie_club.events,data);
  if (select count(*) from cookie_club.events where session_id=entry.session_id and logged_at>now()-interval '60 seconds')>=90 then return false; end if;
  insert into cookie_club.events(event_id, visitor_id, session_id, run_id, referral_id, event,source,medium,campaign,country,route,mode,bib,attempt,elapsed_ms,distance_m,cookies,outcome)
  values(entry.event_id,entry.visitor_id,entry.session_id,entry.run_id,entry.referral_id,entry.event,entry.source,entry.medium,entry.campaign,entry.country,entry.route,entry.mode,entry.bib,entry.attempt,entry.elapsed_ms,entry.distance_m,entry.cookies,entry.outcome)
  on conflict (event_id) do nothing;
  get diagnostics saved = row_count;
  -- Bounded, incremental expiry on writes, without a project-wide scheduled job.
  delete from cookie_club.events where event_id in (select event_id from cookie_club.events where logged_at<now()-interval '90 days' order by logged_at limit 50);
  return saved>0;
end $$;
revoke execute on function public.crc_record_event(jsonb) from public,anon,authenticated;
grant execute on function public.crc_record_event(jsonb) to service_role;
commit;
