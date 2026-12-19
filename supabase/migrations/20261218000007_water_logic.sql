-- DUNIA IKAN v1.1 — water chemistry and filter media: server rules.
-- Mirrors src/core/sim.ts (equipmentStats, stepFacility) and src/core/rules.ts (new actions).
-- scripts/parity.ts checks that both give the same numbers.

-- ============================================================ helpers
create or replace function public.di_num(p text) returns double precision
language plpgsql immutable as $$ begin return p::double precision; exception when others then return null; end $$;

-- Equipment, filter media and decoration effects for one facility.
drop function if exists public.di_fac_stats(uuid);
create or replace function public.di_fac_stats(p_fac uuid, out v double precision, out mech_eff double precision, out bio_cap double precision,
  out carbon boolean, out aeration double precision, out heat_target double precision, out heat_mode text,
  out decor_happy double precision, out decor_o2 double precision, out plants int)
language plpgsql stable as $$
declare f record; e record; m jsonb; md jsonb; ap double precision := 0; mult double precision; n int;
  avg_clog double precision; flow double precision; eff double precision; mech double precision; surf double precision;
begin
  select * into f from public.facilities where id = p_fac;
  v := public.di_volume(f.kind, f.level);
  mech_eff := 0; bio_cap := case when f.kind = 'pond' then 80 else 10 end; carbon := false; heat_target := null; heat_mode := null;
  for e in select fe.level, fe.media, fe.setting, i.equip from public.facility_equipment fe join public.inventory_items i on i.id = fe.item_id
            where fe.facility_id = p_fac and fe.is_on and i.equip is not null order by fe.created_at, fe.id loop
    mult := 1 + 0.25 * (e.level - 1);
    if e.equip->>'type' = 'filter' then
      n := jsonb_array_length(e.media);
      avg_clog := 0;
      if n > 0 then
        for m in select x from jsonb_array_elements(e.media) x loop avg_clog := avg_clog + (m->>'clog')::double precision; end loop;
        avg_clog := avg_clog / n;
      end if;
      flow := (e.equip->>'power')::double precision * mult * (1 - (0.6 * avg_clog) / 100);
      eff := flow / (2 * v);
      mech := 0.15; surf := 0;
      for m in select x from jsonb_array_elements(e.media) x loop
        select i.media into md from public.inventory_items i where i.id = m->>'itemId';
        if md is null then continue; end if;
        mech := greatest(mech, (md->>'mech')::double precision);
        surf := surf + (md->>'surface')::double precision;
        if md->>'kind' = 'carbon' and (m->>'life')::double precision > 0 then carbon := true; end if;
      end loop;
      mech_eff := mech_eff + least(1, eff) * mech;
      bio_cap := bio_cap + surf;
    elsif e.equip->>'type' = 'aerator' then
      ap := ap + (e.equip->>'power')::double precision * mult;
    elsif e.equip->>'type' = 'heater' then
      heat_target := coalesce(e.setting, (e.equip->>'power')::double precision);
      heat_mode := coalesce(e.equip->>'mode', 'heat');
    end if;
  end loop;
  select least(15, coalesce(sum((i.decor->>'happiness')::double precision), 0)),
         least(20, coalesce(sum(coalesce((i.decor->>'oxygen')::double precision, 0)), 0)),
         count(*) filter (where i.decor->>'model' in ('plant', 'lily'))
    into decor_happy, decor_o2, plants
    from public.facility_decorations d join public.inventory_items i on i.id = d.item_id
   where d.facility_id = p_fac;
  mech_eff := public.di_clamp(mech_eff, 0, 1.5);
  aeration := public.di_clamp((ap / v) * 30, 0, 40);
end $$;

create or replace function public.di_bio_cap(p_fac uuid) returns double precision
language sql stable as $$ select (public.di_fac_stats(p_fac)).bio_cap $$;

-- Bacteria colony growth toward the capacity of the filter surfaces (see grow() in sim.ts).
create or replace function public.di_grow(b double precision, cap double precision, food double precision, rate double precision, tf double precision, dt double precision)
returns double precision language plpgsql immutable as $$
begin
  if b > cap then return b - (b - cap) * least(1, 0.1 * dt); end if;
  b := b + rate * b * (1 - b / cap) * food * tf * dt;
  b := b - 0.003 * b * (1 - food) * dt;
  return greatest(0.5, b);
end $$;

-- ============================================================ simulation step
create or replace function public.di_step_facility(p_fac uuid, p_dt double precision, p_at timestamptz, p_rng boolean default true) returns jsonb
language plpgsql as $$
declare
  f record; st record; r record; p record; prey record; e record; m jsonb; md jsonb; arr jsonb; idx int; n int;
  waste_in double precision; o2use double precision; space_need double precision; am_mass double precision;
  surface double precision; amb double precision; t_target double precision; o2_target double precision; q_target double precision;
  algae double precision; tf double precision; o2f double precision; rem double precision; c1 double precision; c2 double precision;
  am_tox double precision; ph_dev double precision; mult double precision; avg_clog double precision; effc double precision;
  life double precision; clog double precision;
  crowd double precision; space_factor double precision; meta_t double precision;
  ts double precision; suit double precision; compat double precision; s_target double precision; bad int;
  h_target double precision; e_target double precision; g double precision;
  hunger double precision; nutrition double precision; boost double precision; stress double precision; health double precision;
  happiness double precision; energy double precision; size double precision; sick boolean; before text; after text;
  ev jsonb := '[]'::jsonb;
begin
  select * into f from public.facilities where id = p_fac for update;
  st := public.di_fac_stats(p_fac);
  select coalesce(sum(pf.size_cm * sp.waste_factor), 0), coalesce(sum(pf.size_cm * 0.4), 0), coalesce(sum(pf.size_cm * sp.space_l_per_cm), 0),
         coalesce(sum(pf.size_cm * sp.waste_factor * 5), 0)
    into waste_in, o2use, space_need, am_mass
    from public.player_fish pf join public.fish_species sp on sp.id = pf.species_id where pf.facility_id = p_fac;
  waste_in := waste_in * 100 / st.v;
  o2use := o2use * 100 / st.v;
  surface := case when f.kind = 'pond' then 60 else 45 end;

  -- water
  f.waste := public.di_clamp(f.waste + (waste_in - f.waste * 0.15 * st.mech_eff - st.plants * 0.3) * p_dt, 0, 100);
  algae := (0.4 + (case when f.kind = 'pond' then 8 else f.light_hours end) * 0.075) * (1 + f.nitrate / 100) * (case when st.carbon then 0.85 else 1 end);
  f.cleanliness := public.di_clamp(f.cleanliness - (0.8 + waste_in * 0.3) * (1 - least(0.5, st.mech_eff * 0.3)) * algae * p_dt, 0, 100);
  amb := public.di_ambient(f.kind, p_at);
  t_target := case when st.heat_target is null then amb when st.heat_mode = 'cool' then least(amb, st.heat_target) else greatest(amb, st.heat_target) end;
  f.temperature := public.di_approach(f.temperature, t_target, 0.25, p_dt);
  o2_target := public.di_clamp(surface + st.aeration + st.decor_o2 - o2use - greatest(0, f.temperature - 28) * 3, 5, 100);
  f.oxygen := public.di_clamp(public.di_approach(f.oxygen, o2_target, 0.5, p_dt), 0, 100);

  -- nitrogen cycle
  tf := public.di_clamp((f.temperature - 8) / 18, 0.2, 1.2);
  o2f := public.di_clamp(f.oxygen / 40, 0.2, 1);
  f.ammonia := f.ammonia + (am_mass / st.v + f.waste * 0.0003) * p_dt;
  f.ammonia := f.ammonia - least(f.ammonia, ((st.plants * 0.3) / st.v) * p_dt);
  for e in select fe.id, fe.media from public.facility_equipment fe join public.inventory_items i on i.id = fe.item_id
            where fe.facility_id = p_fac and fe.is_on and i.equip->>'type' = 'filter' order by fe.created_at, fe.id loop
    arr := '[]'::jsonb; n := jsonb_array_length(e.media);
    for idx in 0 .. n - 1 loop
      m := e.media->idx;
      select i.media into md from public.inventory_items i where i.id = m->>'itemId';
      if md->>'kind' = 'zeolite' and (m->>'life')::double precision > 0 then
        rem := least(f.ammonia, (4 * p_dt) / st.v);
        f.ammonia := f.ammonia - rem;
        m := jsonb_set(m, '{life}', to_jsonb(greatest(0, (m->>'life')::double precision - (rem * st.v) / 4)));
      end if;
      arr := arr || jsonb_build_array(m);
    end loop;
    update public.facility_equipment set media = arr where id = e.id;
  end loop;
  f.bacteria_a := public.di_grow(f.bacteria_a, st.bio_cap, public.di_clamp(f.ammonia / 0.1, 0, 1), 0.04, tf, p_dt);
  c1 := least(f.ammonia, ((0.5 * f.bacteria_a) / st.v) * tf * o2f * p_dt);
  f.ammonia := f.ammonia - c1; f.nitrite := f.nitrite + c1;
  f.bacteria_n := public.di_grow(f.bacteria_n, st.bio_cap, public.di_clamp(f.nitrite / 0.1, 0, 1), 0.025, tf, p_dt);
  c2 := least(f.nitrite, ((0.5 * f.bacteria_n) / st.v) * tf * o2f * p_dt);
  f.nitrite := f.nitrite - c2; f.nitrate := f.nitrate + c2 * 1.35;
  f.nitrate := f.nitrate - least(f.nitrate, ((st.plants * 0.5) / st.v) * p_dt);
  f.ph := public.di_approach(f.ph - c1 * 0.08, 7.4, 0.01, p_dt);
  for e in select fe.id, fe.level, fe.media, i.equip from public.facility_equipment fe join public.inventory_items i on i.id = fe.item_id
            where fe.facility_id = p_fac and fe.is_on and i.equip->>'type' = 'filter' order by fe.created_at, fe.id loop
    n := jsonb_array_length(e.media);
    mult := 1 + 0.25 * (e.level - 1);
    avg_clog := 0;
    if n > 0 then
      for m in select x from jsonb_array_elements(e.media) x loop avg_clog := avg_clog + (m->>'clog')::double precision; end loop;
      avg_clog := avg_clog / n;
    end if;
    effc := least(1, ((e.equip->>'power')::double precision * mult * (1 - (0.6 * avg_clog) / 100)) / (2 * st.v));
    arr := '[]'::jsonb;
    for idx in 0 .. n - 1 loop
      m := e.media->idx;
      select i.media into md from public.inventory_items i where i.id = m->>'itemId';
      if md is not null then
        life := (m->>'life')::double precision; clog := (m->>'clog')::double precision;
        if md->>'kind' in ('buffer', 'acid') and life > 0 then f.ph := public.di_approach(f.ph, (md->>'phTarget')::double precision, 0.02, p_dt); end if;
        if md ? 'lifeHours' then life := greatest(0, life - (p_dt / (md->>'lifeHours')::double precision) * 100); end if;
        clog := least(100, clog + (md->>'clogRate')::double precision * (0.3 + f.waste * 0.02) * effc * p_dt);
        m := jsonb_build_object('itemId', m->>'itemId', 'clog', clog, 'life', life);
      end if;
      arr := arr || jsonb_build_array(m);
    end loop;
    update public.facility_equipment set media = arr where id = e.id;
  end loop;
  f.ph := public.di_clamp(f.ph, 5.5, 9);
  am_tox := f.ammonia * power(10, public.di_clamp(f.ph - 7.5, -1, 1));
  q_target := public.di_clamp(100 - f.waste * 0.7 - (100 - f.cleanliness) * 0.2 - least(40, am_tox * 40) - least(30, f.nitrite * 25)
    - greatest(0, f.nitrate - 20) * 0.3 - (case when f.oxygen < 40 then (40 - f.oxygen) * 0.3 else 0 end) + (case when st.carbon then 5 else 0 end), 0, 100);
  f.water_quality := public.di_clamp(public.di_approach(f.water_quality, q_target, 0.3, p_dt), 0, 100);
  update public.facilities set waste = f.waste, cleanliness = f.cleanliness, temperature = f.temperature, oxygen = f.oxygen, water_quality = f.water_quality,
    ammonia = f.ammonia, nitrite = f.nitrite, nitrate = f.nitrate, ph = f.ph, bacteria_a = f.bacteria_a, bacteria_n = f.bacteria_n where id = p_fac;

  -- fish
  crowd := space_need / st.v;
  space_factor := case when crowd <= 1 then 1 else greatest(0.3, 1 / crowd) end;
  meta_t := public.di_clamp((f.temperature - 15) / 11, 0.3, 1.3);

  for r in select pf.*, sp.max_size_cm, sp.temp_min, sp.temp_max, sp.ph_min, sp.ph_max, sp.metabolism, sp.growth_cm_per_day, sp.aggression as agg, sp.family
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
    ph_dev := greatest(0, r.ph_min - f.ph, f.ph - r.ph_max);
    s_target := public.di_clamp((1 - suit) * 70 + compat * 40 + (case when hunger > 70 then (hunger - 70) * 0.8 else 0 end)
      + least(40, am_tox * 25) + least(30, f.nitrite * 20) + greatest(0, f.nitrate - 40) * 0.3 + least(30, ph_dev * 20), 0, 100);
    stress := public.di_clamp(public.di_approach(r.stress, s_target, 0.3, p_dt), 0, 100);
    bad := (case when f.water_quality < 35 then 1 else 0 end) + (case when f.oxygen < 30 then 1 else 0 end)
         + (case when hunger > 85 then 1 else 0 end) + (case when stress > 60 then 1 else 0 end) + (case when ts < 0.5 then 1 else 0 end)
         + (case when am_tox > 0.5 then 1 else 0 end) + (case when f.nitrite > 1 then 1 else 0 end) + (case when f.nitrate > 100 then 1 else 0 end)
         + (case when ph_dev > 0.8 then 1 else 0 end);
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

-- ============================================================ world creation & state
create or replace function public.di_new_facility(p_uid uuid, p_kind text, p_name text) returns uuid
language sql as $$
  insert into public.facilities(user_id, kind, name, oxygen, temperature, nitrate, chem_ready)
  values (p_uid, p_kind, p_name, case when p_kind = 'pond' then 75 else 70 end, case when p_kind = 'pond' then 27 else 25 end, 10, true)
  returning id $$;

-- A facility whose filter has been running for weeks (starter tanks, and existing tanks at upgrade time).
create or replace function public.di_mature(p_fac uuid) returns void
language plpgsql as $$ declare cap double precision; begin
  cap := public.di_bio_cap(p_fac);
  update public.facilities set bacteria_a = cap * 0.8, bacteria_n = cap * 0.8, nitrate = 10, chem_ready = true where id = p_fac;
end $$;

do $$ begin
  if exists (select 1 from pg_proc where proname = 'di_ensure_player' and pronamespace = 'public'::regnamespace)
     and not exists (select 1 from pg_proc where proname = 'di_ensure_player_v1' and pronamespace = 'public'::regnamespace) then
    alter function public.di_ensure_player(uuid, text) rename to di_ensure_player_v1;
  end if;
  if not exists (select 1 from pg_proc where proname = 'di_state_v1' and pronamespace = 'public'::regnamespace) then
    alter function public.di_state(uuid) rename to di_state_v1;
  end if;
  if not exists (select 1 from pg_proc where proname = 'di_apply_v1' and pronamespace = 'public'::regnamespace) then
    alter function public.di_apply(uuid, jsonb) rename to di_apply_v1;
  end if;
end $$;

create or replace function public.di_ensure_player(p_uid uuid, p_username text) returns void
language plpgsql as $$
declare fac record;
begin
  if exists (select 1 from public.player_progress where user_id = p_uid) then return; end if;
  perform public.di_ensure_player_v1(p_uid, p_username);
  for fac in select id, kind from public.facilities where user_id = p_uid loop
    update public.facility_equipment fe set media = case when fac.kind = 'pond'
        then '[{"itemId":"media_sponge","clog":0,"life":100},{"itemId":"media_bioball","clog":0,"life":100}]'::jsonb
        else '[{"itemId":"media_sponge","clog":0,"life":100},{"itemId":"media_ceramic","clog":0,"life":100}]'::jsonb end
      from public.inventory_items i where i.id = fe.item_id and fe.facility_id = fac.id and i.equip->>'type' = 'filter';
    perform public.di_mature(fac.id);
  end loop;
  perform public.di_inv_add(p_uid, 'water_conditioner', 10);
end $$;

create or replace function public.di_state(p_uid uuid) returns jsonb
language sql stable as $$
  select jsonb_set(s, '{facilities}', coalesce((
    select jsonb_agg(x || jsonb_build_object(
        'ammonia', f.ammonia, 'nitrite', f.nitrite, 'nitrate', f.nitrate, 'ph', f.ph, 'bacteriaA', f.bacteria_a, 'bacteriaN', f.bacteria_n, 'lightHours', f.light_hours,
        'equipment', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'itemId', e.item_id, 'level', e.level, 'on', e.is_on, 'setting', e.setting, 'media', e.media)
                                 order by e.created_at, e.id) from public.facility_equipment e where e.facility_id = f.id), '[]'::jsonb)) order by t.ord)
      from jsonb_array_elements(s->'facilities') with ordinality as t(x, ord) join public.facilities f on f.id = (t.x->>'id')::uuid), '[]'::jsonb))
  from (select public.di_state_v1(p_uid) as s) q where s is not null $$;

-- ============================================================ actions
create or replace function public.di_filter(p_fac uuid, p_eq text) returns public.facility_equipment
language plpgsql as $$ declare r public.facility_equipment; begin
  select fe.* into r from public.facility_equipment fe join public.inventory_items i on i.id = fe.item_id
   where fe.id::text = p_eq and fe.facility_id = p_fac and i.equip->>'type' = 'filter' for update of fe;
  if not found then perform public.di_err('invalid'); end if;
  return r;
end $$;

-- Bacteria on one media piece die (fraction 0..1) when it is removed or rinsed in tap water.
create or replace function public.di_lose_bacteria(p_fac uuid, p_on boolean, p_media_item text, p_fraction double precision) returns void
language plpgsql as $$ declare sf double precision; share double precision; begin
  select coalesce((media->>'surface')::double precision, 0) into sf from public.inventory_items where id = p_media_item;
  if not p_on or coalesce(sf, 0) <= 0 then return; end if;
  share := least(1, sf / public.di_bio_cap(p_fac)) * p_fraction;
  update public.facilities set bacteria_a = bacteria_a * (1 - share), bacteria_n = bacteria_n * (1 - share) where id = p_fac;
end $$;

create or replace function public.di_apply(p_uid uuid, a jsonb) returns jsonb
language plpgsql as $$
declare
  typ text := a->>'type'; msg jsonb := null;
  f public.facilities; eq record; fe_row public.facility_equipment; it record; m jsonb; arr jsonb; idx int; n int; slots int; i int;
  v double precision; pct int; k double precision; h double precision; shock double precision; use_cond boolean; val double precision; cap double precision;
begin
  case typ
  when 'waterChange' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    pct := (a->>'percent')::int;
    if pct not in (10, 25, 50) then perform public.di_err('invalid'); end if;
    h := case when f.last_water_change_at is null then 1e9 else extract(epoch from now() - f.last_water_change_at) / 3600 end;
    if h < 1 then perform public.di_err('cooldown', jsonb_build_object('minutes', ceil((1 - h) * 60))); end if;
    use_cond := coalesce((a->>'conditioner')::boolean, true);
    if use_cond and not exists (select 1 from public.player_inventory where user_id = p_uid and item_id = 'water_conditioner' and qty >= 1) then
      perform public.di_err('item_missing', jsonb_build_object('item', 'water_conditioner')); end if;
    v := public.di_volume(f.kind, f.level);
    perform public.di_pay(p_uid, ceil(v * (pct / 100.0) * 0.02)::bigint);
    if use_cond then perform public.di_inv_take(p_uid, 'water_conditioner', 1); end if;
    k := pct / 100.0;
    shock := abs(25 - f.temperature) * k;
    update public.facilities set waste = waste * (1 - k), ammonia = ammonia * (1 - k), nitrite = nitrite * (1 - k), nitrate = nitrate * (1 - k),
      ph = ph + (7.4 - ph) * k,
      water_quality = least(100, water_quality + (100 - water_quality) * k * 0.6),
      temperature = temperature + (25 - temperature) * k,
      cleanliness = least(100, cleanliness + pct * 0.2), last_water_change_at = now(),
      bacteria_a = case when use_cond then bacteria_a else bacteria_a * (1 - 0.6 * k) end,
      bacteria_n = case when use_cond then bacteria_n else bacteria_n * (1 - 0.6 * k) end
     where id = f.id returning cleanliness into v;
    if shock > 1.5 then update public.player_fish set stress = least(100, stress + 15) where facility_id = f.id; end if;
    if not use_cond then
      update public.player_fish set stress = least(100, stress + 10 * (pct / 25.0)) where facility_id = f.id;
      msg := public.di_t('Air keran tanpa penetral: klorin membunuh sebagian bakteri baik dan ikan stres.', 'Untreated tap water: chlorine killed some good bacteria and stressed the fish.');
    end if;
    perform public.di_counter_add(p_uid, 'waterChange', 1);
    perform public.di_counter_max(p_uid, 'bestCleanliness', v::numeric);
    perform public.di_add_xp(p_uid, 'water_change');

  when 'addMedia' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    fe_row := public.di_filter(f.id, a->>'equipmentId'); select fe_row.* into eq;
    select * into it from public.inventory_items where id = a->>'itemId' and media is not null;
    if not found then perform public.di_err('invalid'); end if;
    select coalesce((equip->>'slots')::int, 2) into slots from public.inventory_items where id = eq.item_id;
    if jsonb_array_length(eq.media) >= slots then perform public.di_err('no_slot'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    update public.facility_equipment set media = media || jsonb_build_array(jsonb_build_object('itemId', it.id, 'clog', 0, 'life', 100)) where id = eq.id;

  when 'removeMedia' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    fe_row := public.di_filter(f.id, a->>'equipmentId'); select fe_row.* into eq;
    idx := public.di_num(a->>'slot')::int;
    if idx is null or idx < 0 or idx >= jsonb_array_length(eq.media) then perform public.di_err('invalid'); end if;
    m := eq.media->idx;
    perform public.di_lose_bacteria(f.id, eq.is_on, m->>'itemId', 1);
    update public.facility_equipment set media = media - idx where id = eq.id;
    if exists (select 1 from public.inventory_items where id = m->>'itemId' and coalesce((media->>'durable')::boolean, false)) then
      perform public.di_inv_add(p_uid, m->>'itemId', 1); end if;

  when 'rinseMedia' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    fe_row := public.di_filter(f.id, a->>'equipmentId'); select fe_row.* into eq;
    idx := public.di_num(a->>'slot')::int;
    if idx is null or idx < 0 or idx >= jsonb_array_length(eq.media) or a->>'water' not in ('tank', 'tap') then perform public.di_err('invalid'); end if;
    m := eq.media->idx;
    if not exists (select 1 from public.inventory_items where id = m->>'itemId' and coalesce((media->>'durable')::boolean, false)) then
      perform public.di_err('not_rinsable'); end if;
    perform public.di_lose_bacteria(f.id, eq.is_on, m->>'itemId', case when a->>'water' = 'tap' then 0.9 else 0.1 end);
    update public.facility_equipment set media = jsonb_set(media, array[idx::text, 'clog'],
        to_jsonb(case when a->>'water' = 'tap' then 0 else (m->>'clog')::double precision * 0.15 end)) where id = eq.id;
    msg := case when a->>'water' = 'tap'
      then public.di_t('Media bersih total, tapi klorin air keran membunuh bakteri di dalamnya.', 'Media fully clean, but tap chlorine killed the bacteria living in it.')
      else public.di_t('Media dibilas dengan air akuarium. Bakteri tetap aman.', 'Media rinsed in tank water. Bacteria stay safe.') end;

  when 'setThermostat' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select fe.id, i.equip into eq from public.facility_equipment fe join public.inventory_items i on i.id = fe.item_id
     where fe.id::text = a->>'equipmentId' and fe.facility_id = f.id and i.equip->>'type' = 'heater';
    val := public.di_num(a->>'value');
    if eq is null or val is null or val = 'NaN'::double precision or val in ('Infinity'::double precision, '-Infinity'::double precision) then perform public.di_err('invalid'); end if;
    update public.facility_equipment set setting = public.di_clamp(round((val * 2)::numeric)::double precision / 2,
        coalesce((eq.equip->>'min')::double precision, 16), coalesce((eq.equip->>'max')::double precision, 32)) where id = eq.id;

  when 'setLight' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    val := public.di_num(a->>'hours');
    if f.kind <> 'aquarium' or val is null or val = 'NaN'::double precision or val in ('Infinity'::double precision, '-Infinity'::double precision) then perform public.di_err('invalid'); end if;
    update public.facilities set light_hours = public.di_clamp(round(val::numeric)::double precision, 0, 14)::int where id = f.id;

  when 'useWater' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select * into it from public.inventory_items where id = a->>'itemId' and water ? 'bacteria';
    if not found then perform public.di_err('invalid'); end if;
    perform public.di_inv_take(p_uid, it.id, 1);
    cap := public.di_bio_cap(f.id);
    update public.facilities set bacteria_a = least(cap, bacteria_a + cap * (it.water->>'bacteria')::double precision),
                                 bacteria_n = least(cap, bacteria_n + cap * (it.water->>'bacteria')::double precision) where id = f.id;
    msg := public.di_t('Bakteri baik ditambahkan', 'Good bacteria added');

  when 'uninstall' then
    f := public.di_own_facility(p_uid, a->>'facilityId');
    select fe.* into eq from public.facility_equipment fe where fe.id::text = a->>'equipmentId' and fe.facility_id = f.id;
    if found then
      n := jsonb_array_length(eq.media);
      for i in reverse n - 1 .. 0 loop
        m := eq.media->i;
        perform public.di_lose_bacteria(f.id, eq.is_on, m->>'itemId', 1);
        if exists (select 1 from public.inventory_items where id = m->>'itemId' and coalesce((media->>'durable')::boolean, false)) then
          perform public.di_inv_add(p_uid, m->>'itemId', 1); end if;
      end loop;
    end if;
    msg := public.di_apply_v1(p_uid, a);

  else
    msg := public.di_apply_v1(p_uid, a);
  end case;
  return msg;
end $$;

-- ============================================================ migrate existing worlds
do $$ declare fac record; u uuid; begin
  for fac in select id, user_id, kind from public.facilities where not chem_ready loop
    update public.facility_equipment fe set media = '[{"itemId":"media_sponge","clog":0,"life":100},{"itemId":"media_ceramic","clog":0,"life":100}]'::jsonb
      from public.inventory_items i where i.id = fe.item_id and fe.facility_id = fac.id and i.equip->>'type' = 'filter' and fe.media = '[]'::jsonb;
    perform public.di_mature(fac.id);
  end loop;
end $$;
-- one-time gift of water conditioner to players who existed before this update
insert into public.player_inventory(user_id, item_id, qty)
  select pp.user_id, 'water_conditioner', 10 from public.player_progress pp
  where not exists (select 1 from public.player_inventory pi where pi.user_id = pp.user_id and pi.item_id = 'water_conditioner')
on conflict (user_id, item_id) do nothing;

-- ============================================================ lock down again (new functions)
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
