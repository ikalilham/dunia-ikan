// Environment + fish simulation. Pure functions over plain data.
// The SAME formulas are implemented in SQL (supabase/migrations/0003_game_logic.sql → di_sim_facility).
// If you change a number here, change it there too; tests/parity.test.ts and scripts/test-db.sh guard this.

import type { Facility, Fish, GrowthStage, Species } from './types';
import { SPECIES_BY_ID } from './catalog/species';
import { ITEM_BY_ID } from './catalog/items';
import { ENV, lvl } from './catalog/facilities';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const approach = (cur: number, target: number, rate: number, dt: number) => cur + (target - cur) * Math.min(1, rate * dt);

export function stageOf(sizeCm: number, sp: Species): GrowthStage {
  const r = sizeCm / sp.maxSizeCm;
  return r < 0.15 ? 'fry' : r < 0.4 ? 'juvenile' : r < 0.75 ? 'subadult' : 'adult';
}
export const STAGE_ORDER: GrowthStage[] = ['fry', 'juvenile', 'subadult', 'adult'];

export function equipmentStats(f: Facility) {
  let filterPower = 0, aerPower = 0, heater: number | null = null;
  for (const e of f.equipment) {
    if (!e.on) continue;
    const it = ITEM_BY_ID[e.itemId]; if (!it?.equip) continue;
    const mult = 1 + 0.25 * (e.level - 1);
    if (it.equip.type === 'filter') filterPower += it.equip.power * mult;
    else if (it.equip.type === 'aerator') aerPower += it.equip.power * mult;
    else if (it.equip.type === 'heater') heater = it.equip.power;
  }
  let decorHappy = 0, decorO2 = 0, plants = 0;
  for (const d of f.decorations) {
    const it = ITEM_BY_ID[d]; if (!it?.decor) continue;
    decorHappy += it.decor.happiness; decorO2 += it.decor.oxygen ?? 0;
    if (it.decor.model === 'plant' || it.decor.model === 'lily') plants++;
  }
  const V = lvl(f.kind, f.level).volumeL;
  return {
    V,
    filterEff: clamp(filterPower / (V * 2), 0, 1.5),
    aeration: clamp((aerPower / V) * 30, 0, 40),
    heater, decorHappy: Math.min(15, decorHappy), decorO2: Math.min(20, decorO2), plants
  };
}

/** Ambient temperature. Ponds follow a day cycle in Indonesian time (UTC+7). */
export function ambientTemp(kind: Facility['kind'], at: Date) {
  if (kind === 'aquarium') return ENV.aquarium.ambientTemp;
  const hour = (at.getUTCHours() + 7 + at.getUTCMinutes() / 60) % 24;
  return ENV.pond.ambientTemp + 3 * Math.sin(((hour - 9) / 24) * 2 * Math.PI);
}

export function tempSuit(temp: number, sp: Species) {
  if (temp >= sp.tempMin && temp <= sp.tempMax) return 1;
  const d = temp < sp.tempMin ? sp.tempMin - temp : temp - sp.tempMax;
  return clamp(1 - d / 6, 0, 1);
}

/** 0 (fine) .. 1 (very uncomfortable) stress from tank mates. Species specific, not "predators attack everything". */
export function compatStress(f: Fish, mates: Fish[]) {
  const sf = SPECIES_BY_ID[f.speciesId];
  let s = 0;
  for (const o of mates) {
    if (o.id === f.id) continue;
    const so = SPECIES_BY_ID[o.speciesId];
    if (so.preyRatio > 0 && f.sizeCm < so.preyRatio * o.sizeCm) s += 0.35;          // could be eaten
    if (so.aggression > 0.5 && sf.aggression < 0.3) s += 0.15;                        // bullied
    if (f.speciesId === 'betta' && o.speciesId === 'betta') s += 0.5;                 // bettas fight
    if (sf.family === 'goldfish' && so.family !== 'goldfish' && so.aggression > 0.4) s += 0.1; // fin nippers
  }
  return clamp(s, 0, 1);
}

export interface SimEvent { type: 'stage_up' | 'sick' | 'predation'; fishId: string; otherId?: string; stage?: GrowthStage }

/**
 * Advance one facility by dt hours (dt <= 1). Mutates fac and its fish. Returns events.
 * rng is used only for predation; pass () => 1 to disable it (tests / parity).
 */
export function stepFacility(fac: Facility, fish: Fish[], dt: number, at: Date, rng: () => number = Math.random): SimEvent[] {
  const ev: SimEvent[] = [];
  const st = equipmentStats(fac);
  const V = st.V;
  const env = ENV[fac.kind];
  let wasteIn = 0, o2use = 0, spaceNeed = 0;
  for (const f of fish) {
    const sp = SPECIES_BY_ID[f.speciesId];
    wasteIn += f.sizeCm * sp.wasteFactor;
    o2use += f.sizeCm * 0.4;
    spaceNeed += f.sizeCm * sp.spaceLitresPerCm;
  }
  wasteIn = (wasteIn * 100) / V;
  o2use = (o2use * 100) / V;

  // --- water ---
  fac.waste = clamp(fac.waste + (wasteIn - fac.waste * 0.15 * st.filterEff - st.plants * 0.3) * dt, 0, 100);
  fac.cleanliness = clamp(fac.cleanliness - (0.8 + wasteIn * 0.3) * (1 - Math.min(0.5, st.filterEff * 0.3)) * dt, 0, 100);
  const tTarget = st.heater ?? ambientTemp(fac.kind, at);
  fac.temperature = approach(fac.temperature, tTarget, 0.25, dt);
  const o2Target = clamp(env.surfaceO2 + st.aeration + st.decorO2 - o2use - Math.max(0, fac.temperature - 28) * 3, 5, 100);
  fac.oxygen = clamp(approach(fac.oxygen, o2Target, 0.5, dt), 0, 100);
  const qTarget = clamp(100 - fac.waste - (100 - fac.cleanliness) * 0.25 - (fac.oxygen < 40 ? (40 - fac.oxygen) * 0.3 : 0), 0, 100);
  fac.waterQuality = clamp(approach(fac.waterQuality, qTarget, 0.3, dt), 0, 100);

  // --- fish ---
  const crowd = spaceNeed / V;
  const spaceFactor = crowd <= 1 ? 1 : Math.max(0.3, 1 / crowd);
  const metaT = clamp((fac.temperature - 15) / 11, 0.3, 1.3);
  for (const f of fish) {
    const sp = SPECIES_BY_ID[f.speciesId];
    const before = stageOf(f.sizeCm, sp);
    const ts = tempSuit(fac.temperature, sp);
    const suit = (fac.waterQuality / 100) * Math.min(1, fac.oxygen / 50) * ts * spaceFactor;
    const compat = compatStress(f, fish);
    f.hunger = clamp(f.hunger + sp.metabolism * (0.6 + 0.4 * metaT) * dt, 0, 100);
    f.nutrition = clamp(f.nutrition - 3 * dt, 0, 100);
    f.growthBoostHours = Math.max(0, f.growthBoostHours - dt);
    const sTarget = clamp((1 - suit) * 70 + compat * 40 + (f.hunger > 70 ? (f.hunger - 70) * 0.8 : 0), 0, 100);
    f.stress = clamp(approach(f.stress, sTarget, 0.3, dt), 0, 100);
    const bad = (fac.waterQuality < 35 ? 1 : 0) + (fac.oxygen < 30 ? 1 : 0) + (f.hunger > 85 ? 1 : 0) + (f.stress > 60 ? 1 : 0) + (ts < 0.5 ? 1 : 0);
    if (bad > 0) f.health -= 2 * bad * dt;
    else if (!f.sick) f.health += 1.5 * dt;
    if (f.sick) f.health -= 0.5 * dt;
    f.health = clamp(f.health, 5, 100);
    if (!f.sick && f.health < 35) { f.sick = true; ev.push({ type: 'sick', fishId: f.id }); }
    const hTarget = clamp(100 - f.stress * 0.7 - f.hunger * 0.3 + st.decorHappy, 0, 100);
    f.happiness = clamp(approach(f.happiness, hTarget, 0.5, dt), 0, 100);
    const eTarget = clamp(100 - f.hunger * 0.4 - f.stress * 0.4 - (f.sick ? 30 : 0), 0, 100);
    f.energy = clamp(approach(f.energy, eTarget, 0.5, dt), 0, 100);
    const g = (sp.growthCmPerDay / 24) * dt * (f.nutrition / 100) * (f.health / 100) * suit * (1 - f.sizeCm / sp.maxSizeCm) * (f.growthBoostHours > 0 ? 1.6 : 1) * 2;
    f.sizeCm = Math.min(sp.maxSizeCm, f.sizeCm + Math.max(0, g));
    f.ageHours += dt;
    const after = stageOf(f.sizeCm, sp);
    if (after !== before) ev.push({ type: 'stage_up', fishId: f.id, stage: after });
  }

  // --- predation (rare; only very hungry predators, only fish small enough) ---
  for (const p of fish) {
    const sp = SPECIES_BY_ID[p.speciesId];
    if (sp.preyRatio <= 0 || p.hunger < 85) continue;
    const prey = fish.find((o) => o.id !== p.id && o.speciesId !== p.speciesId && o.sizeCm < sp.preyRatio * p.sizeCm);
    if (prey && rng() < 0.08 * dt) {
      ev.push({ type: 'predation', fishId: prey.id, otherId: p.id });
      p.hunger = Math.max(0, p.hunger - 50);
      fish.splice(fish.indexOf(prey), 1);
      break;
    }
  }
  return ev;
}

export function marketValue(f: Fish) {
  const sp = SPECIES_BY_ID[f.speciesId];
  return Math.round(sp.price * (0.4 + (1.2 * f.sizeCm) / sp.maxSizeCm) * (0.5 + (0.5 * f.health) / 100) * (1 + f.colorScore / 200));
}
export const sellPrice = (f: Fish) => Math.floor(marketValue(f) * 0.7);
export const weightGrams = (f: Fish) => Math.round(SPECIES_BY_ID[f.speciesId].weightK * f.sizeCm ** 3);
