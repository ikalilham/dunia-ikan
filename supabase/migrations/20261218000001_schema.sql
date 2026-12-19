-- DUNIA IKAN — schema
-- All player-owned tables are written ONLY by SECURITY DEFINER game functions (see *_game_logic.sql).
-- Players can read their own rows through RLS; they cannot insert/update/delete directly.

create extension if not exists pgcrypto;

-- ---------- catalog (read-only for players) ----------
create table if not exists public.fish_species (
  id text primary key,
  name jsonb not null,
  description jsonb not null,
  category text not null check (category in ('ornamental','predator')),
  family text not null check (family in ('goldfish','other')),
  habitat text not null check (habitat in ('aquarium','pond','both')),
  rarity text not null check (rarity in ('common','uncommon','rare','epic','legendary')),
  price int not null check (price >= 0),
  max_size_cm numeric not null check (max_size_cm > 0),
  growth_cm_per_day numeric not null,
  weight_k numeric not null,
  temp_min numeric not null,
  temp_max numeric not null,
  aggression numeric not null,
  prey_ratio numeric not null,
  metabolism numeric not null,
  waste_factor numeric not null,
  space_l_per_cm numeric not null,
  unlock_level int not null default 1,
  unlock_challenge text,
  model jsonb not null,
  swim jsonb not null,
  active boolean not null default true
);

create table if not exists public.inventory_items (
  id text primary key,
  name jsonb not null,
  description jsonb not null,
  category text not null check (category in ('food','equipment','decoration','treatment','special')),
  rarity text not null,
  price int not null check (price >= 0),
  pack_qty int not null default 1 check (pack_qty > 0),
  sellable boolean not null default false,
  unlock_level int not null default 1,
  for_kind text check (for_kind in ('aquarium','pond','both')),
  food jsonb, equip jsonb, decor jsonb, treat jsonb
);

create table if not exists public.facility_levels (
  kind text not null check (kind in ('aquarium','pond')),
  level int not null check (level between 1 and 5),
  volume_l int not null,
  dims jsonb not null,
  capacity int not null,
  equip_slots int not null,
  decor_slots int not null,
  upgrade_cost int not null,
  required_level int not null,
  primary key (kind, level)
);

create table if not exists public.extra_facility_offers (
  kind text not null check (kind in ('aquarium','pond')),
  idx int not null,           -- number of facilities of this kind already owned
  cost int not null,
  required_level int not null,
  primary key (kind, idx)
);

create table if not exists public.shop_catalog (
  id bigint generated always as identity primary key,
  entry_type text not null check (entry_type in ('fish','item')),
  ref_id text not null,
  section text not null,
  sort int not null default 0,
  active boolean not null default true,
  unique (entry_type, ref_id)
);

create table if not exists public.challenge_definitions (
  id text primary key,
  category text not null check (category in ('beginner','intermediate','advanced')),
  name jsonb not null,
  description jsonb not null,
  metric text not null,
  target numeric not null check (target > 0),
  reward jsonb not null,
  requires jsonb,
  sort int not null default 0
);

create table if not exists public.achievements (
  id text primary key,
  name jsonb not null,
  description jsonb not null,
  metric text not null,
  target numeric not null,
  coins int not null default 0
);

create table if not exists public.xp_rules (
  source text primary key,
  xp int not null,
  daily_cap int not null
);

-- ---------- player data ----------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 24),
  avatar text not null default 'oranda',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.player_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  xp bigint not null default 0 check (xp >= 0),
  counters jsonb not null default '{}'::jsonb,
  daily_xp jsonb not null default '{}'::jsonb,
  settings jsonb not null default '{}'::jsonb,
  unlocked_species text[] not null default '{}',
  last_sim_at timestamptz not null default now(),
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.player_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coins bigint not null default 0 check (coins >= 0),
  updated_at timestamptz not null default now()
);

-- One table for both kinds (shared simulation). Views aquarium_facilities / pond_facilities are provided below.
create table if not exists public.facilities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('aquarium','pond')),
  name text not null check (char_length(name) between 1 and 30),
  level int not null default 1 check (level between 1 and 5),
  water_quality numeric not null default 90,
  oxygen numeric not null default 70,
  temperature numeric not null default 25,
  waste numeric not null default 5,
  cleanliness numeric not null default 70,
  last_cleaned_at timestamptz,
  last_water_change_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists facilities_user_idx on public.facilities(user_id);

create or replace view public.aquarium_facilities with (security_invoker = true) as select * from public.facilities where kind = 'aquarium';
create or replace view public.pond_facilities with (security_invoker = true) as select * from public.facilities where kind = 'pond';

create table if not exists public.facility_equipment (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  item_id text not null references public.inventory_items(id),
  level int not null default 1 check (level between 1 and 3),
  is_on boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists facility_equipment_fac_idx on public.facility_equipment(facility_id);

create table if not exists public.facility_decorations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  facility_id uuid not null references public.facilities(id) on delete cascade,
  item_id text not null references public.inventory_items(id),
  position int not null,
  created_at timestamptz not null default now()
);
create index if not exists facility_decorations_fac_idx on public.facility_decorations(facility_id);

create table if not exists public.player_fish (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  facility_id uuid not null references public.facilities(id),
  species_id text not null references public.fish_species(id),
  name text not null check (char_length(name) between 1 and 20),
  size_cm numeric not null check (size_cm > 0),
  start_size_cm numeric not null,
  age_hours numeric not null default 0,
  color_variant int not null default 0,
  color_score numeric not null default 0,
  health numeric not null default 90,
  happiness numeric not null default 70,
  hunger numeric not null default 30,
  stress numeric not null default 20,
  energy numeric not null default 80,
  nutrition numeric not null default 50,
  growth_boost_hours numeric not null default 0,
  sick boolean not null default false,
  purchase_price int not null default 0,
  acquired_at timestamptz not null default now(),
  -- breeding-ready (not used by v1 gameplay)
  sex text not null default 'm' check (sex in ('m','f')),
  genes jsonb not null default '{}'::jsonb,
  parent_a uuid,
  parent_b uuid
);
create index if not exists player_fish_user_idx on public.player_fish(user_id);
create index if not exists player_fish_fac_idx on public.player_fish(facility_id);

create table if not exists public.player_inventory (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.inventory_items(id),
  qty int not null check (qty >= 0),
  primary key (user_id, item_id)
);

create table if not exists public.player_challenges (
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_id text not null references public.challenge_definitions(id),
  status text not null default 'claimed' check (status in ('claimed')),
  claimed_at timestamptz not null default now(),
  primary key (user_id, challenge_id)            -- duplicate claims are impossible
);

create table if not exists public.player_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null references public.achievements(id),
  achieved_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

create table if not exists public.game_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  client_action_id text not null,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  coins_before bigint not null,
  coins_after bigint not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_action_id)             -- idempotent retries
);
create index if not exists game_transactions_user_time_idx on public.game_transactions(user_id, created_at desc);

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  text jsonb not null,
  facility_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists game_events_user_time_idx on public.game_events(user_id, created_at desc);

-- Future breeding feature: structure only, no gameplay in v1.
create table if not exists public.breeding_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_a uuid references public.player_fish(id) on delete set null,
  parent_b uuid references public.player_fish(id) on delete set null,
  facility_id uuid references public.facilities(id) on delete set null,
  status text not null default 'planned' check (status in ('planned','eggs','incubating','fry','done','failed')),
  eggs int not null default 0,
  started_at timestamptz not null default now(),
  data jsonb not null default '{}'::jsonb
);
