// Authoritative game rules in TypeScript. Used by:
//  * LocalBackend (offline "Mode Lokal", the rules run in the browser and nothing is sent to a server)
//  * the client for optimistic display between server syncs
// In online mode the server runs the SQL twin of these rules (supabase/migrations/0003_game_logic.sql)
// and the client always replaces its state with what the server returns.

import type { Action, Equipment, Facility, FacilityKind, Fish, GameEvent, Text, WorldState } from './types';
import { SPECIES_BY_ID, speciesFits } from './catalog/species';
import { ITEM_BY_ID } from './catalog/items';
import { CHALLENGE_BY_ID, ACHIEVEMENTS } from './catalog/challenges';
import { ENV, EXTRA_FACILITY, lvl } from './catalog/facilities';
import { CHEM, clamp, equipmentStats, sellPrice, stepFacility, stageOf } from './sim';
import { addXp, challengeStatus, levelFromXp, metricValue, unlockableSpecies } from './progression';

export class GameError extends Error {
  constructor(public code: string, public params: Record<string, string | number> = {}) { super(code); }
}

const uid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const t = (id: string, en: string): Text => ({ id, en });

export const FISH_NAMES = ['Oren', 'Mochi', 'Bolu', 'Kopi', 'Susu', 'Jambul', 'Gembul', 'Ciko', 'Bento', 'Sakura', 'Kenari', 'Lada', 'Pelangi', 'Tomat', 'Mutiara', 'Naga', 'Rajawali', 'Batik', 'Senja', 'Kelud', 'Rinjani', 'Tembaga', 'Kuning', 'Bintang'];

function log(s: WorldState, now: Date, type: string, text: Text, facilityId?: string) {
  s.events.unshift({ at: now.toISOString(), type, text, facilityId } as GameEvent);
  if (s.events.length > 30) s.events.length = 30;
}

export function newFacility(kind: FacilityKind, name: string): Facility {
  return { id: uid(), kind, name, level: 1, waterQuality: 90, oxygen: kind === 'pond' ? 75 : 70, temperature: kind === 'pond' ? 27 : 25,
    waste: 5, cleanliness: 70, ammonia: 0, nitrite: 0, nitrate: 10, ph: CHEM.tapPh, bacteriaA: 1, bacteriaN: 1, lightHours: 8,
    equipment: [], decorations: [], lastCleanedAt: null, lastWaterChangeAt: null };
}

const slot = (itemId: string) => ({ itemId, clog: 0, life: 100 });
/** A facility whose filter has been running for weeks: bacteria at 80% of capacity. */
function matured(f: Facility) { const cap = equipmentStats(f).bioCap; f.bacteriaA = cap * 0.8; f.bacteriaN = cap * 0.8; f.nitrate = 10; return f; }

/** Bring saves from before the water-chemistry update up to date (Mode Lokal). Mirrors the SQL migration. */
export function migrateState(s: WorldState): WorldState {
  let changed = false;
  for (const f of s.facilities) {
    if (f.ammonia !== undefined) continue;
    changed = true;
    Object.assign(f, { ammonia: 0, nitrite: 0, nitrate: 10, ph: CHEM.tapPh, lightHours: 8 });
    for (const e of f.equipment) if (ITEM_BY_ID[e.itemId]?.equip?.type === 'filter' && !e.media) e.media = [slot('media_sponge'), slot('media_ceramic')];
    matured(f);
  }
  if (changed) { const e = s.inventory.find((x) => x.itemId === 'water_conditioner'); if (e) e.qty += 10; else s.inventory.push({ itemId: 'water_conditioner', qty: 10 }); }
  return s;
}

export function newFish(speciesId: string, facilityId: string, now: Date, rnd = Math.random): Fish {
  const sp = SPECIES_BY_ID[speciesId];
  const small = sp.maxSizeCm <= 8;
  const size = Math.round(sp.maxSizeCm * (small ? 0.4 : 0.25) * 10) / 10;
  return {
    id: uid(), speciesId, name: FISH_NAMES[Math.floor(rnd() * FISH_NAMES.length)], facilityId,
    sizeCm: size, startSizeCm: size, ageHours: 24 * 30,
    colorVariant: Math.floor(rnd() * sp.model.colors.length), colorScore: 0,
    health: 90, happiness: 70, hunger: 30, stress: 20, energy: 80, nutrition: 50, growthBoostHours: 0, sick: false,
    purchasePrice: sp.price, acquiredAt: now.toISOString(), sex: rnd() < 0.5 ? 'm' : 'f', genes: { hue: Math.round(rnd() * 100) / 100 }, parentA: null, parentB: null
  };
}

export function starterState(userId: string, username: string, now: Date): WorldState {
  const aq = newFacility('aquarium', 'Akuarium Utama');
  aq.equipment = [{ id: uid(), itemId: 'filter_basic', level: 1, on: true, media: [slot('media_sponge'), slot('media_ceramic')] }, { id: uid(), itemId: 'aerator_small', level: 1, on: true }];
  aq.decorations = ['deco_rock', 'deco_plant'];
  const pond = newFacility('pond', 'Kolam Utama');
  pond.equipment = [{ id: uid(), itemId: 'filter_basic', level: 1, on: true, media: [slot('media_sponge'), slot('media_bioball')] }];
  pond.decorations = ['deco_lily'];
  matured(aq); matured(pond);
  const s: WorldState = {
    profile: { userId, username, avatar: 'oranda', createdAt: now.toISOString() },
    coins: 300, xp: 0, facilities: [aq, pond],
    fish: [{ ...newFish('oranda', aq.id, now), name: 'Oren' }, { ...newFish('koi', pond.id, now), name: 'Kohaku' }],
    inventory: [{ itemId: 'food_basic', qty: 20 }, { itemId: 'med_salt', qty: 1 }, { itemId: 'water_conditioner', qty: 10 }],
    challenges: [], achievements: [],
    counters: { feed: 0, clean: 0, waterChange: 0, fishBought: 0, fishSold: 0, bestCleanliness: 0, stageUps: 0, upgrades: 0, treatments: 0 },
    dailyXp: { date: now.toISOString().slice(0, 10), bySource: {} },
    unlockedSpecies: [], settings: { quality: 'medium', sound: 0.7, music: 0.4, cameraSpeed: 1, invertZoom: false, lang: 'id' },
    lastSimAt: now.toISOString(), events: [], version: 1
  };
  s.unlockedSpecies = unlockableSpecies(s);
  return s;
}

// ---------- helpers ----------
const fac = (s: WorldState, id: string) => { const f = s.facilities.find((x) => x.id === id); if (!f) throw new GameError('facility_not_found'); return f; };
const fishById = (s: WorldState, id: string) => { const f = s.fish.find((x) => x.id === id); if (!f) throw new GameError('fish_not_found'); return f; };
const inv = (s: WorldState, itemId: string) => s.inventory.find((x) => x.itemId === itemId)?.qty ?? 0;
function invAdd(s: WorldState, itemId: string, qty: number) {
  const e = s.inventory.find((x) => x.itemId === itemId);
  if (e) e.qty += qty; else s.inventory.push({ itemId, qty });
  s.inventory = s.inventory.filter((x) => x.qty > 0);
}
function invTake(s: WorldState, itemId: string, qty = 1) {
  if (inv(s, itemId) < qty) throw new GameError('item_missing', { item: itemId });
  invAdd(s, itemId, -qty);
}
function pay(s: WorldState, amount: number) {
  if (amount < 0 || !Number.isFinite(amount)) throw new GameError('invalid');
  if (s.coins < amount) throw new GameError('not_enough_coins', { need: amount });
  s.coins -= amount;
}
const hoursSince = (iso: string | null, now: Date) => (iso ? (now.getTime() - new Date(iso).getTime()) / 3600000 : Infinity);
const fishIn = (s: WorldState, facilityId: string) => s.fish.filter((f) => f.facilityId === facilityId);
function filterById(f: Facility, id: string) {
  const e = f.equipment.find((x) => x.id === id);
  if (!e || ITEM_BY_ID[e.itemId]?.equip?.type !== 'filter') throw new GameError('invalid');
  return e;
}
/** Bacteria living on one media piece die (fraction 0..1) when it is removed or rinsed in tap water. */
function loseBacteria(f: Facility, e: Equipment, slotIdx: number, fraction: number) {
  const m = (e.media ?? [])[slotIdx]; const sf = ITEM_BY_ID[m?.itemId]?.media?.surface ?? 0;
  if (!e.on || sf <= 0) return;
  const share = Math.min(1, sf / equipmentStats(f).bioCap) * fraction;
  f.bacteriaA *= 1 - share; f.bacteriaN *= 1 - share;
}

// ---------- simulation over time ----------
export function simulateWorld(s: WorldState, now: Date, rng: () => number = Math.random) {
  const last = new Date(s.lastSimAt);
  let hours = (now.getTime() - last.getTime()) / 3600000;
  if (!(hours > 0)) return;
  hours = Math.min(hours, ENV.offlineCapH);
  const steps = Math.ceil(hours);
  const dt = hours / steps;
  for (let i = 0; i < steps; i++) {
    const at = new Date(now.getTime() - (steps - i - 1) * dt * 3600000);
    for (const f of s.facilities) {
      const fish = fishIn(s, f.id);
      const ev = stepFacility(f, fish, dt, at, rng);
      for (const e of ev) {
        const fi = s.fish.find((x) => x.id === e.fishId);
        if (e.type === 'stage_up' && fi) {
          s.counters.stageUps++; addXp(s, 'stage_up', now);
          log(s, now, 'stage_up', t(`${fi.name} tumbuh menjadi ${stageName(e.stage!, 'id')}`, `${fi.name} grew into ${stageName(e.stage!, 'en')}`), f.id);
        } else if (e.type === 'sick' && fi) {
          log(s, now, 'sick', t(`${fi.name} sakit. Beri obat dan perbaiki kualitas air.`, `${fi.name} is sick. Give medicine and improve the water.`), f.id);
        } else if (e.type === 'predation' && fi) {
          const pr = s.fish.find((x) => x.id === e.otherId);
          s.fish = s.fish.filter((x) => x.id !== fi.id);
          log(s, now, 'predation', t(`${fi.name} dimangsa ${pr?.name ?? 'predator'} yang kelaparan!`, `${fi.name} was eaten by hungry ${pr?.name ?? 'predator'}!`), f.id);
        }
      }
    }
  }
  s.lastSimAt = now.toISOString();
}
const stageName = (st: string, l: 'id' | 'en') => ({ fry: ['burayak', 'fry'], juvenile: ['remaja', 'juvenile'], subadult: ['pra-dewasa', 'sub-adult'], adult: ['dewasa', 'adult'] } as Record<string, string[]>)[st][l === 'id' ? 0 : 1];

// ---------- actions ----------
export function applyAction(s0: WorldState, a: Action, now: Date, rnd: () => number = Math.random): { state: WorldState; message?: Text } {
  const s: WorldState = structuredClone(s0);
  simulateWorld(s, now, rnd);
  let message: Text | undefined;
  switch (a.type) {
    case 'buyFish': {
      const sp = SPECIES_BY_ID[a.speciesId]; if (!sp) throw new GameError('invalid');
      if (!unlockableSpecies(s).includes(sp.id)) throw new GameError('species_locked');
      const f = fac(s, a.facilityId);
      if (!speciesFits(sp, f.kind)) throw new GameError('wrong_habitat');
      if (fishIn(s, f.id).length >= lvl(f.kind, f.level).capacity) throw new GameError('facility_full');
      pay(s, sp.price);
      const fish = newFish(sp.id, f.id, now, rnd);
      s.fish.push(fish); s.counters.fishBought++; addXp(s, 'buy_fish', now);
      message = t(`${fish.name} si ${sp.name.id} masuk ke ${f.name}!`, `${fish.name} the ${sp.name.en} joined ${f.name}!`);
      break;
    }
    case 'sellFish': {
      const f = fishById(s, a.fishId); const price = sellPrice(f);
      s.fish = s.fish.filter((x) => x.id !== f.id); s.coins += price; s.counters.fishSold++; addXp(s, 'sell_fish', now);
      message = t(`${f.name} terjual seharga ${price} koin`, `${f.name} sold for ${price} coins`);
      break;
    }
    case 'moveFish': {
      const f = fishById(s, a.fishId); const to = fac(s, a.facilityId);
      if (!speciesFits(SPECIES_BY_ID[f.speciesId], to.kind)) throw new GameError('wrong_habitat');
      if (fishIn(s, to.id).length >= lvl(to.kind, to.level).capacity) throw new GameError('facility_full');
      f.facilityId = to.id; f.stress = clamp(f.stress + 15, 0, 100);
      break;
    }
    case 'renameFish': {
      const f = fishById(s, a.fishId); const name = a.name.trim().slice(0, 20);
      if (!name) throw new GameError('invalid'); f.name = name; break;
    }
    case 'buyItem': {
      const it = ITEM_BY_ID[a.itemId]; const qty = Math.floor(a.qty);
      if (!it || it.price <= 0 || qty < 1 || qty > 20) throw new GameError('invalid');
      if (levelFromXp(s.xp) < it.unlockLevel) throw new GameError('item_locked', { level: it.unlockLevel });
      pay(s, it.price * qty); invAdd(s, it.id, it.packQty * qty);
      message = t(`Membeli ${it.name.id}`, `Bought ${it.name.en}`);
      break;
    }
    case 'sellItem': {
      const it = ITEM_BY_ID[a.itemId]; const qty = Math.floor(a.qty);
      if (!it || !it.sellable || qty < 1) throw new GameError('invalid');
      invTake(s, it.id, qty); s.coins += Math.floor(it.price * 0.5) * qty; break;
    }
    case 'feed': {
      const f = fac(s, a.facilityId); const it = ITEM_BY_ID[a.itemId];
      if (!it?.food) throw new GameError('invalid');
      const food = it.food;
      const eligible = fishIn(s, f.id).filter((x) => food.target === 'all' || SPECIES_BY_ID[x.speciesId].category === (food.target === 'predator' ? 'predator' : 'ornamental'));
      if (!eligible.length) throw new GameError('no_eaters');
      invTake(s, it.id);
      const portion = food.nutrition * food.efficiency;
      let eaten = 0;
      for (const x of eligible) {
        const e = Math.min(x.hunger, portion); x.hunger -= e; eaten += e;
        x.nutrition = clamp(x.nutrition + food.nutrition * (e / portion), 0, 100);
        x.happiness = clamp(x.happiness + (food.happiness ?? 0), 0, 100);
        x.stress = clamp(x.stress - (food.stress ?? 0), 0, 100);
        if (food.growth) x.growthBoostHours = Math.max(x.growthBoostHours, food.growth);
        if (food.color) x.colorScore = clamp(x.colorScore + food.color * (e / portion), 0, 100);
      }
      const uneaten = 1 - eaten / (portion * eligible.length);
      const V = lvl(f.kind, f.level).volumeL;
      f.waste = clamp(f.waste + (food.waste + uneaten * 12) * clamp(200 / V, 0.2, 2), 0, 100);
      s.counters.feed++; addXp(s, 'feed', now);
      message = uneaten > 0.6 ? t('Terlalu banyak pakan! Sisa pakan mengotori air.', 'Overfed! Leftover food is polluting the water.') : t('Ikan makan dengan lahap', 'The fish eat happily');
      break;
    }
    case 'clean': {
      const f = fac(s, a.facilityId);
      const h = hoursSince(f.lastCleanedAt, now);
      if (h < ENV.cleanCooldownH) throw new GameError('cooldown', { minutes: Math.ceil((ENV.cleanCooldownH - h) * 60) });
      f.cleanliness = clamp(f.cleanliness + 45, 0, 100); f.waste = clamp(f.waste - 10, 0, 100); f.waterQuality = clamp(f.waterQuality + 5, 0, 100);
      f.lastCleanedAt = now.toISOString();
      s.counters.clean++; s.counters.bestCleanliness = Math.max(s.counters.bestCleanliness, f.cleanliness); addXp(s, 'clean', now);
      break;
    }
    case 'waterChange': {
      const f = fac(s, a.facilityId); const p = a.percent;
      if (![10, 25, 50].includes(p)) throw new GameError('invalid');
      const h = hoursSince(f.lastWaterChangeAt, now);
      if (h < ENV.waterChangeCooldownH) throw new GameError('cooldown', { minutes: Math.ceil((ENV.waterChangeCooldownH - h) * 60) });
      const useCond = a.conditioner !== false;
      if (useCond && inv(s, 'water_conditioner') < 1) throw new GameError('item_missing', { item: 'water_conditioner' });
      const V = lvl(f.kind, f.level).volumeL;
      pay(s, Math.ceil(V * (p / 100) * ENV.waterChangeCostPerL));
      if (useCond) invTake(s, 'water_conditioner');
      const k = p / 100;
      const shock = Math.abs(ENV.tapTemp - f.temperature) * k;
      f.waste = f.waste * (1 - k);
      f.ammonia *= 1 - k; f.nitrite *= 1 - k; f.nitrate *= 1 - k;
      f.ph = f.ph + (CHEM.tapPh - f.ph) * k;
      f.waterQuality = clamp(f.waterQuality + (100 - f.waterQuality) * k * 0.6, 0, 100);
      f.temperature = f.temperature + (ENV.tapTemp - f.temperature) * k;
      f.cleanliness = clamp(f.cleanliness + p * 0.2, 0, 100);
      f.lastWaterChangeAt = now.toISOString();
      const fishHere = fishIn(s, f.id);
      if (shock > 1.5) for (const x of fishHere) x.stress = clamp(x.stress + 15, 0, 100);
      if (!useCond) {
        f.bacteriaA *= 1 - 0.6 * k; f.bacteriaN *= 1 - 0.6 * k;
        for (const x of fishHere) x.stress = clamp(x.stress + 10 * (p / 25), 0, 100);
        message = t('Air keran tanpa penetral: klorin membunuh sebagian bakteri baik dan ikan stres.', 'Untreated tap water: chlorine killed some good bacteria and stressed the fish.');
      }
      s.counters.waterChange++; s.counters.bestCleanliness = Math.max(s.counters.bestCleanliness, f.cleanliness); addXp(s, 'water_change', now);
      break;
    }
    case 'addMedia': {
      const f = fac(s, a.facilityId); const e = filterById(f, a.equipmentId); const it = ITEM_BY_ID[a.itemId];
      if (!it?.media) throw new GameError('invalid');
      const media = (e.media ??= []);
      if (media.length >= (ITEM_BY_ID[e.itemId].equip!.slots ?? 2)) throw new GameError('no_slot');
      invTake(s, it.id); media.push({ itemId: it.id, clog: 0, life: 100 });
      break;
    }
    case 'removeMedia': {
      const f = fac(s, a.facilityId); const e = filterById(f, a.equipmentId); const media = e.media ?? [];
      const m = media[a.slot]; if (!m) throw new GameError('invalid');
      loseBacteria(f, e, a.slot, 1);
      media.splice(a.slot, 1);
      if (ITEM_BY_ID[m.itemId]?.media?.durable) invAdd(s, m.itemId, 1);
      break;
    }
    case 'rinseMedia': {
      const f = fac(s, a.facilityId); const e = filterById(f, a.equipmentId); const m = (e.media ?? [])[a.slot];
      if (!m || (a.water !== 'tank' && a.water !== 'tap')) throw new GameError('invalid');
      if (!ITEM_BY_ID[m.itemId]?.media?.durable) throw new GameError('not_rinsable');
      loseBacteria(f, e, a.slot, a.water === 'tap' ? 0.9 : 0.1);
      m.clog = a.water === 'tap' ? 0 : m.clog * 0.15;
      message = a.water === 'tap'
        ? t('Media bersih total, tapi klorin air keran membunuh bakteri di dalamnya.', 'Media fully clean, but tap chlorine killed the bacteria living in it.')
        : t('Media dibilas dengan air akuarium. Bakteri tetap aman.', 'Media rinsed in tank water. Bacteria stay safe.');
      break;
    }
    case 'setThermostat': {
      const f = fac(s, a.facilityId); const e = f.equipment.find((x) => x.id === a.equipmentId); const eq = e && ITEM_BY_ID[e.itemId]?.equip;
      if (!e || eq?.type !== 'heater' || !Number.isFinite(a.value)) throw new GameError('invalid');
      e.setting = clamp(Math.round(a.value * 2) / 2, eq.min ?? 16, eq.max ?? 32);
      break;
    }
    case 'setLight': {
      const f = fac(s, a.facilityId);
      if (f.kind !== 'aquarium' || !Number.isFinite(a.hours)) throw new GameError('invalid');
      f.lightHours = clamp(Math.round(a.hours), 0, 14);
      break;
    }
    case 'useWater': {
      const f = fac(s, a.facilityId); const it = ITEM_BY_ID[a.itemId];
      if (!it?.water?.bacteria) throw new GameError('invalid');
      invTake(s, it.id);
      const cap = equipmentStats(f).bioCap;
      f.bacteriaA = Math.min(cap, f.bacteriaA + cap * it.water.bacteria); f.bacteriaN = Math.min(cap, f.bacteriaN + cap * it.water.bacteria);
      message = t('Bakteri baik ditambahkan', 'Good bacteria added');
      break;
    }
    case 'install': {
      const f = fac(s, a.facilityId); const it = ITEM_BY_ID[a.itemId];
      if (!it?.equip) throw new GameError('invalid');
      if (it.for && it.for !== 'both' && it.for !== f.kind) throw new GameError('wrong_habitat');
      if (f.equipment.length >= lvl(f.kind, f.level).equipSlots) throw new GameError('no_slot');
      if (it.equip.type === 'heater' && f.equipment.some((e) => ITEM_BY_ID[e.itemId]?.equip?.type === 'heater')) throw new GameError('one_heater');
      invTake(s, it.id); f.equipment.push({ id: uid(), itemId: it.id, level: 1, on: true, ...(it.equip.type === 'filter' ? { media: [] } : {}) });
      break;
    }
    case 'uninstall': {
      const f = fac(s, a.facilityId); const e = f.equipment.find((x) => x.id === a.equipmentId); if (!e) throw new GameError('invalid');
      for (let i = (e.media ?? []).length - 1; i >= 0; i--) { const m = e.media![i]; loseBacteria(f, e, i, 1); if (ITEM_BY_ID[m.itemId]?.media?.durable) invAdd(s, m.itemId, 1); }
      f.equipment = f.equipment.filter((x) => x.id !== e.id); invAdd(s, e.itemId, 1); break;
    }
    case 'toggleEquipment': {
      const e = fac(s, a.facilityId).equipment.find((x) => x.id === a.equipmentId); if (!e) throw new GameError('invalid'); e.on = !e.on; break;
    }
    case 'upgradeEquipment': {
      const e = fac(s, a.facilityId).equipment.find((x) => x.id === a.equipmentId); if (!e) throw new GameError('invalid');
      if (e.level >= 3) throw new GameError('max_level');
      pay(s, Math.ceil(ITEM_BY_ID[e.itemId].price * 0.5 * e.level)); e.level++; break;
    }
    case 'placeDecor': {
      const f = fac(s, a.facilityId); const it = ITEM_BY_ID[a.itemId];
      if (!it?.decor) throw new GameError('invalid');
      if (it.for && it.for !== 'both' && it.for !== f.kind) throw new GameError('wrong_habitat');
      if (f.decorations.length >= lvl(f.kind, f.level).decorSlots) throw new GameError('no_slot');
      invTake(s, it.id); f.decorations.push(it.id); break;
    }
    case 'removeDecor': {
      const f = fac(s, a.facilityId); const d = f.decorations[a.index]; if (!d) throw new GameError('invalid');
      f.decorations.splice(a.index, 1); invAdd(s, d, 1); break;
    }
    case 'treat': {
      const fi = fishById(s, a.fishId); const it = ITEM_BY_ID[a.itemId]; if (!it?.treat) throw new GameError('invalid');
      invTake(s, it.id);
      fi.health = clamp(fi.health + (it.treat.health ?? 0), 0, 100); fi.stress = clamp(fi.stress - (it.treat.stress ?? 0), 0, 100);
      if (it.treat.cure) fi.sick = false;
      s.counters.treatments++; addXp(s, 'treat', now);
      message = t(`${fi.name} dirawat`, `${fi.name} treated`);
      break;
    }
    case 'upgradeFacility': {
      const f = fac(s, a.facilityId); if (f.level >= 5) throw new GameError('max_level');
      const next = lvl(f.kind, f.level + 1);
      if (levelFromXp(s.xp) < next.requiredLevel) throw new GameError('level_required', { level: next.requiredLevel });
      pay(s, next.upgradeCost); f.level++; s.counters.upgrades++; addXp(s, 'upgrade', now);
      message = t(`${f.name} naik ke level ${f.level}! Muat ${next.capacity} ikan.`, `${f.name} reached level ${f.level}! Holds ${next.capacity} fish.`);
      break;
    }
    case 'buyFacility': {
      const owned = s.facilities.filter((x) => x.kind === a.kind).length;
      const offer = EXTRA_FACILITY[a.kind][owned]; if (!offer) throw new GameError('max_facilities');
      if (levelFromXp(s.xp) < offer.level) throw new GameError('level_required', { level: offer.level });
      pay(s, offer.cost);
      const nf = newFacility(a.kind, `${a.kind === 'pond' ? 'Kolam' : 'Akuarium'} ${owned + 1}`);
      // comes with a basic filter, but a new tank has no good bacteria yet (it must cycle)
      nf.equipment = [{ id: uid(), itemId: 'filter_basic', level: 1, on: true, media: [slot('media_sponge'), slot('media_ceramic')] }];
      s.facilities.push(nf); addXp(s, 'upgrade', now);
      message = t(`${nf.name} siap! Filter dasar terpasang. Air baru belum punya bakteri baik: mulai dengan sedikit ikan atau pakai bakteri botolan.`,
        `${nf.name} is ready! A basic filter is installed. New water has no good bacteria yet: start with a few fish or use bottled bacteria.`);
      break;
    }
    case 'renameFacility': {
      const f = fac(s, a.facilityId); const name = a.name.trim().slice(0, 30); if (!name) throw new GameError('invalid'); f.name = name; break;
    }
    case 'claimChallenge': {
      const c = CHALLENGE_BY_ID[a.challengeId]; if (!c) throw new GameError('invalid');
      const st = challengeStatus(s, c);
      if (st.status === 'claimed') throw new GameError('already_claimed');
      if (st.status !== 'completed') throw new GameError('not_completed');
      s.challenges = s.challenges.filter((x) => x.id !== c.id); s.challenges.push({ id: c.id, claimedAt: now.toISOString() });
      s.coins += c.reward.coins ?? 0;
      if (c.reward.xp) addXp(s, 'challenge', now, c.reward.xp);
      for (const r of c.reward.items ?? []) invAdd(s, r.itemId, r.qty);
      message = t(`Tantangan "${c.name.id}" selesai!`, `Challenge "${c.name.en}" complete!`);
      break;
    }
    case 'saveSettings': s.settings = { ...a.settings }; break;
    case 'updateProfile': {
      const n = a.username.trim().slice(0, 24); if (n.length < 3) throw new GameError('invalid');
      s.profile.username = n; s.profile.avatar = SPECIES_BY_ID[a.avatar] ? a.avatar : s.profile.avatar; break;
    }
    default: throw new GameError('invalid');
  }
  postAction(s, now);
  s.version++;
  return { state: s, message };
}

/** Unlocks + achievements that follow from any state change. */
export function postAction(s: WorldState, now: Date) {
  for (const id of unlockableSpecies(s)) {
    if (!s.unlockedSpecies.includes(id)) {
      s.unlockedSpecies.push(id); addXp(s, 'unlock', now);
      const sp = SPECIES_BY_ID[id];
      log(s, now, 'unlock', t(`Spesies baru terbuka: ${sp.name.id}`, `New species unlocked: ${sp.name.en}`));
    }
  }
  for (const a of ACHIEVEMENTS) {
    if (s.achievements.some((x) => x.id === a.id)) continue;
    if (metricValue(s, a.metric) >= a.target) {
      s.achievements.push({ id: a.id, at: now.toISOString() }); s.coins += a.coins;
      log(s, now, 'achievement', t(`Prestasi: ${a.name.id} (+${a.coins} koin)`, `Achievement: ${a.name.en} (+${a.coins} coins)`));
    }
  }
}

export const stageOfFish = (f: Fish) => stageOf(f.sizeCm, SPECIES_BY_ID[f.speciesId]);
