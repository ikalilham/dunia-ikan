-- DUNIA IKAN v1.1 — water chemistry (nitrogen cycle, pH) and filter media: schema changes.
-- Safe on a database that already has players: new columns have defaults; data is migrated in 0007.

alter table public.fish_species add column if not exists ph_min numeric not null default 6.5;
alter table public.fish_species add column if not exists ph_max numeric not null default 8.0;

alter table public.inventory_items drop constraint if exists inventory_items_category_check;
alter table public.inventory_items add constraint inventory_items_category_check
  check (category in ('food','equipment','media','decoration','treatment','water','special'));
alter table public.inventory_items add column if not exists media jsonb;
alter table public.inventory_items add column if not exists water jsonb;

alter table public.facilities add column if not exists ammonia double precision not null default 0 check (ammonia >= 0);
alter table public.facilities add column if not exists nitrite double precision not null default 0 check (nitrite >= 0);
alter table public.facilities add column if not exists nitrate double precision not null default 10 check (nitrate >= 0);
alter table public.facilities add column if not exists ph double precision not null default 7.4 check (ph between 5.5 and 9);
alter table public.facilities add column if not exists bacteria_a double precision not null default 1 check (bacteria_a >= 0);
alter table public.facilities add column if not exists bacteria_n double precision not null default 1 check (bacteria_n >= 0);
alter table public.facilities add column if not exists light_hours int not null default 8 check (light_hours between 0 and 14);
alter table public.facilities add column if not exists chem_ready boolean not null default false;  -- set once data is migrated

-- Filter media lives on the filter: [{ "itemId": "media_sponge", "clog": 0..100, "life": 0..100 }, ...]
alter table public.facility_equipment add column if not exists media jsonb not null default '[]'::jsonb;
-- Thermostat target (°C) for heater/chiller; null = item default
alter table public.facility_equipment add column if not exists setting double precision;

-- views were created with select *; recreate so they show the new columns
create or replace view public.aquarium_facilities with (security_invoker = true) as select * from public.facilities where kind = 'aquarium';
create or replace view public.pond_facilities with (security_invoker = true) as select * from public.facilities where kind = 'pond';
