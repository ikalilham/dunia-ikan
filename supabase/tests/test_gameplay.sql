-- Gameplay + security tests. Run by scripts/test-db.sh. Any failed assert aborts the run.
insert into auth.users(id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@test', '{"username":"Andi"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@test', '{"username":"Budi"}');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claim.sub', u, false);
  perform set_config('role', 'authenticated', false);
end $$;
create or replace function pg_temp.as_admin() returns void language plpgsql as $$ begin
  perform set_config('role', 'postgres', false);
end $$;
create or replace function pg_temp.expect_err(p_sql text, p_code text) returns void language plpgsql as $$ begin
  begin execute p_sql; exception when others then
    if sqlerrm like '%' || p_code || '%' then return; end if;
    raise exception 'expected % but got: %', p_code, sqlerrm;
  end;
  raise exception 'expected error % but statement succeeded: %', p_code, p_sql;
end $$;

-- ---------- anonymous users cannot play ----------
set role anon;
select pg_temp.expect_err($$select public.game_load()$$, 'permission denied');
reset role;

-- ---------- new player gets a starter world ----------
select pg_temp.as_user('11111111-1111-1111-1111-111111111111');
do $$ declare s jsonb := public.game_load(); begin
  assert (s->>'coins')::int = 300, 'starter coins';
  assert jsonb_array_length(s->'facilities') = 2, 'aquarium + pond';
  assert jsonb_array_length(s->'fish') = 2, 'two starter fish';
  assert s->'profile'->>'username' = 'Andi', 'username from metadata';
  assert (select count(*) from jsonb_array_elements(s->'inventory') x where x->>'itemId' = 'food_basic' and (x->>'qty')::int = 20) = 1, 'starter food';
end $$;

-- ---------- feeding ----------
do $$ declare s jsonb; aq text; r jsonb; begin
  s := public.game_sync();
  select f->>'id' into aq from jsonb_array_elements(s->'facilities') f where f->>'kind' = 'aquarium';
  r := public.game_act(jsonb_build_object('type','feed','facilityId',aq,'itemId','food_basic'), 'feed-0001');
  assert (select (x->>'qty')::int from jsonb_array_elements(r->'state'->'inventory') x where x->>'itemId' = 'food_basic') = 19, 'food consumed';
  assert (r->'state'->'counters'->>'feed')::int = 1, 'feed counted';
  assert (r->'state'->>'xp')::int >= 2, 'xp granted';
  -- idempotent retry with the same client action id does nothing new
  r := public.game_act(jsonb_build_object('type','feed','facilityId',aq,'itemId','food_basic'), 'feed-0001');
  assert (r->>'duplicate')::boolean, 'duplicate detected';
  assert (select (x->>'qty')::int from jsonb_array_elements(r->'state'->'inventory') x where x->>'itemId' = 'food_basic') = 19, 'no double spend';
end $$;

-- predator food with no predators is refused
do $$ declare aq text; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"feed","facilityId":"%s","itemId":"food_premium"}', 'feed-0002')$q$, aq), 'item_missing');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"feed","facilityId":"%s","itemId":"food_predator"}', 'feed-0003')$q$, aq), 'no_eaters');
end $$;

-- ---------- economy is server-validated ----------
do $$ declare aq text; pd text; r jsonb; c0 int; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  select id::text into pd from public.facilities where kind = 'pond' limit 1;
  c0 := (public.game_sync()->>'coins')::int;
  -- client cannot pass its own price: the catalog price (70) is used
  r := public.game_act(jsonb_build_object('type','buyFish','speciesId','ryukin','facilityId',aq,'price',1), 'buy-0001');
  assert (r->'state'->>'coins')::int = c0 - 70, 'catalog price used';
  assert jsonb_array_length(r->'state'->'fish') = 3, 'fish added';
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"buyFish","speciesId":"koi","facilityId":"%s"}', 'buy-0002')$q$, aq), 'wrong_habitat');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"buyFish","speciesId":"discus","facilityId":"%s"}', 'buy-0003')$q$, aq), 'species_locked');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"buyFish","speciesId":"arowana_red","facilityId":"%s"}', 'buy-0004')$q$, aq), 'species_locked');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"buyItem","itemId":"food_basic","qty":-5}', 'buy-0005')$q$), 'invalid');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"buyItem","itemId":"food_basic","qty":1000}', 'buy-0006')$q$), 'invalid');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"upgradeFacility","facilityId":"%s"}', 'upg-0001')$q$, aq), 'level_required');
end $$;

-- not enough coins
do $$ declare aq text; i int; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  perform pg_temp.expect_err($q$select public.game_act('{"type":"buyItem","itemId":"aerator_small","qty":20}', 'buy-0007')$q$, 'not_enough_coins');
end $$;

-- selling pays 70% of market value
do $$ declare r jsonb; f text; val int; c0 int; begin
  perform pg_temp.as_admin();
  select id::text, floor(public.di_market_value(id) * 0.7) into f, val from public.player_fish where user_id = '11111111-1111-1111-1111-111111111111' and species_id = 'ryukin' limit 1;
  perform pg_temp.as_user('11111111-1111-1111-1111-111111111111');
  c0 := (public.game_sync()->>'coins')::int;
  r := public.game_act(jsonb_build_object('type','sellFish','fishId',f), 'sell-0001');
  assert (r->'state'->>'coins')::int = c0 + val + 50, 'sale price + first-sale achievement';
end $$;

-- ---------- clean + cooldown ----------
do $$ declare aq text; r jsonb; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  r := public.game_act(jsonb_build_object('type','clean','facilityId',aq), 'clean-0001');
  assert (r->'state'->'counters'->>'clean')::int = 1, 'clean counted';
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"clean","facilityId":"%s"}', 'clean-0002')$q$, aq), 'cooldown');
end $$;

-- ---------- challenges: real progress only, once only ----------
do $$ declare aq text; i int; r jsonb; c0 int; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  perform pg_temp.expect_err($q$select public.game_act('{"type":"claimChallenge","challengeId":"b_feed5"}', 'claim-0001')$q$, 'not_completed');
  for i in 2..5 loop
    perform public.game_act(jsonb_build_object('type','feed','facilityId',aq,'itemId','food_basic'), 'feedloop-' || lpad(i::text, 4, '0'));
  end loop;
  c0 := (public.game_sync()->>'coins')::int;
  r := public.game_act('{"type":"claimChallenge","challengeId":"b_feed5"}', 'claim-0002');
  assert (r->'state'->>'coins')::int = c0 + 40, 'challenge coins';
  perform pg_temp.expect_err($q$select public.game_act('{"type":"claimChallenge","challengeId":"b_feed5"}', 'claim-0003')$q$, 'already_claimed');
  -- snakehead unlocks by b_feed5 + level 4, so still locked at level 1-2
  assert (r->'state'->'unlockedSpecies') ? 'oranda', 'unlocked list present';
  assert not ((r->'state'->'unlockedSpecies') ? 'discus'), 'discus needs level 9';
end $$;

-- ---------- XP farming is capped ----------
do $$ declare aq text; i int; r jsonb; begin
  select id::text into aq from public.facilities where kind = 'aquarium' limit 1;
  perform public.game_act('{"type":"buyItem","itemId":"food_basic","qty":3}', 'buy-food-01');
  for i in 1..30 loop
    perform public.game_act(jsonb_build_object('type','feed','facilityId',aq,'itemId','food_basic'), 'farm-' || lpad(i::text, 4, '0'));
  end loop;
  r := public.game_sync();
  assert (r->'dailyXp'->'bySource'->>'feed')::int = 40, 'feed xp capped at 40/day';
end $$;

-- ---------- direct table writes are blocked ----------
select pg_temp.expect_err($q$update public.player_wallets set coins = 999999$q$, 'permission denied');
select pg_temp.expect_err($q$insert into public.player_inventory(user_id, item_id, qty) values ('11111111-1111-1111-1111-111111111111','food_basic',999)$q$, 'permission denied');
select pg_temp.expect_err($q$insert into public.player_challenges(user_id, challenge_id) values ('11111111-1111-1111-1111-111111111111','a_value')$q$, 'permission denied');
select pg_temp.expect_err($q$select public.di_simulate('11111111-1111-1111-1111-111111111111')$q$, 'permission denied');
select pg_temp.expect_err($q$select public.di_apply('11111111-1111-1111-1111-111111111111', '{"type":"sellFish"}')$q$, 'permission denied');

-- ---------- player B cannot see or touch player A ----------
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
do $$ declare s jsonb := public.game_load(); a_fish text; a_fac text; begin
  assert s->'profile'->>'username' = 'Budi', 'player b';
  assert (select count(*) from public.player_fish) = 2, 'B sees only own fish';
  assert (select count(*) from public.player_wallets) = 1, 'B sees only own wallet';
  perform pg_temp.as_admin();
  select id::text into a_fish from public.player_fish where user_id = '11111111-1111-1111-1111-111111111111' limit 1;
  select id::text into a_fac from public.facilities where user_id = '11111111-1111-1111-1111-111111111111' limit 1;
  perform pg_temp.as_user('22222222-2222-2222-2222-222222222222');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"sellFish","fishId":"%s"}', 'steal-0001')$q$, a_fish), 'fish_not_found');
  perform pg_temp.expect_err(format($q$select public.game_act('{"type":"clean","facilityId":"%s"}', 'steal-0002')$q$, a_fac), 'facility_not_found');
  perform pg_temp.expect_err($q$select public.game_act('{"type":"sellFish","fishId":"not-a-uuid"}', 'steal-0003')$q$, 'fish_not_found');
end $$;

-- ---------- offline simulation uses the server clock and is capped ----------
select pg_temp.as_admin();
update public.player_progress set last_sim_at = now() - interval '10 days' where user_id = '22222222-2222-2222-2222-222222222222';
select pg_temp.as_user('22222222-2222-2222-2222-222222222222');
do $$ declare s jsonb := public.game_sync(); f jsonb; begin
  for f in select * from jsonb_array_elements(s->'fish') loop
    assert (f->>'ageHours')::numeric between 720 + 23.9 and 720 + 24.1, 'offline capped at 24h: ' || (f->>'ageHours');
    assert (f->>'health')::numeric >= 5, 'fish never die of neglect';
  end loop;
end $$;

select pg_temp.as_admin();
select 'gameplay tests ok' as result;
