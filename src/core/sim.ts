// Environment + fish simulation. Pure functions over plain data.
// The SAME formulas are implemented in SQL (supabase/migrations/0003_game_logic.sql → di_sim_facility).
// If you change a number here, change it there too; tests/parity.test.ts and scripts/test-db.sh guard this.

import type { Equipment, Facility, Fish, GrowthStage, Species } from './types';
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

/** Constants of the water-chemistry model. Mirrored in SQL (20261218000005_water_chemistry.sql). */
export const CHEM = {
  tapPh: 7.4,
  baseSurface: { aquarium: 10, pond: 80 } as Record<'aquarium' | 'pond', number>,  // glass, gravel, liner, rocks
  convK: 0.5,          // ppm·L per surface unit per hour
  growA: 0.04, growN: 0.025, decay: 0.003,
  ammoniaPerCm: 5,     // ammonia mass per (cm × waste factor) per hour
  pondLight: 8
};

export interface FilterInfo { e: Equipment; flow: number; eff: number; mech: number; surface: number }

/** Equipment, filter media and decoration effects for one facility. */
export function equipmentStats(f: Facility) {
  const V = lvl(f.kind, f.level).volumeL;
  let aerPower = 0, heatTarget: number | null = null, heatMode: 'heat' | 'cool' | null = null;
  let mechEff = 0, bioCap = CHEM.baseSurface[f.kind], carbon = false;
  const filters: FilterInfo[] = [];
  for (const e of f.equipment) {
    if (!e.on) continue;
    const it = ITEM_BY_ID[e.itemId]; if (!it?.equip) continue;
    const mult = 1 + 0.25 * (e.level - 1);
    if (it.equip.type === 'filter') {
      const media = e.media ?? [];
      const avgClog = media.length ? media.reduce((a, m) => a + m.clog, 0) / media.length : 0;
      const flow = it.equip.power * mult * (1 - (0.6 * avgClog) / 100);
      const eff = flow / (2 * V);
      let mech = 0.15, surface = 0;
      for (const m of media) {
        const md = ITEM_BY_ID[m.itemId]?.media; if (!md) continue;
        mech = Math.max(mech, md.mech); surface += md.surface;
        if (md.kind === 'carbon' && m.life > 0) carbon = true;
      }
      mechEff += Math.min(1, eff) * mech;
      bioCap += surface;
      filters.push({ e, flow, eff, mech, surface });
    } else if (it.equip.type === 'aerator') aerPower += it.equip.power * mult;
    else if (it.equip.type === 'heater') { heatTarget = e.setting ?? it.equip.power; heatMode = it.equip.mode ?? 'heat'; }
  }
  let decorHappy = 0, decorO2 = 0, plants = 0;
  for (const d of f.decorations) {
    const it = ITEM_BY_ID[d]; if (!it?.decor) continue;
    decorHappy += it.decor.happiness; decorO2 += it.decor.oxygen ?? 0;
    if (it.decor.model === 'plant' || it.decor.model === 'lily') plants++;
  }
  return {
    V, filters, bioCap, carbon,
    mechEff: clamp(mechEff, 0, 1.5),
    aeration: clamp((aerPower / V) * 30, 0, 40),
    heatTarget, heatMode, decorHappy: Math.min(15, decorHappy), decorO2: Math.min(20, decorO2), plants
  };
}

/** Ammonia toxicity grows with pH: free NH3 is ~10× more at pH 8.5 than at 7.5. */
export const ammoniaToxicity = (f: Facility) => f.ammonia * Math.pow(10, clamp(f.ph - 7.5, -1, 1));
export const phDeviation = (ph: number, sp: Species) => Math.max(0, sp.phMin - ph, ph - sp.phMax);
export const lightOf = (f: Facility) => (f.kind === 'pond' ? CHEM.pondLight : f.lightHours);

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
  let wasteIn = 0, o2use = 0, spaceNeed = 0, amMass = 0;
  for (const f of fish) {
    const sp = SPECIES_BY_ID[f.speciesId];
    wasteIn += f.sizeCm * sp.wasteFactor;
    amMass += f.sizeCm * sp.wasteFactor * CHEM.ammoniaPerCm;
    o2use += f.sizeCm * 0.4;
    spaceNeed += f.sizeCm * sp.spaceLitresPerCm;
  }
  wasteIn = (wasteIn * 100) / V;
  o2use = (o2use * 100) / V;

  // --- water ---
  const mechEff = st.mechEff;
  fac.waste = clamp(fac.waste + (wasteIn - fac.waste * 0.15 * mechEff - st.plants * 0.3) * dt, 0, 100);
  const algae = (0.4 + lightOf(fac) * 0.075) * (1 + fac.nitrate / 100) * (st.carbon ? 0.85 : 1);
  fac.cleanliness = clamp(fac.cleanliness - (0.8 + wasteIn * 0.3) * (1 - Math.min(0.5, mechEff * 0.3)) * algae * dt, 0, 100);
  const amb = ambientTemp(fac.kind, at);
  const tTarget = st.heatTarget === null ? amb : st.heatMode === 'cool' ? Math.min(amb, st.heatTarget) : Math.max(amb, st.heatTarget);
  fac.temperature = approach(fac.temperature, tTarget, 0.25, dt);
  const o2Target = clamp(env.surfaceO2 + st.aeration + st.decorO2 - o2use - Math.max(0, fac.temperature - 28) * 3, 5, 100);
  fac.oxygen = clamp(approach(fac.oxygen, o2Target, 0.5, dt), 0, 100);

  // --- nitrogen cycle ---
  const tf = clamp((fac.temperature - 8) / 18, 0.2, 1.2);
  const o2f = clamp(fac.oxygen / 40, 0.2, 1);
  fac.ammonia += (amMass / V + fac.waste * 0.0003) * dt;
  fac.ammonia -= Math.min(fac.ammonia, ((st.plants * 0.3) / V) * dt);
  for (const fi of st.filters) for (const m of fi.e.media ?? []) {
    if (ITEM_BY_ID[m.itemId]?.media?.kind !== 'zeolite' || m.life <= 0) continue;
    const rem = Math.min(fac.ammonia, (4 * dt) / V);
    fac.ammonia -= rem; m.life = Math.max(0, m.life - (rem * V) / 4);
  }
  const grow = (b: number, food: number, rate: number) => {
    if (b > st.bioCap) return b - (b - st.bioCap) * Math.min(1, 0.1 * dt);
    b += rate * b * (1 - b / st.bioCap) * food * tf * dt;
    b -= CHEM.decay * b * (1 - food) * dt;
    return Math.max(0.5, b);
  };
  fac.bacteriaA = grow(fac.bacteriaA, clamp(fac.ammonia / 0.1, 0, 1), CHEM.growA);
  const c1 = Math.min(fac.ammonia, ((CHEM.convK * fac.bacteriaA) / V) * tf * o2f * dt);
  fac.ammonia -= c1; fac.nitrite += c1;
  fac.bacteriaN = grow(fac.bacteriaN, clamp(fac.nitrite / 0.1, 0, 1), CHEM.growN);
  const c2 = Math.min(fac.nitrite, ((CHEM.convK * fac.bacteriaN) / V) * tf * o2f * dt);
  fac.nitrite -= c2; fac.nitrate += c2 * 1.35;
  fac.nitrate -= Math.min(fac.nitrate, ((st.plants * 0.5) / V) * dt);
  fac.ph = approach(fac.ph - c1 * 0.08, CHEM.tapPh, 0.01, dt);
  for (const fi of st.filters) {
    const effc = Math.min(1, fi.eff);
    for (const m of fi.e.media ?? []) {
      const md = ITEM_BY_ID[m.itemId]?.media; if (!md) continue;
      if ((md.kind === 'buffer' || md.kind === 'acid') && m.life > 0) fac.ph = approach(fac.ph, md.phTarget!, 0.02, dt);
      if (md.lifeHours) m.life = Math.max(0, m.life - (dt / md.lifeHours) * 100);
      m.clog = Math.min(100, m.clog + md.clogRate * (0.3 + fac.waste * 0.02) * effc * dt);
    }
  }
  fac.ph = clamp(fac.ph, 5.5, 9);
  const amTox = ammoniaToxicity(fac);
  const qTarget = clamp(100 - fac.waste * 0.7 - (100 - fac.cleanliness) * 0.2 - Math.min(40, amTox * 40) - Math.min(30, fac.nitrite * 25)
    - Math.max(0, fac.nitrate - 20) * 0.3 - (fac.oxygen < 40 ? (40 - fac.oxygen) * 0.3 : 0) + (st.carbon ? 5 : 0), 0, 100);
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
    const phDev = phDeviation(fac.ph, sp);
    const sTarget = clamp((1 - suit) * 70 + compat * 40 + (f.hunger > 70 ? (f.hunger - 70) * 0.8 : 0)
      + Math.min(40, amTox * 25) + Math.min(30, fac.nitrite * 20) + Math.max(0, fac.nitrate - 40) * 0.3 + Math.min(30, phDev * 20), 0, 100);
    f.stress = clamp(approach(f.stress, sTarget, 0.3, dt), 0, 100);
    const bad = (fac.waterQuality < 35 ? 1 : 0) + (fac.oxygen < 30 ? 1 : 0) + (f.hunger > 85 ? 1 : 0) + (f.stress > 60 ? 1 : 0) + (ts < 0.5 ? 1 : 0)
      + (amTox > 0.5 ? 1 : 0) + (fac.nitrite > 1 ? 1 : 0) + (fac.nitrate > 100 ? 1 : 0) + (phDev > 0.8 ? 1 : 0);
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
