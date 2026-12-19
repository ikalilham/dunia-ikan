-- DUNIA IKAN — authoritative game logic (server side).
-- Mirrors src/core/sim.ts, src/core/progression.ts and src/core/rules.ts.
-- Clients call ONLY: game_load(), game_sync(), game_act(action jsonb, client_action_id text).
-- Every function that changes data is SECURITY DEFINER, takes the user id from auth.uid(),
-- validates prices/balances from catalog tables and never trusts values sent by the client.

-- ============================================================ helpers
create or replace function public.di_err(p_code text, p_params jsonb default '{}'::jsonb) returns void
language plpgsql as $$ begin
  raise exception using errcode = 'P0001', message = 'DI:' || p_code, detail = p_params::text;
end $$;

create or replace function public.di_uid() returns uuid
language plpgsql stable as $$ declare u uuid := auth.uid(); begin
  if u is null then perform public.di_err('not_authenticated'); end if;
  return u;
end $$;

create or replace function public.di_clamp(v double precision, a double precision, b double precision) returns double precision
language sql immutable as $$ select greatest(a, least(b, v)) $$;

create or replace function public.di_approach(cur double precision, target double precision, rate double precision, dt double precision) returns double precision
language sql immutable as $$ select cur + (target - cur) * least(1, rate * dt) $$;

create or replace function public.di_t(p_id text, p_en text) returns jsonb
language sql immutable as $$ select jsonb_build_object('id', p_id, 'en', p_en) $$;

create or replace function public.di_xp_for_level(l int) returns bigint
language sql immutable as $$ select round(60 * power(greatest(0, l - 1), 1.6))::bigint $$;

create or replace function public.di_level(p_xp bigint) returns int
language plpgsql immutable as $$ declare l int := 1; begin
  while l < 99 and public.di_xp_for_level(l + 1) <= p_xp loop l := l + 1; end loop;
  return l;
end $$;

create or replace function public.di_stage(p_size double precision, p_max double precision) returns text
language sql immutable as $$
  select case when p_size / p_max < 0.15 then 'fry' when p_size / p_max < 0.4 then 'juvenile' when p_size / p_max < 0.75 then 'subadult' else 'adult' end $$;

create or replace function public.di_stage_name(p_stage text, p_lang text) returns text
language sql immutable as $$
  select case p_stage when 'fry' then case when p_lang = 'id' then 'burayak' else 'fry' end
                      when 'juvenile' then case when p_lang = 'id' then 'remaja' else 'juvenile' end
                      when 'subadult' then case when p_lang = 'id' then 'pra-dewasa' else 'sub-adult' end
                      else case when p_lang = 'id' then 'dewasa' else 'adult' end end $$;

create or replace function public.di_log(p_uid uuid, p_type text, p_text jsonb, p_fac uuid default null) returns void
language sql as $$ insert into public.game_events(user_id, type, text, facility_id) values (p_uid, p_type, p_text, p_fac) $$;

create or replace function public.di_counter_add(p_uid uuid, p_key text, p_delta numeric) returns void
language sql as $$
  update public.player_progress set counters = jsonb_set(counters, array[p_key], to_jsonb(coalesce((counters->>p_key)::numeric, 0) + p_delta))
  where user_id = p_uid $$;

create or replace function public.di_counter_max(p_uid uuid, p_key text, p_val numeric) returns void
language sql as $$
  update public.player_progress set counters = jsonb_set(counters, array[p_key], to_jsonb(greatest(coalesce((counters->>p_key)::numeric, 0), p_val)))
  where user_id = p_uid $$;

create or replace function public.di_add_xp(p_uid uuid, p_source text, p_amount int default null) returns int
language plpgsql as $$
declare r record; d jsonb; day text := to_char(now() at time zone 'utc', 'YYYY-MM-DD'); used int; want int; got int;
begin
  select xp, daily_cap into r from public.xp_rules where source = p_source;
  if not found then return 0; end if;
  select daily_xp into d from public.player_progress where user_id = p_uid;
  if d is null or d->>'date' is distinct from day then d := jsonb_build_object('date', day, 'bySource', '{}'::jsonb); end if;
  used := coalesce((d->'bySource'->>p_source)::int, 0);
  want := coalesce(p_amount, r.xp);
  got := greatest(0, least(want, r.daily_cap - used));
  d := jsonb_set(d, array['bySource', p_source], to_jsonb(used + got));
  update public.player_progress set xp = xp + got, daily_xp = d where user_id = p_uid;
  return got;
end $$;

-- ============================================================ simulation
create or replace function public.di_ambient(p_kind text, p_at timestamptz) returns double precision
language sql immutable as $$
  select case when p_kind = 'aquarium' then 25.0
    else 27 + 3 * sin(((mod((extract(hour from p_at at time zone 'UTC') + 7 + extract(minute from p_at at time zone 'UTC') / 60.0)::numeric, 24)::double precision - 9) / 24) * 2 * pi()) end $$;

create or replace function public.di_temp_suit(p_temp double precision, p_min double precision, p_max double precision) returns double precision
language sql immutable as $$
  select case when p_temp between p_min and p_max then 1.0
    else public.di_clamp(1 - (case when p_temp < p_min then p_min - p_temp else p_temp - p_max end) / 6, 0, 1) end $$;

create or replace function public.di_volume(p_kind text, p_level int) returns double precision
language sql stable as $$ select volume_l::double precision from public.facility_levels where kind = p_kind and level = p_level $$;

-- Equipment & decoration effects for one facility.
create or replace function public.di_fac_stats(p_fac uuid, out v double precision, out filter_eff double precision, out aeration double precision,
  out heater double precision, out decor_happy double precision, out decor_o2 double precision, out plants int)
language plpgsql stable as $$
declare f record; fp double precision := 0; ap double precision := 0;
begin
  select * into f from public.facilities where id = p_fac;
  v := public.di_volume(f.kind, f.level);
  heater := null;
  select coalesce(sum(case when i.equip->>'type' = 'filter' then (i.equip->>'power')::double precision * (1 + 0.25 * (e.level - 1)) else 0 end), 0),
         coalesce(sum(case when i.equip->>'type' = 'aerator' then (i.equip->>'power')::double precision * (1 + 0.25 * (e.level - 1)) else 0 end), 0),
         max(case when i.equip->>'type' = 'heater' then (i.equip->>'power')::double precision end)
    into fp, ap, heater
    from public.facility_equipment e join public.inventory_items i on i.id = e.item_id
   where e.facility_id = p_fac and e.is_on;
  select least(15, coalesce(sum((i.decor->>'happiness')::double precision), 0)),
         least(20, coalesce(sum(coalesce((i.decor->>'oxygen')::double precision, 0)), 0)),
         count(*) filter (where i.decor->>'model' in ('plant', 'lily'))
    into decor_happy, decor_o2, plants
    from public.facility_decorations d join public.inventory_items i on i.id = d.item_id
   where d.facility_id = p_fac;
  filter_eff := public.di_clamp(fp / (v * 2), 0, 1.5);
  aeration := public.di_clamp((ap / v) * 30, 0, 40);
end $$;

-- One simulation step (dt <= 1 hour) for one facility. Returns events.
create or replace function public.di_step_facility(p_fac uuid, p_dt double precision, p_at timestamptz, p_rng boolean default true) returns jsonb
language plpgsql as $$
declare
  f record; st record; r record; p record; prey record;
  waste_in double precision; o2use double precision; space_need double precision;
  surface double precision; t_target double precision; o2_target double precision; q_target double precision;
  crowd double precision; space_factor double precision; meta_t double precision;
  ts double precision; suit double precision; compat double precision; s_target double precision; bad int;
  h_target double precision; e_target double precision; g double precision;
  hunger double precision; nutrition double precision; boost double precision; stress double precision; health double precision;
  happiness double precision; energy double precision; size double precision; sick boolean; before text; after text;
  ev jsonb := '[]'::jsonb;
begin
  select * into f from public.facilities where id = p_fac for update;
  st := public.di_fac_stats(p_fac);
  select coalesce(sum(pf.size_cm * sp.waste_factor), 0), coalesce(sum(pf.size_cm * 0.4), 0), coalesce(sum(pf.size_cm * sp.space_l_per_cm), 0)
    into waste_in, o2use, space_need
    from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id where pf.facility_id = p_fac;
  waste_in := waste_in * 100 / st.v;
  o2use := o2use * 100 / st.v;
  surface := case when f.kind = 'pond' then 60 else 45 end;

  f.waste := public.di_clamp(f.waste + (waste_in - f.waste * 0.15 * st.filter_eff - st.plants * 0.3) * p_dt, 0, 100);
  f.cleanliness := public.di_clamp(f.cleanliness - (0.8 + waste_in * 0.3) * (1 - least(0.5, st.filter_eff * 0.3)) * p_dt, 0, 100);
  t_target := coalesce(st.heater, public.di_ambient(f.kind, p_at));
  f.temperature := public.di_approach(f.temperature, t_target, 0.25, p_dt);
  o2_target := public.di_clamp(surface + st.aeration + st.decor_o2 - o2use - greatest(0, f.temperature - 28) * 3, 5, 100);
  f.oxygen := public.di_clamp(public.di_approach(f.oxygen, o2_target, 0.5, p_dt), 0, 100);
  q_target := public.di_clamp(100 - f.waste - (100 - f.cleanliness) * 0.25 - (case when f.oxygen < 40 then (40 - f.oxygen) * 0.3 else 0 end), 0, 100);
  f.water_quality := public.di_clamp(public.di_approach(f.water_quality, q_target, 0.3, p_dt), 0, 100);
  update public.facilities set waste = f.waste, cleanliness = f.cleanliness, temperature = f.temperature, oxygen = f.oxygen, water_quality = f.water_quality where id = p_fac;

  crowd := space_need / st.v;
  space_factor := case when crowd <= 1 then 1 else greatest(0.3, 1 / crowd) end;
  meta_t := public.di_clamp((f.temperature - 15) / 11, 0.3, 1.3);

  for r in select pf.*, sp.max_size_cm, sp.temp_min, sp.temp_max, sp.metabolism, sp.growth_cm_per_day, sp.aggression as agg, sp.family
             from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
            where pf.facility_id = p_fac order by pf.acquired_at, pf.id loop
    before := public.di_stage(r.size_cm, r.max_size_cm);
    ts := public.di_temp_suit(f.temperature, r.temp_min, r.temp_max);
    suit := (f.water_quality / 100) * least(1, f.oxygen / 50) * ts * space_factor;
    select least(1, coalesce(sum(
        (case when so.prey_ratio > 0 and r.size_cm < so.prey_ratio * o.size_cm then 0.35 else 0 end)
      + (case when so.aggression > 0.5 and r.agg < 0.3 then 0.15 else 0 end)
      + (case when r.species_id = 'betta' and o.species_id = 'betta' then 0.5 else 0 end)
      + (case when r.family = 'goldfish' and so.family <> 'goldfish' and so.aggression > 0.4 then 0.1 else 0 end)), 0))
      into compat
      from public.player_fish o join public.fish_species so on so.id = o.species_id
     where o.facility_id = p_fac and o.id <> r.id;
    hunger := public.di_clamp(r.hunger + r.metabolism * (0.6 + 0.4 * meta_t) * p_dt, 0, 100);
    nutrition := public.di_clamp(r.nutrition - 3 * p_dt, 0, 100);
    boost := greatest(0, r.growth_boost_hours - p_dt);
    s_target := public.di_clamp((1 - suit) * 70 + compat * 40 + (case when hunger > 70 then (hunger - 70) * 0.8 else 0 end), 0, 100);
    stress := public.di_clamp(public.di_approach(r.stress, s_target, 0.3, p_dt), 0, 100);
    bad := (case when f.water_quality < 35 then 1 else 0 end) + (case when f.oxygen < 30 then 1 else 0 end)
         + (case when hunger > 85 then 1 else 0 end) + (case when stress > 60 then 1 else 0 end) + (case when ts < 0.5 then 1 else 0 end);
    health := r.health; sick := r.sick;
    if bad > 0 then health := health - 2 * bad * p_dt; elsif not sick then health := health + 1.5 * p_dt; end if;
    if sick then health := health - 0.5 * p_dt; end if;
    health := public.di_clamp(health, 5, 100);
    if not sick and health < 35 then sick := true; ev := ev || jsonb_build_object('type', 'sick', 'fishId', r.id); end if;
    h_target := public.di_clamp(100 - stress * 0.7 - hunger * 0.3 + st.decor_happy, 0, 100);
    happiness := public.di_clamp(public.di_approach(r.happiness, h_target, 0.5, p_dt), 0, 100);
    e_target := public.di_clamp(100 - hunger * 0.4 - stress * 0.4 - (case when sick then 30 else 0 end), 0, 100);
    energy := public.di_clamp(public.di_approach(r.energy, e_target, 0.5, p_dt), 0, 100);
    g := (r.growth_cm_per_day / 24) * p_dt * (nutrition / 100) * (health / 100) * suit * (1 - r.size_cm / r.max_size_cm) * (case when boost > 0 then 1.6 else 1 end) * 2;
    size := least(r.max_size_cm, r.size_cm + greatest(0, g));
    after := public.di_stage(size, r.max_size_cm);
    update public.player_fish set hunger = hunger_v.h, nutrition = nutrition_v.n, growth_boost_hours = boost, stress = stress_v.s, health = health_v.he,
        sick = sick_v.si, happiness = happiness_v.ha, energy = energy_v.e, size_cm = size_v.sz, age_hours = age_hours + p_dt
      from (select hunger as h) hunger_v, (select nutrition as n) nutrition_v, (select stress as s) stress_v, (select health as he) health_v,
           (select sick as si) sick_v, (select happiness as ha) happiness_v, (select energy as e) energy_v, (select size as sz) size_v
     where id = r.id;
    if after <> before then ev := ev || jsonb_build_object('type', 'stage_up', 'fishId', r.id, 'stage', after); end if;
  end loop;

  -- predation: rare, only very hungry predators, only fish small enough
  if p_rng then
    for p in select pf.id, pf.size_cm, pf.species_id, sp.prey_ratio from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
              where pf.facility_id = p_fac and sp.prey_ratio > 0 and pf.hunger >= 85 order by pf.acquired_at, pf.id loop
      select o.id into prey from public.player_fish o where o.facility_id = p_fac and o.id <> p.id and o.species_id <> p.species_id
        and o.size_cm < p.prey_ratio * p.size_cm order by o.acquired_at, o.id limit 1;
      if found and random() < 0.08 * p_dt then
        ev := ev || jsonb_build_object('type', 'predation', 'fishId', prey.id, 'otherId', p.id);
        update public.player_fish set hunger = greatest(0, hunger - 50) where id = p.id;
        exit;
      end if;
    end loop;
  end if;
  return ev;
end $$;

-- Advance the whole world of one player to now(), capped at 24 hours. Uses the server clock only.
create or replace function public.di_simulate(p_uid uuid, p_rng boolean default true) returns void
language plpgsql as $$
declare last timestamptz; hours double precision; steps int; dt double precision; i int; at timestamptz;
  fac record; ev jsonb; e jsonb; fi record; pr record;
begin
  select last_sim_at into last from public.player_progress where user_id = p_uid for update;
  hours := extract(epoch from (now() - last)) / 3600.0;
  if hours is null or hours <= 0 then return; end if;
  hours := least(hours, 24);
  steps := ceil(hours);
  dt := hours / steps;
  for i in 0 .. steps - 1 loop
    at := now() - make_interval(secs => (steps - i - 1) * dt * 3600);
    for fac in select id from public.facilities where user_id = p_uid order by kind, created_at, id loop
      ev := public.di_step_facility(fac.id, dt, at, p_rng);
      for e in select * from jsonb_array_elements(ev) loop
        select * into fi from public.player_fish where id = (e->>'fishId')::uuid;
        if not found then continue; end if;
        if e->>'type' = 'stage_up' then
          perform public.di_counter_add(p_uid, 'stageUps', 1);
          perform public.di_add_xp(p_uid, 'stage_up');
          perform public.di_log(p_uid, 'stage_up', public.di_t(fi.name || ' tumbuh menjadi ' || public.di_stage_name(e->>'stage', 'id'), fi.name || ' grew into ' || public.di_stage_name(e->>'stage', 'en')), fac.id);
        elsif e->>'type' = 'sick' then
          perform public.di_log(p_uid, 'sick', public.di_t(fi.name || ' sakit. Beri obat dan perbaiki kualitas air.', fi.name || ' is sick. Give medicine and improve the water.'), fac.id);
        elsif e->>'type' = 'predation' then
          select name into pr from public.player_fish where id = (e->>'otherId')::uuid;
          delete from public.player_fish where id = fi.id;
          perform public.di_log(p_uid, 'predation', public.di_t(fi.name || ' dimangsa ' || coalesce(pr.name, 'predator') || ' yang kelaparan!', fi.name || ' was eaten by hungry ' || coalesce(pr.name, 'predator') || '!'), fac.id);
        end if;
      end loop;
    end loop;
  end loop;
  update public.player_progress set last_sim_at = now() where user_id = p_uid;
end $$;

-- ============================================================ progression
create or replace function public.di_market_value(p_fish uuid) returns bigint
language sql stable as $$
  select round(sp.price * (0.4 + 1.2 * pf.size_cm / sp.max_size_cm) * (0.5 + 0.5 * pf.health / 100) * (1 + pf.color_score / 200))::bigint
    from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id where pf.id = p_fish $$;

create or replace function public.di_metric(p_uid uuid, p_metric text) returns numeric
language plpgsql stable as $$
declare c jsonb; x numeric;
begin
  select counters into c from public.player_progress where user_id = p_uid;
  case p_metric
    when 'fish_owned' then select count(*) into x from public.player_fish where user_id = p_uid;
    when 'feed_count' then x := coalesce((c->>'feed')::numeric, 0);
    when 'clean_count' then x := coalesce((c->>'clean')::numeric, 0);
    when 'water_change_count' then x := coalesce((c->>'waterChange')::numeric, 0);
    when 'best_cleanliness' then x := floor(coalesce((c->>'bestCleanliness')::numeric, 0));
    when 'fish_sold' then x := coalesce((c->>'fishSold')::numeric, 0);
    when 'max_fish_size_cm' then select floor(coalesce(max(size_cm), 0)) into x from public.player_fish where user_id = p_uid;
    when 'max_growth_cm' then select floor(coalesce(max(size_cm - start_size_cm), 0) * 10) / 10 into x from public.player_fish where user_id = p_uid;
    when 'species_owned' then select count(distinct species_id) into x from public.player_fish where user_id = p_uid;
    when 'aquarium_level' then select coalesce(max(level), 0) into x from public.facilities where user_id = p_uid and kind = 'aquarium';
    when 'pond_level' then select coalesce(max(level), 0) into x from public.facilities where user_id = p_uid and kind = 'pond';
    when 'adult_count' then select count(*) into x from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
                             where pf.user_id = p_uid and public.di_stage(pf.size_cm, sp.max_size_cm) = 'adult';
    when 'rare_owned' then select count(*) into x from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
                             where pf.user_id = p_uid and sp.rarity in ('rare', 'epic', 'legendary');
    when 'rare_species_owned' then select count(distinct pf.species_id) into x from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
                             where pf.user_id = p_uid and sp.rarity in ('rare', 'epic', 'legendary');
    when 'predator_owned' then select count(*) into x from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id
                             where pf.user_id = p_uid and sp.category = 'predator';
    when 'player_level' then select public.di_level(xp) into x from public.player_progress where user_id = p_uid;
    when 'collection_value' then select coalesce(sum(public.di_market_value(id)), 0) into x from public.player_fish where user_id = p_uid;
    when 'equipment_installed' then select count(*) into x from public.facility_equipment where user_id = p_uid;
    when 'facilities_maxed' then
      select (case when exists (select 1 from public.facilities where user_id = p_uid and kind = 'aquarium' and level >= 5) then 1 else 0 end)
           + (case when exists (select 1 from public.facilities where user_id = p_uid and kind = 'pond' and level >= 5) then 1 else 0 end) into x;
    else x := 0;
  end case;
  return coalesce(x, 0);
end $$;

create or replace function public.di_challenge_status(p_uid uuid, p_id text) returns text
language plpgsql stable as $$
declare c record; lvl int;
begin
  select * into c from public.challenge_definitions where id = p_id;
  if not found then return null; end if;
  if exists (select 1 from public.player_challenges where user_id = p_uid and challenge_id = p_id) then return 'claimed'; end if;
  select public.di_level(xp) into lvl from public.player_progress where user_id = p_uid;
  if (c.requires->>'level') is not null and lvl < (c.requires->>'level')::int then return 'locked'; end if;
  if (c.requires->>'challenge') is not null and not exists (select 1 from public.player_challenges where user_id = p_uid and challenge_id = c.requires->>'challenge') then return 'locked'; end if;
  return case when public.di_metric(p_uid, c.metric) >= c.target then 'completed' else 'active' end;
end $$;

create or replace function public.di_unlockable(p_uid uuid) returns text[]
language sql stable as $$
  select coalesce(array_agg(sp.id order by sp.id), '{}') from public.fish_species sp, public.player_progress pp
   where pp.user_id = p_uid and sp.active and public.di_level(pp.xp) >= sp.unlock_level
     and (sp.unlock_challenge is null or exists (select 1 from public.player_challenges pc where pc.user_id = p_uid and pc.challenge_id = sp.unlock_challenge)) $$;

create or replace function public.di_post_action(p_uid uuid) returns void
language plpgsql as $$
declare sid text; cur text[]; a record; sp record;
begin
  select unlocked_species into cur from public.player_progress where user_id = p_uid;
  foreach sid in array public.di_unlockable(p_uid) loop
    if not (sid = any(cur)) then
      update public.player_progress set unlocked_species = array_append(unlocked_species, sid) where user_id = p_uid;
      perform public.di_add_xp(p_uid, 'unlock');
      select * into sp from public.fish_species where id = sid;
      perform public.di_log(p_uid, 'unlock', public.di_t('Spesies baru terbuka: ' || (sp.name->>'id'), 'New species unlocked: ' || (sp.name->>'en')));
    end if;
  end loop;
  for a in select * from public.achievements order by id loop
    if exists (select 1 from public.player_achievements where user_id = p_uid and achievement_id = a.id) then continue; end if;
    if public.di_metric(p_uid, a.metric) >= a.target then
      insert into public.player_achievements(user_id, achievement_id) values (p_uid, a.id);
      update public.player_wallets set coins = coins + a.coins where user_id = p_uid;
      perform public.di_log(p_uid, 'achievement', public.di_t('Prestasi: ' || (a.name->>'id') || ' (+' || a.coins || ' koin)', 'Achievement: ' || (a.name->>'en') || ' (+' || a.coins || ' coins)'));
    end if;
  end loop;
end $$;

-- ============================================================ world creation & state
create or replace function public.di_new_fish(p_uid uuid, p_species text, p_fac uuid, p_name text default null) returns uuid
language plpgsql as $$
declare sp record; sz numeric; v_id uuid;
  names text[] := array['Oren','Mochi','Bolu','Kopi','Susu','Jambul','Gembul','Ciko','Bento','Sakura','Kenari','Lada','Pelangi','Tomat','Mutiara','Naga','Rajawali','Batik','Senja','Kelud','Rinjani','Tembaga','Kuning','Bintang'];
begin
  select * into sp from public.fish_species where id = p_species;
  sz := round((sp.max_size_cm * (case when sp.max_size_cm <= 8 then 0.4 else 0.25 end))::numeric, 1);
  insert into public.player_fish(user_id, facility_id, species_id, name, size_cm, start_size_cm, age_hours, color_variant, purchase_price, sex, genes)
  values (p_uid, p_fac, p_species, coalesce(p_name, names[1 + floor(random() * array_length(names, 1))::int]), sz, sz, 720,
          floor(random() * jsonb_array_length(sp.model->'colors'))::int, sp.price, case when random() < 0.5 then 'm' else 'f' end,
          jsonb_build_object('hue', round(random()::numeric, 2)))
  returning player_fish.id into v_id;
  return v_id;
end $$;

create or replace function public.di_new_facility(p_uid uuid, p_kind text, p_name text) returns uuid
language sql as $$
  insert into public.facilities(user_id, kind, name, oxygen, temperature)
  values (p_uid, p_kind, p_name, case when p_kind = 'pond' then 75 else 70 end, case when p_kind = 'pond' then 27 else 25 end)
  returning id $$;

create or replace function public.di_ensure_player(p_uid uuid, p_username text) returns void
language plpgsql as $$
declare aq uuid; pd uuid; uname text;
begin
  if exists (select 1 from public.player_progress where user_id = p_uid) then return; end if;
  uname := left(coalesce(nullif(trim(p_username), ''), 'Pemain'), 24);
  if char_length(uname) < 3 then uname := 'Pemain'; end if;
  insert into public.profiles(user_id, username) values (p_uid, uname) on conflict (user_id) do nothing;
  insert into public.player_progress(user_id, counters, daily_xp, settings) values (p_uid,
    '{"feed":0,"clean":0,"waterChange":0,"fishBought":0,"fishSold":0,"bestCleanliness":0,"stageUps":0,"upgrades":0,"treatments":0}',
    jsonb_build_object('date', to_char(now() at time zone 'utc', 'YYYY-MM-DD'), 'bySource', '{}'::jsonb),
    '{"quality":"medium","sound":0.7,"music":0.4,"cameraSpeed":1,"invertZoom":false,"lang":"id"}');
  insert into public.player_wallets(user_id, coins) values (p_uid, 300);
  aq := public.di_new_facility(p_uid, 'aquarium', 'Akuarium Utama');
  pd := public.di_new_facility(p_uid, 'pond', 'Kolam Utama');
  insert into public.facility_equipment(user_id, facility_id, item_id) values (p_uid, aq, 'filter_basic'), (p_uid, aq, 'aerator_small'), (p_uid, pd, 'filter_basic');
  insert into public.facility_decorations(user_id, facility_id, item_id, position) values (p_uid, aq, 'deco_rock', 0), (p_uid, aq, 'deco_plant', 1), (p_uid, pd, 'deco_lily', 0);
  perform public.di_new_fish(p_uid, 'oranda', aq, 'Oren');
  perform public.di_new_fish(p_uid, 'koi', pd, 'Kohaku');
  insert into public.player_inventory(user_id, item_id, qty) values (p_uid, 'food_basic', 20), (p_uid, 'med_salt', 1);
  update public.player_progress set unlocked_species = public.di_unlockable(p_uid) where user_id = p_uid;
end $$;

create or replace function public.di_state(p_uid uuid) returns jsonb
language sql stable as $$
  select jsonb_build_object(
    'profile', (select jsonb_build_object('userId', user_id, 'username', username, 'avatar', avatar, 'createdAt', created_at) from public.profiles where user_id = p_uid),
    'coins', (select coins from public.player_wallets where user_id = p_uid),
    'xp', pp.xp,
    'facilities', coalesce((select jsonb_agg(jsonb_build_object(
        'id', f.id, 'kind', f.kind, 'name', f.name, 'level', f.level, 'waterQuality', f.water_quality, 'oxygen', f.oxygen, 'temperature', f.temperature,
        'waste', f.waste, 'cleanliness', f.cleanliness, 'lastCleanedAt', f.last_cleaned_at, 'lastWaterChangeAt', f.last_water_change_at,
        'equipment', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'itemId', e.item_id, 'level', e.level, 'on', e.is_on) order by e.created_at, e.id) from public.facility_equipment e where e.facility_id = f.id), '[]'),
        'decorations', coalesce((select jsonb_agg(d.item_id order by d.position) from public.facility_decorations d where d.facility_id = f.id), '[]')
      ) order by f.kind, f.created_at, f.id) from public.facilities f where f.user_id = p_uid), '[]'),
    'fish', coalesce((select jsonb_agg(jsonb_build_object(
        'id', x.id, 'speciesId', x.species_id, 'name', x.name, 'facilityId', x.facility_id, 'sizeCm', x.size_cm, 'startSizeCm', x.start_size_cm,
        'ageHours', x.age_hours, 'colorVariant', x.color_variant, 'colorScore', x.color_score, 'health', x.health, 'happiness', x.happiness,
        'hunger', x.hunger, 'stress', x.stress, 'energy', x.energy, 'nutrition', x.nutrition, 'growthBoostHours', x.growth_boost_hours, 'sick', x.sick,
        'purchasePrice', x.purchase_price, 'acquiredAt', x.acquired_at, 'sex', x.sex, 'genes', x.genes, 'parentA', x.parent_a, 'parentB', x.parent_b
      ) order by x.acquired_at, x.id) from public.player_fish x where x.user_id = p_uid), '[]'),
    'inventory', coalesce((select jsonb_agg(jsonb_build_object('itemId', item_id, 'qty', qty) order by item_id) from public.player_inventory where user_id = p_uid and qty > 0), '[]'),
    'challenges', coalesce((select jsonb_agg(jsonb_build_object('id', challenge_id, 'claimedAt', claimed_at)) from public.player_challenges where user_id = p_uid), '[]'),
    'achievements', coalesce((select jsonb_agg(jsonb_build_object('id', achievement_id, 'at', achieved_at)) from public.player_achievements where user_id = p_uid), '[]'),
    'counters', pp.counters,
    'dailyXp', pp.daily_xp,
    'unlockedSpecies', to_jsonb(pp.unlocked_species),
    'settings', pp.settings,
    'lastSimAt', pp.last_sim_at,
    'serverNow', now(),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', ev.created_at, 'type', ev.type, 'text', ev.text, 'facilityId', ev.facility_id) order by ev.created_at desc, ev.id desc)
                 from (select * from public.game_events where user_id = p_uid order by created_at desc, id desc limit 30) ev), '[]'),
    'version', pp.version)
  from public.player_progress pp where pp.user_id = p_uid $$;

-- ============================================================ inventory helpers
create or replace function public.di_inv_add(p_uid uuid, p_item text, p_qty int) returns void
language sql as $$
  insert into public.player_inventory(user_id, item_id, qty) values (p_uid, p_item, p_qty)
  on conflict (user_id, item_id) do update set qty = public.player_inventory.qty + excluded.qty $$;

create or replace function public.di_inv_take(p_uid uuid, p_item text, p_qty int default 1) returns void
language plpgsql as $$ begin
  update public.player_inventory set qty = qty - p_qty where user_id = p_uid and item_id = p_item and qty >= p_qty;
  if not found then perform public.di_err('item_missing', jsonb_build_object('item', p_item)); end if;
  delete from public.player_inventory where user_id = p_uid and item_id = p_item and qty = 0;
end $$;

create or replace function public.di_pay(p_uid uuid, p_amount bigint) returns void
language plpgsql as $$ begin
  if p_amount < 0 then perform public.di_err('invalid'); end if;
  update public.player_wallets set coins = coins - p_amount, updated_at = now() where user_id = p_uid and coins >= p_amount;
  if not found then perform public.di_err('not_enough_coins', jsonb_build_object('need', p_amount)); end if;
end $$;

create or replace function public.di_own_facility(p_uid uuid, p_fac text) returns public.facilities
language plpgsql as $$ declare f public.facilities; begin
  select * into f from public.facilities where id = p_fac::uuid and user_id = p_uid for update;
  if not found then perform public.di_err('facility_not_found'); end if;
  return f;
exception when invalid_text_representation then perform public.di_err('facility_not_found'); return null;
end $$;

create or replace function public.di_own_fish(p_uid uuid, p_fish text) returns public.player_fish
language plpgsql as $$ declare f public.player_fish; begin
  select * into f from public.player_fish where id = p_fish::uuid and user_id = p_uid for update;
  if not found then perform public.di_err('fish_not_found'); end if;
  return f;
exception when invalid_text_representation then perform public.di_err('fish_not_found'); return null;
end $$;

create or replace function public.di_fits(p_species text, p_kind text) returns boolean
language sql stable as $$ select habitat = 'both' or habitat = p_kind from public.fish_species where id = p_species $$;

-- ============================================================ actions
create or replace function public.di_apply(p_uid uuid, a jsonb) returns jsonb
language plpgsql as $$
declare
  typ text := a->>'type'; msg jsonb := null;
  f public.facilities; fi public.player_fish; sp record; it record; lv record; nx record; offer record; ch record;
  v double precision; n int; price bigint; qty int; pct int; h double precision; shock double precision; portion double precision;
  eaten double precision; e double precision; uneaten double precision; cnt int; eq record; nm text; newid uuid; plvl int;
begin
  select public.di_level(xp) into plvl from public.player_progress where user_id = p_uid;
  case typ
  when 'buyFish' then
    select * into sp from public.fish_species where id = a->>'speciesId' and active;
    if not found then perform public.di_err('invalid'); end if;
    if not (sp.id = any(public.di_unlockable(p_uid))) then perform public.di_err('species_locked'); end if;
    f := public.di_own_facility(p_uid, a->>'facilityId');
    if not public.di_fits(sp.id, f.kind) then perform public.di_err('wrong_habitat'); end if;
    select count(*) into cnt from public.player_fish where facility_id = f.id;
    select * into lv from public.facility_levels where kind = f.kind and level = f.level;
    if cnt >= lv.capacity then perform public.di_err('facility_full'); end if;
    perform public.di_pay(p_uid, sp.price);
    newid := public.di_new_fish(p_uid, sp.id, f.id);
    select name into nm from public.player_fish where id = newid;
    perform public.di_counter_add(p_uid, 'fishBought', 1);
    perform public.di_add_xp(p_uid, 'buy_fish');
    msg := public.di_t(nm || ' si ' || (sp.name->>'id') || ' masuk ke ' || f.name || '!', nm || ' the ' || (sp.name->>'en') || ' joined ' || f.name || '!');

  when 'sellFish' then
    fi := public.di_own_fish(p_uid, a->>'fishId');
    price := floor(public.di_market_value(fi.id) * 0.7);
    delete from public.player_fish where id = fi.id;
    update public.player_wallets set coins = coins + price where user_id = p_uid;
    perform public.di_counter_add(p_uid, 'fishSold', 1);
    perform public.di_add_xp(p_uid, 'sell_fish');
    msg := public.di_t(fi.name || ' terjual seharga ' || price || ' koin', fi.name || ' sold for ' || price || ' coins');

  when 'moveFish' then
    fi := public.di_own_fish(p_uid, a->>'fishId');
    f := public.di_own_facility(p_uid, a->>'facilityId');
    if not public.di_fits(fi.species_id, f.kind) then perform public.di_err('wrong_habitat'); end if;
    select count(*) into cnt from public.player_fish where facility_id = f.id;
    select * into lv from public.facility_levels where kind = f.kind and level = f.level;
    if cnt >= lv.capacity then perform public.di_err('facility_full'); end if;
    update public.player_fish set facility_id = f.id, stress = least(100, stress + 15) where id = fi.id;

  when 'renameFish' then
    fi := public.di_own_fish(p_uid, a->>'fishId');
    nm := left(trim(coalesce(a->>'name', '')), 20);
    if nm = '' then perform public.di_err('invalid'); end if;
    update public.player_fish set name = nm where id = fi.id;

  when 'buyItem' then
    select * into it from public.inventory_items where id = a->>'itemId';
    qty := floor(coalesce((a->>'qty')::numeric, 0));
    if not found or it.price <= 0 or qty < 1 or qty > 20 then perform public.di_err('invalid'); end if;
    if plvl < it.unlock_level then perform public.di_err('item_locked', jsonb_build_object('level', it.unlock_level)); end if;
    perform public.di_pay(p_uid, it.price::bigint * qty);
    perform public.di_inv_add(p_uid, it.id, it.pack_qty * qty);
    msg := public.di_t('Membeli ' || (it.name->>'id'), 'Bought ' || (it.name->>'en'));

  when 'sellItem' then
    select * into it from public.inventory_items where id = a->>'itemId';
    qty := floor(coalesce((a->>'qty')::numeric, 0));
    if not found or not it.sellable or qty < 1 then perform public.di_err('invalid'); end if;
    perform public.di_inv_take(p_uid, it.id, qty);
    update public.player_wallets set coins = coins + floor(it.price * 0.5) * qty where user_id = p_uid;

  when 'feed' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select * into it from public.inventory_items where id = a->>'itemId' and food is not null;
    if not found then perform public.di_err('invalid'); end if;
    select count(*) into cnt from public.player_fish pf join public.fish_species s on s.id = pf.species_id
     where pf.facility_id = f.id and (it.food->>'target' = 'all' or s.category = case when it.food->>'target' = 'predator' then 'predator' else 'ornamental' end);
    if cnt = 0 then perform public.di_err('no_eaters'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    portion := (it.food->>'nutrition')::double precision * (it.food->>'efficiency')::double precision;
    eaten := 0;
    for fi in select pf.* from public.player_fish pf join public.fish_species s on s.id = pf.species_id
               where pf.facility_id = f.id and (it.food->>'target' = 'all' or s.category = case when it.food->>'target' = 'predator' then 'predator' else 'ornamental' end)
               order by pf.acquired_at, pf.id loop
      e := least(fi.hunger, portion); eaten := eaten + e;
      update public.player_fish set
        hunger = hunger - e,
        nutrition = public.di_clamp(nutrition + (it.food->>'nutrition')::double precision * (e / portion), 0, 100),
        happiness = public.di_clamp(happiness + coalesce((it.food->>'happiness')::double precision, 0), 0, 100),
        stress = public.di_clamp(stress - coalesce((it.food->>'stress')::double precision, 0), 0, 100),
        growth_boost_hours = greatest(growth_boost_hours, coalesce((it.food->>'growth')::double precision, 0)),
        color_score = case when it.food ? 'color' then public.di_clamp(color_score + (it.food->>'color')::double precision * (e / portion), 0, 100) else color_score end
      where id = fi.id;
    end loop;
    uneaten := 1 - eaten / (portion * cnt);
    v := public.di_volume(f.kind, f.level);
    update public.facilities set waste = public.di_clamp(waste + ((it.food->>'waste')::double precision + uneaten * 12) * public.di_clamp(200 / v, 0.2, 2), 0, 100) where id = f.id;
    perform public.di_counter_add(p_uid, 'feed', 1);
    perform public.di_add_xp(p_uid, 'feed');
    msg := case when uneaten > 0.6 then public.di_t('Terlalu banyak pakan! Sisa pakan mengotori air.', 'Overfed! Leftover food is polluting the water.')
                else public.di_t('Ikan makan dengan lahap', 'The fish eat happily') end;

  when 'clean' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    h := case when f.last_cleaned_at is null then 1e9 else extract(epoch from now() - f.last_cleaned_at) / 3600 end;
    if h < 1 then perform public.di_err('cooldown', jsonb_build_object('minutes', ceil((1 - h) * 60))); end if;
    update public.facilities set cleanliness = least(100, cleanliness + 45), waste = greatest(0, waste - 10), water_quality = least(100, water_quality + 5), last_cleaned_at = now()
     where id = f.id returning cleanliness into v;
    perform public.di_counter_add(p_uid, 'clean', 1);
    perform public.di_counter_max(p_uid, 'bestCleanliness', v::numeric);
    perform public.di_add_xp(p_uid, 'clean');

  when 'waterChange' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    pct := (a->>'percent')::int;
    if pct not in (10, 25, 50) then perform public.di_err('invalid'); end if;
    h := case when f.last_water_change_at is null then 1e9 else extract(epoch from now() - f.last_water_change_at) / 3600 end;
    if h < 1 then perform public.di_err('cooldown', jsonb_build_object('minutes', ceil((1 - h) * 60))); end if;
    v := public.di_volume(f.kind, f.level);
    perform public.di_pay(p_uid, ceil(v * (pct / 100.0) * 0.02)::bigint);
    shock := abs(25 - f.temperature) * (pct / 100.0);
    update public.facilities set waste = waste * (1 - pct / 100.0),
      water_quality = least(100, water_quality + (100 - water_quality) * (pct / 100.0) * 0.6),
      temperature = temperature + (25 - temperature) * (pct / 100.0),
      cleanliness = least(100, cleanliness + pct * 0.2), last_water_change_at = now()
     where id = f.id returning cleanliness into v;
    if shock > 1.5 then update public.player_fish set stress = least(100, stress + 15) where facility_id = f.id; end if;
    perform public.di_counter_add(p_uid, 'waterChange', 1);
    perform public.di_counter_max(p_uid, 'bestCleanliness', v::numeric);
    perform public.di_add_xp(p_uid, 'water_change');

  when 'install' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select * into it from public.inventory_items where id = a->>'itemId' and equip is not null;
    if not found then perform public.di_err('invalid'); end if;
    if it.for_kind is not null and it.for_kind <> 'both' and it.for_kind <> f.kind then perform public.di_err('wrong_habitat'); end if;
    select count(*) into cnt from public.facility_equipment where facility_id = f.id;
    select * into lv from public.facility_levels where kind = f.kind and level = f.level;
    if cnt >= lv.equip_slots then perform public.di_err('no_slot'); end if;
    if it.equip->>'type' = 'heater' and exists (select 1 from public.facility_equipment e join public.inventory_items i on i.id = e.item_id where e.facility_id = f.id and i.equip->>'type' = 'heater') then
      perform public.di_err('one_heater'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    insert into public.facility_equipment(user_id, facility_id, item_id) values (p_uid, f.id, it.id);

  when 'uninstall' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    delete from public.facility_equipment where id::text = a->>'equipmentId' and facility_id = f.id returning * into eq;
    if eq is null then perform public.di_err('invalid'); end if;
    perform public.di_inv_add(p_uid, eq.item_id, 1);

  when 'toggleEquipment' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    update public.facility_equipment set is_on = not is_on where id::text = a->>'equipmentId' and facility_id = f.id;
    if not found then perform public.di_err('invalid'); end if;

  when 'upgradeEquipment' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select e.*, i.price into eq from public.facility_equipment e join public.inventory_items i on i.id = e.item_id where e.id::text = a->>'equipmentId' and e.facility_id = f.id;
    if eq is null then perform public.di_err('invalid'); end if;
    if eq.level >= 3 then perform public.di_err('max_level'); end if;
    perform public.di_pay(p_uid, ceil(eq.price * 0.5 * eq.level)::bigint);
    update public.facility_equipment set level = level + 1 where id = eq.id;

  when 'placeDecor' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select * into it from public.inventory_items where id = a->>'itemId' and decor is not null;
    if not found then perform public.di_err('invalid'); end if;
    if it.for_kind is not null and it.for_kind <> 'both' and it.for_kind <> f.kind then perform public.di_err('wrong_habitat'); end if;
    select count(*) into cnt from public.facility_decorations where facility_id = f.id;
    select * into lv from public.facility_levels where kind = f.kind and level = f.level;
    if cnt >= lv.decor_slots then perform public.di_err('no_slot'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    insert into public.facility_decorations(user_id, facility_id, item_id, position)
      values (p_uid, f.id, it.id, coalesce((select max(position) + 1 from public.facility_decorations where facility_id = f.id), 0));

  when 'removeDecor' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    n := (a->>'index')::int;
    select * into eq from public.facility_decorations where facility_id = f.id order by position offset n limit 1;
    if eq is null then perform public.di_err('invalid'); end if;
    delete from public.facility_decorations where id = eq.id;
    perform public.di_inv_add(p_uid, eq.item_id, 1);

  when 'treat' then
    fi := public.di_own_fish(p_uid, a->>'fishId');
    select * into it from public.inventory_items where id = a->>'itemId' and treat is not null;
    if not found then perform public.di_err('invalid'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    update public.player_fish set health = least(100, health + coalesce((it.treat->>'health')::numeric, 0)),
      stress = greatest(0, stress - coalesce((it.treat->>'stress')::numeric, 0)),
      sick = case when coalesce((it.treat->>'cure')::boolean, false) then false else sick end
     where id = fi.id;
    perform public.di_counter_add(p_uid, 'treatments', 1);
    perform public.di_add_xp(p_uid, 'treat');
    msg := public.di_t(fi.name || ' dirawat', fi.name || ' treated');

  when 'upgradeFacility' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    if f.level >= 5 then perform public.di_err('max_level'); end if;
    select * into nx from public.facility_levels where kind = f.kind and level = f.level + 1;
    if plvl < nx.required_level then perform public.di_err('level_required', jsonb_build_object('level', nx.required_level)); end if;
    perform public.di_pay(p_uid, nx.upgrade_cost);
    update public.facilities set level = level + 1 where id = f.id;
    perform public.di_counter_add(p_uid, 'upgrades', 1);
    perform public.di_add_xp(p_uid, 'upgrade');
    msg := public.di_t(f.name || ' naik ke level ' || (f.level + 1) || '! Muat ' || nx.capacity || ' ikan.', f.name || ' reached level ' || (f.level + 1) || '! Holds ' || nx.capacity || ' fish.');

  when 'buyFacility' then
    if a->>'kind' not in ('aquarium', 'pond') then perform public.di_err('invalid'); end if;
    select count(*) into cnt from public.facilities where user_id = p_uid and kind = a->>'kind';
    select * into offer from public.extra_facility_offers where kind = a->>'kind' and idx = cnt;
    if not found then perform public.di_err('max_facilities'); end if;
    if plvl < offer.required_level then perform public.di_err('level_required', jsonb_build_object('level', offer.required_level)); end if;
    perform public.di_pay(p_uid, offer.cost);
    perform public.di_new_facility(p_uid, a->>'kind', (case when a->>'kind' = 'pond' then 'Kolam ' else 'Akuarium ' end) || (cnt + 1));
    perform public.di_add_xp(p_uid, 'upgrade');

  when 'renameFacility' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    nm := left(trim(coalesce(a->>'name', '')), 30);
    if nm = '' then perform public.di_err('invalid'); end if;
    update public.facilities set name = nm where id = f.id;

  when 'claimChallenge' then
    select * into ch from public.challenge_definitions where id = a->>'challengeId';
    if not found then perform public.di_err('invalid'); end if;
    case public.di_challenge_status(p_uid, ch.id)
      when 'claimed' then perform public.di_err('already_claimed');
      when 'completed' then null;
      else perform public.di_err('not_completed');
    end case;
    insert into public.player_challenges(user_id, challenge_id) values (p_uid, ch.id);  -- PK blocks duplicates even under races
    update public.player_wallets set coins = coins + coalesce((ch.reward->>'coins')::int, 0) where user_id = p_uid;
    if coalesce((ch.reward->>'xp')::int, 0) > 0 then perform public.di_add_xp(p_uid, 'challenge', (ch.reward->>'xp')::int); end if;
    for eq in select * from jsonb_to_recordset(coalesce(ch.reward->'items', '[]'::jsonb)) as x("itemId" text, qty int) loop
      perform public.di_inv_add(p_uid, eq."itemId", eq.qty);
    end loop;
    msg := public.di_t('Tantangan "' || (ch.name->>'id') || '" selesai!', 'Challenge "' || (ch.name->>'en') || '" complete!');

  when 'saveSettings' then
    if a->'settings'->>'quality' not in ('low', 'medium', 'high', 'ultra') or a->'settings'->>'lang' not in ('id', 'en') then perform public.di_err('invalid'); end if;
    update public.player_progress set settings = jsonb_build_object(
      'quality', a->'settings'->>'quality',
      'sound', public.di_clamp(coalesce((a->'settings'->>'sound')::double precision, 0.7), 0, 1),
      'music', public.di_clamp(coalesce((a->'settings'->>'music')::double precision, 0.4), 0, 1),
      'cameraSpeed', public.di_clamp(coalesce((a->'settings'->>'cameraSpeed')::double precision, 1), 0.5, 2),
      'invertZoom', coalesce((a->'settings'->>'invertZoom')::boolean, false),
      'lang', a->'settings'->>'lang') where user_id = p_uid;

  when 'updateProfile' then
    nm := left(trim(coalesce(a->>'username', '')), 24);
    if char_length(nm) < 3 then perform public.di_err('invalid'); end if;
    update public.profiles set username = nm, updated_at = now(),
      avatar = case when exists (select 1 from public.fish_species where id = a->>'avatar') then a->>'avatar' else avatar end
     where user_id = p_uid;

  else perform public.di_err('invalid');
  end case;
  return msg;
end $$;

-- ============================================================ public RPCs
create or replace function public.game_load(p_username text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := public.di_uid(); meta_name text;
begin
  select raw_user_meta_data->>'username' into meta_name from auth.users where id = u;
  perform public.di_ensure_player(u, coalesce(p_username, meta_name, 'Pemain'));
  perform public.di_simulate(u);
  perform public.di_post_action(u);
  return public.di_state(u);
end $$;

create or replace function public.game_sync() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := public.di_uid();
begin
  if not exists (select 1 from public.player_progress where user_id = u) then perform public.di_err('no_save'); end if;
  perform public.di_simulate(u);
  perform public.di_post_action(u);
  return public.di_state(u);
end $$;

create or replace function public.game_act(p_action jsonb, p_client_action_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare u uuid := public.di_uid(); before bigint; after bigint; msg jsonb; recent int;
begin
  if p_client_action_id is null or char_length(p_client_action_id) not between 8 and 64 then perform public.di_err('invalid'); end if;
  if jsonb_typeof(p_action) <> 'object' or octet_length(p_action::text) > 4000 then perform public.di_err('invalid'); end if;
  -- serialise this player's actions
  select coins into before from public.player_wallets where user_id = u for update;
  if not found then perform public.di_err('no_save'); end if;
  -- idempotent retry: the same client action id is applied at most once
  if exists (select 1 from public.game_transactions where user_id = u and client_action_id = p_client_action_id) then
    return jsonb_build_object('state', public.di_state(u), 'message', null, 'duplicate', true);
  end if;
  select count(*) into recent from public.game_transactions where user_id = u and created_at > now() - interval '1 minute';
  if recent >= 120 then perform public.di_err('rate_limited'); end if;

  perform public.di_simulate(u);
  msg := public.di_apply(u, p_action);
  perform public.di_post_action(u);
  update public.player_progress set version = version + 1, updated_at = now() where user_id = u;
  select coins into after from public.player_wallets where user_id = u;
  insert into public.game_transactions(user_id, client_action_id, action, payload, coins_before, coins_after)
  values (u, p_client_action_id, p_action->>'type', p_action, before, after);
  return jsonb_build_object('state', public.di_state(u), 'message', msg);
end $$;

-- Lock down: internal helpers are not callable by clients.
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 'di\_%' or p.proname like 'game\_%') loop
    execute format('revoke all on function %s from public', r.sig);
    execute format('revoke all on function %s from anon', r.sig);
    execute format('revoke all on function %s from authenticated', r.sig);
  end loop;
end $$;
grant execute on function public.game_load(text) to authenticated;
grant execute on function public.game_sync() to authenticated;
grant execute on function public.game_act(jsonb, text) to authenticated;
