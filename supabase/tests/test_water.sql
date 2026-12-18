-- Water chemistry + filter media tests (v1.1). Run by scripts/test-db.sh after test_gameplay.sql.
insert into auth.users(id, email, raw_user_meta_data) values ('33333333-3333-3333-3333-333333333333', 'c@test', '{"username":"Citra"}');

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

select pg_temp.as_user('33333333-3333-3333-3333-333333333333');

-- starter world: cycled filters with media, conditioner in inventory, chemistry in state
do $$ declare s jsonb := public.game_load(); aq jsonb; fl jsonb; begin
  select f into aq from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium';
  select e into fl from jsonb_array_elements(aq->'equipment') e where e->>'itemId' = 'filter_basic';
  assert jsonb_array_length(fl->'media') = 2, 'starter filter has 2 media';
  assert (aq->>'bacteriaA')::numeric > 30, 'starter tank is cycled: ' || (aq->>'bacteriaA');
  assert (aq->>'ph')::numeric = 7.4 and (aq->>'lightHours')::int = 8, 'chemistry in state';
  assert (select (x->>'qty')::int from jsonb_array_elements(s->'inventory') x where x->>'itemId' = 'water_conditioner') = 10, 'conditioner gift';
end $$;

-- media actions
do $$ declare s jsonb; aq text; fid text; r jsonb; b0 numeric; b1 numeric; begin
  s := public.game_sync();
  select f->>'id' into aq from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium';
  select e->>'id' into fid from jsonb_array_elements(s->'facilities') f, jsonb_array_elements(f->'equipment') e where f->>'kind' = 'aquarium' and e->>'itemId' = 'filter_basic';
  -- filter is full (2 slots)
  perform public.game_act(jsonb_build_object('type','buyItem','itemId','media_wool','qty',1), 'water-001');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"addMedia","facilityId":"%s","equipmentId":"%s","itemId":"media_wool"}', 'water-002')$q$, aq, fid), 'no_slot');
  -- media not owned
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"addMedia","facilityId":"%s","equipmentId":"%s","itemId":"media_ceramic"}', 'water-003')$q$, aq, fid), 'no_slot');
  -- rinse in tank water keeps most bacteria, tap water kills them
  perform pg_temp.as_admin();
  update public.facility_equipment set media = jsonb_set(media, '{0,clog}', '80') where id = fid::uuid;
  select bacteria_a into b0 from public.facilities where id = aq::uuid;
  perform pg_temp.as_user('33333333-3333-3333-3333-333333333333');
  r := public.game_act(jsonb_build_object('type','rinseMedia','facilityId',aq,'equipmentId',fid,'slot',0,'water','tank'), 'water-004');
  select (f->>'bacteriaA')::numeric into b1 from jsonb_array_elements(r->'state'->'facilities') f where f->>'id' = aq;
  assert b1 > b0 * 0.95, 'tank rinse keeps bacteria';
  assert (select (e->'media'->0->>'clog')::numeric from jsonb_array_elements(r->'state'->'facilities') f, jsonb_array_elements(f->'equipment') e where e->>'id' = fid) < 15, 'rinse unclogs';
  r := public.game_act(jsonb_build_object('type','rinseMedia','facilityId',aq,'equipmentId',fid,'slot',1,'water','tap'), 'water-005');
  select (f->>'bacteriaA')::numeric into b0 from jsonb_array_elements(r->'state'->'facilities') f where f->>'id' = aq;
  assert b0 < b1 * 0.5, 'tap rinse kills bacteria in ceramic';
  -- remove sponge (durable, comes back), add wool, wool cannot be rinsed
  r := public.game_act(jsonb_build_object('type','removeMedia','facilityId',aq,'equipmentId',fid,'slot',0), 'water-006');
  assert (select (x->>'qty')::int from jsonb_array_elements(r->'state'->'inventory') x where x->>'itemId' = 'media_sponge') = 1, 'sponge returned';
  r := public.game_act(jsonb_build_object('type','addMedia','facilityId',aq,'equipmentId',fid,'itemId','media_wool'), 'water-007');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"rinseMedia","facilityId":"%s","equipmentId":"%s","slot":1,"water":"tank"}', 'water-008')$q$, aq, fid), 'not_rinsable');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"rinseMedia","facilityId":"%s","equipmentId":"%s","slot":9,"water":"tank"}', 'water-009')$q$, aq, fid), 'invalid');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"removeMedia","facilityId":"%s","equipmentId":"%s","slot":"x"}', 'water-010')$q$, aq, fid), 'invalid');
  -- light setting: clamped, pond refused
  r := public.game_act(jsonb_build_object('type','setLight','facilityId',aq,'hours',40), 'water-011');
  assert (select (f->>'lightHours')::int from jsonb_array_elements(r->'state'->'facilities') f where f->>'id' = aq) = 14, 'light clamped';
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"setLight","facilityId":"%s","hours":"abc"}', 'water-012')$q$, aq), 'invalid');
end $$;

-- water change: conditioner used by default; without it bacteria die
do $$ declare s jsonb; aq text; pd text; r jsonb; b0 numeric; b1 numeric; begin
  s := public.game_sync();
  select f->>'id' into pd from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'pond';
  select f->>'id' into aq from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium';
  select (f->>'bacteriaA')::numeric into b0 from jsonb_array_elements(s->'facilities') f where f->>'id' = pd;
  r := public.game_act(jsonb_build_object('type','waterChange','facilityId',pd,'percent',50,'conditioner',false), 'water-020');
  select (f->>'bacteriaA')::numeric into b1 from jsonb_array_elements(r->'state'->'facilities') f where f->>'id' = pd;
  assert b1 < b0 * 0.8, 'chlorine kills bacteria';
  assert (select (x->>'qty')::int from jsonb_array_elements(r->'state'->'inventory') x where x->>'itemId' = 'water_conditioner') = 10, 'no conditioner used';
  r := public.game_act(jsonb_build_object('type','waterChange','facilityId',aq,'percent',10), 'water-021');
  assert (select (x->>'qty')::int from jsonb_array_elements(r->'state'->'inventory') x where x->>'itemId' = 'water_conditioner') = 9, 'conditioner used';
end $$;

-- thermostat needs a heater; value clamped to the device range
do $$ declare s jsonb; aq text; hid text; r jsonb; begin
  perform pg_temp.as_admin();
  update public.player_progress set xp = 5000 where user_id = '33333333-3333-3333-3333-333333333333';
  update public.facilities set level = 2 where user_id = '33333333-3333-3333-3333-333333333333' and kind = 'aquarium';
  perform pg_temp.as_user('33333333-3333-3333-3333-333333333333');
  s := public.game_sync();
  select f->>'id' into aq from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium';
  perform public.game_act(jsonb_build_object('type','buyItem','itemId','heater','qty',1), 'water-030');
  r := public.game_act(jsonb_build_object('type','install','facilityId',aq,'itemId','heater'), 'water-031');
  select e->>'id' into hid from jsonb_array_elements(r->'state'->'facilities') f, jsonb_array_elements(f->'equipment') e where e->>'itemId' = 'heater';
  r := public.game_act(jsonb_build_object('type','setThermostat','facilityId',aq,'equipmentId',hid,'value',99), 'water-032');
  assert (select (e->>'setting')::numeric from jsonb_array_elements(r->'state'->'facilities') f, jsonb_array_elements(f->'equipment') e where e->>'id' = hid) = 32, 'thermostat clamped';
  -- bottled bacteria tops the colony up (never above capacity)
  perform public.game_act(jsonb_build_object('type','buyItem','itemId','water_bacteria','qty',1), 'water-033');
  r := public.game_act(jsonb_build_object('type','useWater','facilityId',aq,'itemId','water_bacteria'), 'water-034');
  assert r->'message'->>'en' = 'Good bacteria added', 'bacteria added';
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"useWater","facilityId":"%s","itemId":"food_basic"}', 'water-035')$q$, aq), 'invalid');
end $$;

-- clients still cannot write chemistry directly
select pg_temp.expect_err($q$update public.facilities set ammonia = 0, bacteria_a = 9999$q$, 'permission denied');
select pg_temp.expect_err($q$select public.di_lose_bacteria(gen_random_uuid(), true, 'media_sponge', 1)$q$, 'permission denied');

select pg_temp.as_admin();
select 'water tests ok' as result;
