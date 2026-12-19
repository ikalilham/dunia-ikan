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

