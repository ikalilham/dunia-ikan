-- More aquariums and ponds (v1.2). Run by scripts/test-db.sh.
insert into auth.users(id, email, raw_user_meta_data) values ('44444444-4444-4444-4444-444444444444', 'd@test', '{"username":"Dewi"}');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('role', 'authenticated', false);
end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$ begin perform set_config('role', 'postgres', false); end $$;
create or replace function pg_temp.expect_err(p_sql text, p_code text) returns void language plpgsql as $$ begin
  begin execute p_sql; exception when others then
    if sqlerrm like '%' || p_code || '%' then return; end if;
    raise exception 'expected % but got: %', p_code, sqlerrm;
  end;
  raise exception 'expected error % but statement succeeded: %', p_code, p_sql;
end $$;

select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select public.game_load() is not null as ok \gset

-- level 1 player cannot buy a second aquarium (needs level 3); invalid kind refused
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0001')$q$, 'level_required');
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"castle"}', 'fac-0002')$q$, 'invalid');

select pg_temp.as_admin();
update public.player_progress set xp = 3000 where user_id = '44444444-4444-4444-4444-444444444444';  -- level 12
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');

-- not enough coins (starter has 300, second aquarium costs 600)
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0003')$q$, 'not_enough_coins');

select pg_temp.as_admin();
update public.player_wallets set coins = 20000 where user_id = '44444444-4444-4444-4444-444444444444';
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');

do $$ declare r jsonb; s jsonb; nf jsonb; fl jsonb; c0 bigint; c1 bigint; begin
  s := public.game_sync(); c0 := (s->>'coins')::bigint;
  r := public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0004');
  s := r->'state'; c1 := (s->>'coins')::bigint;
  assert c0 - c1 = 600, 'second aquarium costs 600, paid ' || (c0 - c1);
  assert (select count(*) from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium') = 2, 'two aquariums';
  select f into nf from jsonb_array_elements(s->'facilities') f where f->>'name' = 'Akuarium 2';
  assert nf is not null, 'named Akuarium 2';
  select e into fl from jsonb_array_elements(nf->'equipment') e where e->>'itemId' = 'filter_basic';
  assert fl is not null and jsonb_array_length(fl->'media') = 2, 'comes with a filter with 2 media';
  assert (nf->>'bacteriaA')::numeric < 5, 'new tank is not cycled: ' || (nf->>'bacteriaA');
  assert r->'message'->>'id' like 'Akuarium 2 siap!%', 'message: ' || coalesce(r->>'message', 'null');
  -- idempotent retry does not charge twice
  r := public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0004');
  assert (r->'state'->>'coins')::bigint = c1, 'retry not charged twice';
end $$;

-- third aquarium (1500, lvl 6) and fourth (3500, lvl 10) are allowed; fifth needs level 14
select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0005') is not null as ok \gset
select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0006') is not null as ok \gset
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0007')$q$, 'level_required');
-- ponds: second (1500, lvl 5), third (4000, lvl 9)
select public.game_act('{"type":"buyFacility","kind":"pond"}', 'fac-0008') is not null as ok \gset

select pg_temp.as_admin();
update public.player_progress set xp = 20000 where user_id = '44444444-4444-4444-4444-444444444444';
update public.player_wallets set coins = 50000 where user_id = '44444444-4444-4444-4444-444444444444';
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0009') is not null as ok \gset
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"aquarium"}', 'fac-0010')$q$, 'max_facilities');
select public.game_act('{"type":"buyFacility","kind":"pond"}', 'fac-0011') is not null as ok \gset
select public.game_act('{"type":"buyFacility","kind":"pond"}', 'fac-0012') is not null as ok \gset
select pg_temp.expect_err($q$select public.game_act('{"type":"buyFacility","kind":"pond"}', 'fac-0013')$q$, 'max_facilities');

do $$ declare s jsonb := public.game_sync(); begin
  assert (select count(*) from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium') = 5, '5 aquariums max';
  assert (select count(*) from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'pond') = 4, '4 ponds max';
  -- new tanks cycle: buy a fish into Akuarium 2 and let a day pass
end $$;

-- the client cannot create facilities directly
select pg_temp.expect_err($q$insert into public.facilities(user_id, kind, name) values ('44444444-4444-4444-4444-444444444444', 'aquarium', 'hack')$q$, 'permission denied');
select pg_temp.expect_err($q$select public.di_new_facility('44444444-4444-4444-4444-444444444444', 'aquarium', 'hack')$q$, 'permission denied');

select pg_temp.as_admin();
\echo 'facility tests ok'
