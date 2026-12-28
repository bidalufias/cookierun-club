-- One-time expansion for an existing club (or after club.sql on a new project).
-- Existing versions keep using crc_v1. No score, room or ticket is deleted.
begin;
set local lock_timeout='4s';
create table cookie_club.catalogs (
  revision int primary key check(revision>=0),
  published_at timestamptz not null default now(),
  payload jsonb not null check((payload->>'revision')::int=revision)
);
insert into cookie_club.catalogs(revision,payload)
  values(0,'{"revision":0,"maps":[],"cookies":[],"rotations":[]}');
create table cookie_club.tracks (
  id text primary key, max_cookies int not null check(max_cookies between 1 and 20)
);
insert into cookie_club.tracks values ('3',10),('5',15);
alter table cookie_club.catalogs enable row level security;
alter table cookie_club.tracks enable row level security;
revoke all on cookie_club.catalogs,cookie_club.tracks from public,anon,authenticated;
grant select,insert on cookie_club.catalogs,cookie_club.tracks to service_role;

-- Preserve the per-course constraint for legacy and new verifiers alike.
alter table cookie_club.rooms add column catalog int not null default 0;
alter table cookie_club.scores
  drop constraint if exists scores_route_check,
  drop constraint if exists scores_cookies_check,
  add constraint scores_route_fkey foreign key (route) references cookie_club.tracks(id),
  add constraint scores_cookies_check check(cookies between 0 and 20);
create function cookie_club.check_score_count() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.cookies>(select max_cookies from cookie_club.tracks where id=new.route) then
    raise check_violation using message='scores_cookies_check';
  end if;
  return new;
end $$;
create trigger score_count before insert or update on cookie_club.scores
  for each row execute function cookie_club.check_score_count();

-- Publisher owns the service credential. This RPC is never callable by players.
-- Publishing a new, cumulative edition atomically registers its score limits.
create function public.crc_publish(data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  previous cookie_club.catalogs%rowtype;
  next_id int:=(data->>'revision')::int;
  m jsonb;
begin
  perform pg_advisory_xact_lock(44855017);
  select * into previous from cookie_club.catalogs order by revision desc limit 1;
  if next_id is distinct from previous.revision+1 then raise exception 'Stale catalogue. Pull latest first.'; end if;
  if jsonb_typeof(data->'maps') is distinct from 'array' or jsonb_typeof(data->'cookies') is distinct from 'array'
     or jsonb_typeof(data->'rotations') is distinct from 'array' or octet_length(data::text)>1000000 then
    raise exception 'Bad catalogue';
  end if;
  -- IDs never get recycled. New maps and recipes are additions. Rotations
  -- can change while the time and number of pickups on each route stay fixed.
  if exists(select from jsonb_array_elements(previous.payload->'maps') with ordinality a(v,i)
      where data->'maps'->(i::int-1) is distinct from v)
    or exists(select from jsonb_array_elements(previous.payload->'cookies') with ordinality a(v,i)
      where data->'cookies'->(i::int-1) is distinct from v) then
    raise exception 'Published maps and cookies cannot be reassigned';
  end if;
  for m in select value from jsonb_array_elements(data->'maps') with ordinality a(value,i)
      where i>jsonb_array_length(previous.payload->'maps') loop
    if m->>'id' !~ '^m-[a-z0-9][a-z0-9-]{0,29}$' then raise exception 'Bad map ID'; end if;
    insert into cookie_club.tracks values(m->>'id',jsonb_array_length(m->'recipes'));
  end loop;
  insert into cookie_club.catalogs(revision,payload) values(next_id,data);
  return jsonb_build_object('revision',next_id);
end $$;

-- Read only published snapshots. A room is pinned even after a host transfer.
-- Solo tickets already preserve the complete trusted config in crc_v1.
create function public.crc_game(data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  op text:=data->>'op';
  requested int:=coalesce((data->>'revision')::int,0);
  result jsonb;
  edition int;
begin
  if op='catalog' then
    select payload into result from cookie_club.catalogs
      where not (data ? 'revision') or revision=requested order by revision desc limit 1;
    return coalesce(result,'{"error":"Unknown catalogue."}'::jsonb);
  end if;
  if op in ('host','begin') and requested<>(select max(revision) from cookie_club.catalogs) then
    return '{"error":"New shops are available. Reload to race online."}';
  end if;
  if op='join' then
    select catalog into edition from cookie_club.rooms where code=data->>'code' for update;
    if found and edition<>requested then return '{"error":"Shops changed. Reload and use the same edition as the host."}';end if;
  end if;
  if op='finish' and (data->>'rules')::int>=11 and (data->>'cookies')::int not between 0 and 1 then
    raise check_violation using message='scores_cookies_check';
  end if;
  result:=public.crc_v1(data);
  if result ? 'error' then return result;end if;
  if op='host' then
    update cookie_club.rooms set catalog=requested where code=result->>'code';
  elsif op='proof' and not (data ? 'ticket') then
    select catalog into edition from cookie_club.rooms where code=data->>'code';
    result:=result||jsonb_build_object('revision',edition);
  end if;
  return result;
end $$;
revoke all on function public.crc_game(jsonb),public.crc_publish(jsonb),cookie_club.check_score_count() from public,anon,authenticated;
grant execute on function public.crc_game(jsonb),public.crc_publish(jsonb) to service_role;
commit;
