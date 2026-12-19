import type { FacilityKind } from '../types';

export interface FacilityLevel {
  level: number;
  volumeL: number;
  dims: [number, number, number];  // width, height(depth of water), length in metres (scene units)
  capacity: number;                // max fish
  equipSlots: number;
  decorSlots: number;
  upgradeCost: number;             // cost to reach this level from previous
  requiredLevel: number;           // player level needed
}

export const FACILITY_LEVELS: Record<FacilityKind, FacilityLevel[]> = {
  aquarium: [
    { level: 1, volumeL: 80, dims: [0.8, 0.4, 0.35], capacity: 4, equipSlots: 2, decorSlots: 3, upgradeCost: 0, requiredLevel: 1 },
    { level: 2, volumeL: 160, dims: [1.0, 0.5, 0.4], capacity: 6, equipSlots: 3, decorSlots: 4, upgradeCost: 400, requiredLevel: 3 },
    { level: 3, volumeL: 300, dims: [1.3, 0.55, 0.5], capacity: 9, equipSlots: 3, decorSlots: 6, upgradeCost: 1100, requiredLevel: 6 },
    { level: 4, volumeL: 520, dims: [1.6, 0.6, 0.6], capacity: 12, equipSlots: 4, decorSlots: 8, upgradeCost: 2600, requiredLevel: 10 },
    { level: 5, volumeL: 900, dims: [2.0, 0.7, 0.7], capacity: 16, equipSlots: 5, decorSlots: 10, upgradeCost: 5500, requiredLevel: 14 }
  ],
  pond: [
    { level: 1, volumeL: 1200, dims: [2.4, 0.6, 1.6], capacity: 4, equipSlots: 2, decorSlots: 3, upgradeCost: 0, requiredLevel: 1 },
    { level: 2, volumeL: 2500, dims: [3.0, 0.7, 2.0], capacity: 6, equipSlots: 3, decorSlots: 4, upgradeCost: 700, requiredLevel: 4 },
    { level: 3, volumeL: 5000, dims: [3.8, 0.8, 2.6], capacity: 9, equipSlots: 3, decorSlots: 6, upgradeCost: 1800, requiredLevel: 7 },
    { level: 4, volumeL: 9000, dims: [4.6, 0.9, 3.2], capacity: 12, equipSlots: 4, decorSlots: 8, upgradeCost: 4000, requiredLevel: 11 },
    { level: 5, volumeL: 15000, dims: [5.6, 1.0, 3.8], capacity: 16, equipSlots: 5, decorSlots: 10, upgradeCost: 8000, requiredLevel: 15 }
  ]
};

/** Buying an extra facility. Index 0 = the free starter. Each bought facility comes with a basic filter (sponge + ceramic), not yet cycled. */
export const EXTRA_FACILITY = {
  aquarium: [{ cost: 0, level: 1 }, { cost: 600, level: 3 }, { cost: 1500, level: 6 }, { cost: 3500, level: 10 }, { cost: 7000, level: 14 }],
  pond: [{ cost: 0, level: 1 }, { cost: 1500, level: 5 }, { cost: 4000, level: 9 }, { cost: 8000, level: 13 }]
} as const;

export const lvl = (kind: FacilityKind, level: number) => FACILITY_LEVELS[kind][Math.max(1, Math.min(5, level)) - 1];

// Environment constants shared with SQL (see 0003_functions.sql)
export const ENV = {
  aquarium: { ambientTemp: 25, surfaceO2: 45 },
  pond: { ambientTemp: 27, surfaceO2: 60 },
  tapTemp: 25,
  cleanCooldownH: 1,
  waterChangeCooldownH: 1,
  offlineCapH: 24,
  waterChangeCostPerL: 0.02
};
