-- Dunia Ikan v1.2: more aquariums and ponds.
-- Offers (cost / level) come from 20261219000008_catalog_v3.sql. A bought facility now comes with a basic filter
-- (sponge + ceramic) whose bacteria still have to grow (the tank must cycle). Mirrors src/core/rules.ts 'buyFacility'.

do $$ begin
  if not exists (select 1 from pg_proc where proname = 'di_apply_v2' and pronamespace = 'public'::regnamespace) then
    alter function public.di_apply(uuid, jsonb) rename to di_apply_v2;
  end if;
end $$;

create or replace function public.di_apply(p_uid uuid, a jsonb) returns jsonb
language plpgsql as $$
declare
  typ text := a->>'type'; msg jsonb := null; cnt int; offer record; plvl int; nid uuid; nm text;
begin
  if typ = 'buyFacility' then
    if coalesce(a->>'kind', '') not in ('aquarium', 'pond') then perform public.di_err('invalid'); end if;
    select count(*) into cnt from public.facilities where user_id = p_uid and kind = a->>'kind';
    select * into offer from public.extra_facility_offers where kind = a->>'kind' and idx = cnt;
    if not found then perform public.di_err('max_facilities'); end if;
    select public.di_level(xp) into plvl from public.player_progress where user_id = p_uid;
    if plvl < offer.required_level then perform public.di_err('level_required', jsonb_build_object('level', offer.required_level)); end if;
    perform public.di_pay(p_uid, offer.cost);
    nm := (case when a->>'kind' = 'pond' then 'Kolam ' else 'Akuarium ' end) || (cnt + 1);
    nid := public.di_new_facility(p_uid, a->>'kind', nm);
    insert into public.facility_equipment(user_id, facility_id, item_id, level, is_on, media)
      values (p_uid, nid, 'filter_basic', 1, true,
              '[{"itemId":"media_sponge","clog":0,"life":100},{"itemId":"media_ceramic","clog":0,"life":100}]'::jsonb);
    perform public.di_add_xp(p_uid, 'upgrade');
    return public.di_t(nm || ' siap! Filter dasar terpasang. Air baru belum punya bakteri baik: mulai dengan sedikit ikan atau pakai bakteri botolan.',
                       nm || ' is ready! A basic filter is installed. New water has no good bacteria yet: start with a few fish or use bottled bacteria.');
  end if;
  return public.di_apply_v2(p_uid, a);
end $$;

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
