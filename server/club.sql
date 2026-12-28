-- Only the Edge Function can call this RPC. The game never sees a project key.
create schema cookie_club;
revoke all on schema cookie_club from public, anon, authenticated;
create table cookie_club.scores (
  route text not null check (route in ('3','5')),
  pid text not null, alias text not null, name text not null, country text not null,
  ticks int not null check (ticks between 1 and 64800), cookies int not null
    constraint scores_cookies_check check (cookies between 0 and (case when route='5' then 15 else 10 end)),
  bib int not null, posted bigint generated always as identity, primary key(route,pid,alias)
);
create index winners on cookie_club.scores(route,ticks,cookies desc,posted);
create table cookie_club.rooms (
  code text primary key check(code ~ '^[0-9]{4}$'), route text not null, seed int not null,
  host text not null, members jsonb not null, starts bigint not null default 0,
  revision int not null default 0, expires bigint not null
);
create index old_rooms on cookie_club.rooms(expires);
create table cookie_club.moves (
  code text references cookie_club.rooms on delete cascade, seq int, action jsonb not null,
  primary key(code,seq)
);
create table cookie_club.tickets (
  ticket uuid primary key default gen_random_uuid(), pid text not null, config jsonb not null, since bigint not null,
  used boolean not null default false
);
create index old_tickets on cookie_club.tickets(since);
alter table cookie_club.rooms enable row level security;
alter table cookie_club.moves enable row level security;
alter table cookie_club.tickets enable row level security;
alter table cookie_club.scores enable row level security;
revoke all on all tables in schema cookie_club from public, anon, authenticated;
grant usage on schema cookie_club to service_role;
grant select,insert,update,delete on all tables in schema cookie_club to service_role;
grant usage on all sequences in schema cookie_club to service_role;

create or replace function public.crc_v1(data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  rules int:=coalesce((data->>'rules')::int,1);
  op text:=data->>'op'; actor text:=data->>'pid'; track text:=data->>'route'; room_code text:=data->>'code';
  stamp bigint:=floor(extract(epoch from clock_timestamp())*1000);
  r cookie_club.rooms%rowtype; t cookie_club.tickets%rowtype;
  me int; owner_idx int; i int; n int; wall int; k int; ack int; last_tick int;
  p jsonb; m jsonb; roster jsonb; changes jsonb; board jsonb; receipt jsonb;
  dirty boolean:=false; from_seq int:=coalesce((data->>'cursor')::int,0);
begin
  if actor is null or length(actor)<>64 then raise exception 'Invalid player'; end if;
  if op in ('host','begin') then
    delete from cookie_club.rooms where expires<stamp;
    delete from cookie_club.tickets where since<stamp-3600000;
  end if;
  if op='begin' then
    insert into cookie_club.tickets(pid,config,since) values(actor,data-'op'-'pid',stamp) returning * into t;
    return jsonb_build_object('ticket',t.ticket);
  end if;
  if op='proof' and data ? 'ticket' then
    select * into t from cookie_club.tickets where pid=actor and ticket=(data->>'ticket')::uuid and since>stamp-3600000;
    if not found then return '{"error":"Run expired. Try another run."}'; end if;
    if coalesce((t.config->>'rules')::int,1)<>rules then return '{"error":"Use the version that started this run."}';end if;
    return t.config || jsonb_build_object('start',t.since,'server',stamp,'used',t.used);
  end if;
  if op='finish' then
    if data ? 'ticket' then
      update cookie_club.tickets set used=true where pid=actor and ticket=(data->>'ticket')::uuid and not used
        and config->>'route'=track and coalesce((config->>'rules')::int,1)=rules and since>stamp-3600000;
    else
      select * into r from cookie_club.rooms where code=room_code and starts=(data->>'start')::bigint and route=track for update;
      select idx-1 into me from jsonb_array_elements(r.members) with ordinality a(v,idx) where v->>'pid'=actor;
      update cookie_club.rooms set members=jsonb_set(members,array[me::text,'used'],'true')
        where code=room_code and coalesce((members->0->>'rules')::int,1)=rules and me is not null and members->me->>'used' is null;
    end if;
    if found then
      insert into cookie_club.scores as b(route,pid,alias,name,country,ticks,cookies,bib)
        values(track,actor,lower(data->>'name'),data->>'name',data->>'country',(data->>'ticks')::int,(data->>'cookies')::int,(data->>'bib')::int)
        on conflict(route,pid,alias) do update set ticks=excluded.ticks,cookies=excluded.cookies,
          country=excluded.country,bib=excluded.bib,posted=default,name=excluded.name
        where (excluded.ticks,-excluded.cookies)<(b.ticks,-b.cookies);
      receipt:=data-'pid'-'op'-'ticket'-'code'-'start';
    end if;
  end if;
  if op in ('finish','board') then
    with ranked as (
      select route,name,country,ticks,cookies,bib,pid,alias,
        row_number() over (order by ticks,cookies desc,posted) as rank from cookie_club.scores where route=track
    ), rows as (
      select to_jsonb(a)-'pid'-'alias' as entry,rank,
       pid=actor and (data->>'name' is null or alias=lower(data->>'name')) as mine from ranked a
    )
    select jsonb_build_object('leaders',coalesce(jsonb_agg(entry order by rank) filter(where rank<=50),'[]'),
      'total',count(*),'mine',(jsonb_agg(entry order by rank) filter(where mine))->0,'posted',receipt) into board from rows;
    return board;
  end if;

  if op='host' then
    for i in 1..40 loop
      room_code:=lpad((('x'||left(gen_random_uuid()::text,7))::bit(28)::int%10000)::text,4,'0');
      insert into cookie_club.rooms(code,route,seed,host,members,expires)
        values(room_code,track,(data->>'seed')::int,actor,'[]',stamp+900000) on conflict do nothing returning * into r;
      exit when found;
    end loop;
    if r.code is null then return '{"error":"Rooms are busy. Try again soon."}'; end if;
  else
    select * into r from cookie_club.rooms where code=room_code and expires>stamp for update;
    if not found then return '{"error":"Room not found. Check the four digits."}'; end if;
    if coalesce((r.members->0->>'rules')::int,1)<>rules then
      return '{"error":"Different game versions. Open the same link as the host."}';
    end if;
    stamp:=floor(extract(epoch from clock_timestamp())*1000);
  end if;
  if r.starts=0 then
    select coalesce(jsonb_agg(v order by idx),'[]') into roster from jsonb_array_elements(r.members) with ordinality a(v,idx)
      where (v->>'seen')::bigint>stamp-60000 and (op<>'leave' or v->>'pid'<>actor);
    dirty:=roster<>r.members;
    r.members:=roster;
    if r.members='[]' and op<>'host' then
      delete from cookie_club.rooms where code=room_code;
      if op='leave' then return '{}'; end if;
      return '{"error":"This room has closed."}';
    end if;
    if dirty then r.host:=r.members->0->>'pid'; end if;
  end if;
  select idx-1 into me from jsonb_array_elements(r.members) with ordinality a(v,idx) where v->>'pid'=actor;
  if op in ('host','join') then
    if r.starts>0 then return '{"error":"The race has already started."}'; end if;
    if me is null then
      me:=jsonb_array_length(r.members);
      if me>=8 then return '{"error":"Room full. All eight lanes on the grid are taken."}'; end if;
      if exists(select from jsonb_array_elements(r.members) a where lower(a->>'name')=lower(data->>'name')) then
        return '{"error":"That name is taken in this room."}';
      end if;
    end if;
    p:=jsonb_build_object('rules',rules,'pid',actor,'name',data->>'name','bib',(data->>'bib')::int,'ready',false,'seen',stamp,'ack',0,'tick',0);
    r.members:=jsonb_set(r.members,array[me::text],p);dirty:=true;
  elsif me is null and op<>'leave' then return '{"error":"You are no longer in this room."}';
  end if;

  if r.starts=0 and op='ready' then
    r.members:=jsonb_set(r.members,array[me::text,'ready'],'true');dirty:=true;
  elsif op='start' and r.starts=0 then
    if r.host<>actor then return '{"error":"Only the host can start."}'; end if;
    if jsonb_array_length(r.members)<2 or exists(select from jsonb_array_elements(r.members) a where a->>'ready'<>'true' or (a->>'seen')::bigint<stamp-8000) then
      return '{"error":"Wait for at least two runners and everyone to be ready."}';
    end if;
    r.starts:=stamp+4500; r.expires:=stamp+1200000;
    select jsonb_agg(v order by random()) into r.members from jsonb_array_elements(r.members) a(v);
    select idx-1 into me from jsonb_array_elements(r.members) with ordinality a(v,idx) where v->>'pid'=actor;
    dirty:=true;
  end if;
  if me is not null and op<>'proof' and (r.members->me->>'seen')::bigint<stamp-1800 then
    r.members:=jsonb_set(r.members,array[me::text,'seen'],to_jsonb(stamp));dirty:=true;
  end if;
  if r.starts>0 and op<>'proof' then
    wall:=greatest(0,floor((stamp-r.starts)*0.12)::int);
    for i in 0..jsonb_array_length(r.members)-1 loop
      p:=r.members->i;
      if p ? 'out' then continue; end if;
      if (i=me and op='leave') or (p->>'seen')::bigint<stamp-12000 then
        r.revision:=r.revision+1;
        insert into cookie_club.moves values(room_code,r.revision,jsonb_build_array(wall,i,'out',-1));
        r.members:=jsonb_set(r.members,array[i::text,'out'],'true');dirty:=true;
      end if;
    end loop;
    if op='sync' and not (r.members->me ? 'out') then
      ack:=(r.members->me->>'ack')::int; last_tick:=(r.members->me->>'tick')::int;
      for m in select value from jsonb_array_elements(data->'moves') loop
        n:=(m->>3)::int;
        if n<=ack then continue; end if;
        if n<>ack+1 or n>5000 or m->>2 not in ('l','r','u','d') then raise exception 'Invalid input';end if;
        k:=greatest(last_tick,wall-60,least(wall+18,(m->>0)::int));
        r.revision:=r.revision+1;
        insert into cookie_club.moves values(room_code,r.revision,jsonb_build_array(k,me,m->>2,n));
        ack:=n;last_tick:=k;dirty:=true;
      end loop;
      r.members:=jsonb_set(r.members,array[me::text],r.members->me||jsonb_build_object('ack',ack,'tick',last_tick));
    end if;
  end if;
  if dirty then
    update cookie_club.rooms set members=r.members,host=r.host,revision=r.revision,starts=r.starts,expires=r.expires where code=room_code;
  end if;
  if op='leave' then return '{}'; end if;
  select jsonb_agg(jsonb_build_object('name',v->>'name','bib',v->'bib','ready',v->'ready') order by idx),
    max(idx-1) filter(where v->>'pid'=r.host) into roster,owner_idx from jsonb_array_elements(r.members) with ordinality a(v,idx);
  if from_seq<r.revision then
    select jsonb_agg(action order by seq) into changes from cookie_club.moves where code=room_code and seq>from_seq;
  end if;
  return jsonb_build_object('server',stamp,'start',r.starts,'me',me,'host',owner_idx,'code',room_code,
    'route',r.route,'seed',r.seed,'players',roster,'cursor',r.revision,'moves',coalesce(changes,'[]'),
    'ack',r.members->me->'ack','used',r.members->me ? 'used');
end $$;
revoke all on function public.crc_v1(jsonb) from public,anon,authenticated;
grant execute on function public.crc_v1(jsonb) to service_role;
