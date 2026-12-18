import { describe, expect, it } from 'vitest';
import { applyAction, GameError, simulateWorld, starterState } from '../src/core/rules';
import { levelFromXp, xpForLevel, challengeStatus, metricValue } from '../src/core/progression';
import { CHALLENGE_BY_ID } from '../src/core/catalog/challenges';
import { SPECIES } from '../src/core/catalog/species';
import { stageOf, compatStress, sellPrice } from '../src/core/sim';
import type { WorldState } from '../src/core/types';

const T0 = new Date('2026-01-01T00:00:00Z');
const at = (h: number) => new Date(T0.getTime() + h * 3600000);
const fresh = () => starterState('u1', 'Tester', T0);
const aq = (s: WorldState) => s.facilities.find((f) => f.kind === 'aquarium')!;
const pond = (s: WorldState) => s.facilities.find((f) => f.kind === 'pond')!;
const noRng = () => 1;

describe('catalog', () => {
  it('has the 18 species from the design brief', () => {
    expect(SPECIES.length).toBe(18);
    expect(SPECIES.filter((s) => s.category === 'predator').length).toBe(6);
  });
});

describe('levels', () => {
  it('xp curve is monotonic', () => {
    for (let l = 1; l < 30; l++) expect(xpForLevel(l + 1)).toBeGreaterThan(xpForLevel(l));
    expect(levelFromXp(0)).toBe(1);
    expect(levelFromXp(xpForLevel(5))).toBe(5);
  });
});

describe('feeding', () => {
  it('reduces hunger, consumes food, adds waste and counts', () => {
    const s = fresh(); s.fish[0].hunger = 60;
    const r = applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_basic' }, T0, noRng).state;
    const f = r.fish.find((x) => x.facilityId === aq(s).id)!;
    expect(f.hunger).toBeLessThan(60);
    expect(r.inventory.find((i) => i.itemId === 'food_basic')!.qty).toBe(19);
    expect(aq(r).waste).toBeGreaterThan(aq(s).waste);
    expect(r.counters.feed).toBe(1);
    expect(r.xp).toBe(2);
  });
  it('overfeeding pollutes more', () => {
    const s = fresh(); s.fish[0].hunger = 0; s.fish[0].hunger = 0;
    const r = applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_basic' }, T0, noRng);
    expect(r.message?.en).toMatch(/Overfed/);
    expect(aq(r.state).waste).toBeGreaterThan(aq(s).waste + 20);
  });
  it('predator food is refused when no predator lives there', () => {
    const s = fresh(); s.inventory.push({ itemId: 'food_predator', qty: 5 });
    expect(() => applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_predator' }, T0)).toThrow(GameError);
  });
  it('daily XP cap stops farming', () => {
    let s = fresh(); s.inventory = [{ itemId: 'food_basic', qty: 100 }];
    for (let i = 0; i < 40; i++) s = applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_basic' }, T0, noRng).state;
    expect(s.xp).toBeLessThanOrEqual(40 + 20 * 2); // feed cap + possible unlock xp
    expect(s.dailyXp.bySource.feed).toBe(40);
  });
});

describe('economy', () => {
  it('buys a fish only with enough coins, capacity and habitat', () => {
    const s = fresh();
    const r = applyAction(s, { type: 'buyFish', speciesId: 'ryukin', facilityId: aq(s).id }, T0).state;
    expect(r.coins).toBe(300 - 70); expect(r.fish.length).toBe(3);
    expect(() => applyAction(s, { type: 'buyFish', speciesId: 'koi', facilityId: aq(s).id }, T0)).toThrow('wrong_habitat');
    const poor = fresh(); poor.coins = 10;
    expect(() => applyAction(poor, { type: 'buyFish', speciesId: 'ryukin', facilityId: aq(poor).id }, T0)).toThrow('not_enough_coins');
    expect(() => applyAction(s, { type: 'buyFish', speciesId: 'discus', facilityId: aq(s).id }, T0)).toThrow('species_locked');
  });
  it('sells a fish for 70% of market value', () => {
    const s = fresh(); const f = s.fish[0]; const p = sellPrice(f);
    const r = applyAction(s, { type: 'sellFish', fishId: f.id }, T0).state;
    expect(r.coins).toBe(300 + p + 50 /* first-sale achievement */); expect(r.fish.length).toBe(1);
  });
  it('upgrades need level and coins', () => {
    const s = fresh(); s.coins = 10000;
    expect(() => applyAction(s, { type: 'upgradeFacility', facilityId: aq(s).id }, T0)).toThrow('level_required');
    s.xp = xpForLevel(3);
    const r = applyAction(s, { type: 'upgradeFacility', facilityId: aq(s).id }, T0).state;
    expect(aq(r).level).toBe(2); expect(r.coins).toBe(10000 - 400);
  });
});

describe('simulation', () => {
  it('water degrades without care and fish get hungry', () => {
    const s = fresh(); simulateWorld(s, at(12), noRng);
    expect(aq(s).cleanliness).toBeLessThan(70);
    expect(s.fish[0].hunger).toBeGreaterThan(30);
  });
  it('offline time is capped at 24h', () => {
    const a = fresh(), b = fresh();
    simulateWorld(a, at(24), noRng); simulateWorld(b, at(24 * 10), noRng);
    expect(b.fish[0].ageHours).toBeCloseTo(a.fish[0].ageHours, 5);
  });
  it('fish grow with food and clean water, and never die from neglect', () => {
    let s = fresh(); s.inventory = [{ itemId: 'food_premium', qty: 200 }];
    const size0 = s.fish[0].sizeCm;
    for (let h = 1; h <= 72; h += 6) {
      s = applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_premium' }, at(h), noRng).state;
      if (h % 12 === 1) s = applyAction(s, { type: 'clean', facilityId: aq(s).id }, at(h), noRng).state;
    }
    expect(s.fish[0].sizeCm).toBeGreaterThan(size0);
    const n = fresh(); for (let d = 1; d <= 10; d++) simulateWorld(n, at(24 * d), noRng);
    expect(n.fish.length).toBe(2); expect(n.fish[0].health).toBeGreaterThanOrEqual(5);
  });
  it('clean has a cooldown', () => {
    const s = fresh(); const r = applyAction(s, { type: 'clean', facilityId: aq(s).id }, T0).state;
    expect(() => applyAction(r, { type: 'clean', facilityId: aq(s).id }, at(0.5))).toThrow('cooldown');
    expect(() => applyAction(r, { type: 'clean', facilityId: aq(s).id }, at(1.1))).not.toThrow();
  });
  it('compatibility is species specific', () => {
    const s = fresh();
    const small = { ...s.fish[0], id: 'a', speciesId: 'guppy', sizeCm: 3 };
    const oscar = { ...s.fish[0], id: 'b', speciesId: 'oscar', sizeCm: 30 };
    const goldfish = { ...s.fish[0], id: 'c', speciesId: 'oranda', sizeCm: 15 };
    expect(compatStress(small, [small, oscar])).toBeGreaterThan(0.3);
    expect(compatStress(goldfish, [goldfish, { ...goldfish, id: 'd' }])).toBe(0);
    expect(stageOf(30, SPECIES.find((x) => x.id === 'oscar')!)).toBe('adult');
  });
});

describe('challenges', () => {
  it('can only claim when progress is real, and only once', () => {
    let s = fresh(); s.inventory = [{ itemId: 'food_basic', qty: 50 }];
    const c = CHALLENGE_BY_ID.b_feed5;
    expect(() => applyAction(s, { type: 'claimChallenge', challengeId: c.id }, T0)).toThrow('not_completed');
    for (let i = 0; i < 5; i++) s = applyAction(s, { type: 'feed', facilityId: aq(s).id, itemId: 'food_basic' }, at(i), noRng).state;
    expect(challengeStatus(s, c).status).toBe('completed');
    const coins = s.coins;
    s = applyAction(s, { type: 'claimChallenge', challengeId: c.id }, at(6), noRng).state;
    expect(s.coins).toBe(coins + 40);
    expect(() => applyAction(s, { type: 'claimChallenge', challengeId: c.id }, at(6))).toThrow('already_claimed');
    expect(metricValue(s, 'feed_count')).toBe(5);
  });
  it('starter state does not complete any challenge for free', () => {
    const s = fresh();
    for (const id of Object.keys(CHALLENGE_BY_ID)) expect(challengeStatus(s, CHALLENGE_BY_ID[id]).status).not.toBe('completed');
  });
  it('pond starts usable', () => { const s = fresh(); expect(pond(s).equipment.length).toBe(1); });
});
