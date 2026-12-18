import type { ChallengeDef, Metric, WorldState } from './types';
import { SPECIES, SPECIES_BY_ID } from './catalog/species';
import { CHALLENGES } from './catalog/challenges';
import { marketValue, stageOf } from './sim';

/** Cumulative XP needed to reach a level. Level 1 = 0 XP. */
export const xpForLevel = (level: number) => Math.round(60 * Math.pow(Math.max(0, level - 1), 1.6));
export function levelFromXp(xp: number) {
  let l = 1;
  while (l < 99 && xpForLevel(l + 1) <= xp) l++;
  return l;
}
export function levelProgress(xp: number) {
  const l = levelFromXp(xp), a = xpForLevel(l), b = xpForLevel(l + 1);
  return { level: l, into: xp - a, need: b - a, pct: (xp - a) / (b - a) };
}

/** Daily XP caps per source stop farming by repeating cheap actions. */
export const XP_RULES: Record<string, { xp: number; cap: number }> = {
  feed: { xp: 2, cap: 40 },
  clean: { xp: 8, cap: 48 },
  water_change: { xp: 5, cap: 25 },
  buy_fish: { xp: 5, cap: 50 },
  sell_fish: { xp: 5, cap: 50 },
  stage_up: { xp: 25, cap: 400 },
  upgrade: { xp: 50, cap: 100000 },
  unlock: { xp: 20, cap: 100000 },
  challenge: { xp: 0, cap: 1000000 },
  treat: { xp: 3, cap: 15 }
};

export const serverDay = (now: Date) => now.toISOString().slice(0, 10);

export function addXp(s: WorldState, source: string, now: Date, amount?: number) {
  const rule = XP_RULES[source] ?? { xp: 0, cap: 0 };
  const day = serverDay(now);
  if (s.dailyXp.date !== day) s.dailyXp = { date: day, bySource: {} };
  const used = s.dailyXp.bySource[source] ?? 0;
  const want = amount ?? rule.xp;
  const got = Math.max(0, Math.min(want, rule.cap - used));
  s.dailyXp.bySource[source] = used + got;
  s.xp += got;
  return got;
}

export function metricValue(s: WorldState, m: Metric): number {
  const fish = s.fish;
  const sp = (id: string) => SPECIES_BY_ID[id];
  const rareRank = (r: string) => ['rare', 'epic', 'legendary'].includes(r);
  switch (m) {
    case 'fish_owned': return fish.length;
    case 'feed_count': return s.counters.feed;
    case 'clean_count': return s.counters.clean;
    case 'water_change_count': return s.counters.waterChange;
    case 'best_cleanliness': return Math.floor(s.counters.bestCleanliness);
    case 'max_fish_size_cm': return Math.floor(fish.reduce((a, f) => Math.max(a, f.sizeCm), 0));
    case 'max_growth_cm': return Math.floor(fish.reduce((a, f) => Math.max(a, f.sizeCm - (f.startSizeCm ?? f.sizeCm)), 0) * 10) / 10;
    case 'species_owned': return new Set(fish.map((f) => f.speciesId)).size;
    case 'aquarium_level': return s.facilities.filter((f) => f.kind === 'aquarium').reduce((a, f) => Math.max(a, f.level), 0);
    case 'pond_level': return s.facilities.filter((f) => f.kind === 'pond').reduce((a, f) => Math.max(a, f.level), 0);
    case 'adult_count': return fish.filter((f) => stageOf(f.sizeCm, sp(f.speciesId)) === 'adult').length;
    case 'rare_owned': return fish.filter((f) => rareRank(sp(f.speciesId).rarity)).length;
    case 'rare_species_owned': return new Set(fish.filter((f) => rareRank(sp(f.speciesId).rarity)).map((f) => f.speciesId)).size;
    case 'predator_owned': return fish.filter((f) => sp(f.speciesId).category === 'predator').length;
    case 'player_level': return levelFromXp(s.xp);
    case 'collection_value': return fish.reduce((a, f) => a + marketValue(f), 0);
    case 'fish_sold': return s.counters.fishSold;
    case 'equipment_installed': return s.facilities.reduce((a, f) => a + f.equipment.length, 0);
    case 'facilities_maxed': return (s.facilities.some((f) => f.kind === 'aquarium' && f.level >= 5) ? 1 : 0) + (s.facilities.some((f) => f.kind === 'pond' && f.level >= 5) ? 1 : 0);
  }
}

export type ChallengeStatus = 'locked' | 'active' | 'completed' | 'claimed';
export function challengeStatus(s: WorldState, c: ChallengeDef): { status: ChallengeStatus; progress: number } {
  const claimed = s.challenges.find((x) => x.id === c.id)?.claimedAt;
  const progress = Math.min(c.target, metricValue(s, c.metric));
  if (claimed) return { status: 'claimed', progress: c.target };
  if (c.requires?.level && levelFromXp(s.xp) < c.requires.level) return { status: 'locked', progress };
  if (c.requires?.challenge && !s.challenges.find((x) => x.id === c.requires!.challenge && x.claimedAt)) return { status: 'locked', progress };
  return { status: progress >= c.target ? 'completed' : 'active', progress };
}
export const allChallengeStatus = (s: WorldState) => CHALLENGES.map((c) => ({ def: c, ...challengeStatus(s, c) }));

/** Is a species purchasable for this player? */
export function speciesUnlockReason(s: WorldState, speciesId: string): null | { level?: number; challenge?: string } {
  const sp = SPECIES_BY_ID[speciesId];
  const lv = levelFromXp(s.xp);
  const needChal = sp.unlockChallenge && !s.challenges.find((x) => x.id === sp.unlockChallenge && x.claimedAt);
  if (lv < sp.unlockLevel || needChal) return { level: lv < sp.unlockLevel ? sp.unlockLevel : undefined, challenge: needChal ? sp.unlockChallenge : undefined };
  return null;
}
export const unlockableSpecies = (s: WorldState) => SPECIES.filter((sp) => !speciesUnlockReason(s, sp.id)).map((sp) => sp.id);
