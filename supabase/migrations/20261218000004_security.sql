-- DUNIA IKAN — Row Level Security.
-- Catalog tables: readable by everyone. Player tables: a player can SELECT only their own rows.
-- There are NO insert/update/delete policies for players: every write goes through game_act()/game_load().

do $$ declare t text; begin
  foreach t in array array['fish_species','inventory_items','facility_levels','extra_facility_offers','shop_catalog','challenge_definitions','achievements','xp_rules'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "catalog read" on public.%I', t);
    execute format('create policy "catalog read" on public.%I for select to anon, authenticated using (true)', t);
    execute format('revoke insert, update, delete on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
  end loop;
  foreach t in array array['profiles','player_progress','player_wallets','facilities','facility_equipment','facility_decorations','player_fish','player_inventory','player_challenges','player_achievements','game_transactions','game_events','breeding_records'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('revoke insert, update, delete, truncate on public.%I from anon, authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

grant select on public.aquarium_facilities, public.pond_facilities to authenticated;
revoke all on public.aquarium_facilities, public.pond_facilities from anon;
