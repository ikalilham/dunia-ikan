// Core domain types. Pure data: no React, no Three.js, no network.
// These mirror the PostgreSQL schema in supabase/migrations (snake_case there, camelCase here).

export type Lang = 'id' | 'en';
export type Text = { id: string; en: string };

export type FacilityKind = 'aquarium' | 'pond';
export type FishCategory = 'ornamental' | 'predator';
export type Habitat = FacilityKind | 'both';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type GrowthStage = 'fry' | 'juvenile' | 'subadult' | 'adult';

/** Procedural model preset used when no GLB model is available. */
export type BodyShape = 'goldfish' | 'ranchu' | 'slender' | 'koi' | 'guppy' | 'betta' | 'angel' | 'disc' | 'arowana' | 'cichlid' | 'piranha' | 'gar' | 'snakehead';
export type TailShape = 'fan' | 'double' | 'fork' | 'veil' | 'round' | 'delta' | 'lyre';

export interface SwimStyle {
  speed: number;      // cruising speed in metres/second (scene units)
  turn: number;       // turn rate (rad/s)
  depth: number;      // preferred depth 0 (bottom) .. 1 (surface)
  wander: number;     // 0 calm .. 1 restless
  rest: number;       // 0 never rests .. 1 rests a lot
  school: number;     // 0 solitary .. 1 strongly schools with same species
}

export interface Species {
  id: string;
  name: Text;
  description: Text;
  category: FishCategory;
  family: 'goldfish' | 'other';
  habitat: Habitat;
  rarity: Rarity;
  price: number;
  maxSizeCm: number;
  growthCmPerDay: number;   // at ideal conditions
  weightK: number;          // grams = weightK * size^3
  tempMin: number;
  tempMax: number;
  aggression: number;       // 0..1
  preyRatio: number;        // predator may hunt fish smaller than preyRatio * own size (0 = never)
  metabolism: number;       // hunger points per hour at 26°C
  wasteFactor: number;      // waste per cm per hour
  spaceLitresPerCm: number; // litres needed per cm of length
  unlockLevel: number;
  unlockChallenge?: string;
  phMin: number;            // comfortable pH range
  phMax: number;
  model: { shape: BodyShape; tail: TailShape; colors: string[]; glb?: string };
  swim: SwimStyle;
}

export interface Fish {
  id: string;
  speciesId: string;
  name: string;
  facilityId: string;
  sizeCm: number;
  startSizeCm: number;    // size when acquired (for growth challenges)
  ageHours: number;
  colorVariant: number;   // index into species.model.colors
  colorScore: number;     // 0..100, raised by colour food, adds market value
  health: number;         // 0..100
  happiness: number;      // 0..100
  hunger: number;         // 0 full .. 100 starving
  stress: number;         // 0..100
  energy: number;         // 0..100
  nutrition: number;      // 0..100, recent nutrition that drives growth
  growthBoostHours: number;
  sick: boolean;
  purchasePrice: number;
  acquiredAt: string;
  // Breeding-ready fields (feature not active in v1)
  sex: 'm' | 'f';
  genes: Record<string, number>;
  parentA?: string | null;
  parentB?: string | null;
}

/** One piece of filter media sitting in a filter slot. */
export interface MediaSlot {
  itemId: string;
  clog: number;       // 0 clean .. 100 fully clogged (mechanical dirt)
  life: number;       // 100 fresh .. 0 exhausted (carbon, zeolite, peat)
}

export interface Equipment {
  id: string;
  itemId: string;
  level: number;      // 1..3
  on: boolean;
  setting?: number | null;   // thermostat target °C for heater/chiller
  media?: MediaSlot[];       // filters only
}

export interface Facility {
  id: string;
  kind: FacilityKind;
  name: string;
  level: number;          // 1..5
  waterQuality: number;   // 0..100
  oxygen: number;         // 0..100
  temperature: number;    // °C
  waste: number;          // 0..100
  cleanliness: number;    // 0..100 (algae / visible dirt)
  // water chemistry (nitrogen cycle)
  ammonia: number;        // ppm total ammonia (NH3/NH4+)
  nitrite: number;        // ppm NO2-
  nitrate: number;        // ppm NO3-
  ph: number;
  bacteriaA: number;      // ammonia-eating bacteria colony (surface units, ≤ bio capacity)
  bacteriaN: number;      // nitrite-eating bacteria colony
  lightHours: number;     // aquarium light per day (0..14); ponds use daylight
  equipment: Equipment[];
  decorations: string[];  // item ids
  lastCleanedAt: string | null;
  lastWaterChangeAt: string | null;
}

export interface InventoryEntry { itemId: string; qty: number }

export interface ChallengeState { id: string; claimedAt: string | null }

export interface Counters {
  feed: number; clean: number; waterChange: number; fishBought: number; fishSold: number;
  bestCleanliness: number; stageUps: number; upgrades: number; treatments: number;
}

export interface DailyXp { date: string; bySource: Record<string, number> }

export interface Profile {
  userId: string;
  username: string;
  avatar: string;   // emoji-free avatar key (colour + fish species)
  createdAt: string;
}

export interface Settings {
  quality: 'low' | 'medium' | 'high' | 'ultra';
  sound: number;  // 0..1
  music: number;  // 0..1
  cameraSpeed: number; // 0.5..2
  invertZoom: boolean;
  lang: Lang;
}

export interface GameEvent { at: string; type: string; text: Text; facilityId?: string }

export interface WorldState {
  profile: Profile;
  coins: number;
  xp: number;           // total experience
  facilities: Facility[];
  fish: Fish[];
  inventory: InventoryEntry[];
  challenges: ChallengeState[];
  achievements: { id: string; at: string }[];
  counters: Counters;
  dailyXp: DailyXp;
  unlockedSpecies: string[];
  settings: Settings;
  lastSimAt: string;     // server time of last simulation step
  events: GameEvent[];   // recent log (max 30)
  version: number;       // optimistic concurrency / change counter
}

export type ItemCategory = 'food' | 'equipment' | 'media' | 'decoration' | 'treatment' | 'water' | 'special';

export interface ItemDef {
  id: string;
  name: Text;
  description: Text;
  category: ItemCategory;
  rarity: Rarity;
  price: number;
  packQty: number;          // quantity received per purchase
  sellable: boolean;
  unlockLevel: number;
  for?: FacilityKind | 'both';
  // food
  food?: { nutrition: number; target: 'ornamental' | 'predator' | 'all'; efficiency: number; waste: number; growth?: number; color?: number; happiness?: number; stress?: number };
  // equipment
  equip?: { type: 'filter' | 'aerator' | 'heater' | 'light'; power: number; slots?: number; mode?: 'heat' | 'cool'; min?: number; max?: number };
  // filter media
  media?: { surface: number; mech: number; clogRate: number; durable: boolean; kind: 'mech' | 'bio' | 'carbon' | 'zeolite' | 'buffer' | 'acid'; lifeHours?: number; phTarget?: number };
  // water additives used on a whole facility
  water?: { bacteria?: number; conditioner?: boolean };
  // decoration
  decor?: { happiness: number; oxygen?: number; model: string };
  // treatment
  treat?: { health?: number; stress?: number; cure?: boolean };
}

export interface ChallengeDef {
  id: string;
  name: Text;
  description: Text;
  category: 'beginner' | 'intermediate' | 'advanced';
  metric: Metric;
  target: number;
  reward: { coins?: number; xp?: number; items?: { itemId: string; qty: number }[]; unlockSpecies?: string };
  requires?: { level?: number; challenge?: string };
}

export type Metric =
  | 'fish_owned' | 'feed_count' | 'clean_count' | 'water_change_count' | 'best_cleanliness'
  | 'max_fish_size_cm' | 'max_growth_cm' | 'species_owned' | 'aquarium_level' | 'pond_level' | 'adult_count'
  | 'rare_owned' | 'predator_owned' | 'player_level' | 'collection_value' | 'fish_sold'
  | 'equipment_installed' | 'rare_species_owned' | 'facilities_maxed';

export interface AchievementDef { id: string; name: Text; description: Text; metric: Metric; target: number; coins: number }

/** Every gameplay action the client can request. The backend validates all of them. */
export type Action =
  | { type: 'buyFish'; speciesId: string; facilityId: string }
  | { type: 'sellFish'; fishId: string }
  | { type: 'moveFish'; fishId: string; facilityId: string }
  | { type: 'renameFish'; fishId: string; name: string }
  | { type: 'buyItem'; itemId: string; qty: number }
  | { type: 'sellItem'; itemId: string; qty: number }
  | { type: 'feed'; facilityId: string; itemId: string }
  | { type: 'clean'; facilityId: string }
  | { type: 'waterChange'; facilityId: string; percent: 10 | 25 | 50; conditioner?: boolean }
  | { type: 'addMedia'; facilityId: string; equipmentId: string; itemId: string }
  | { type: 'removeMedia'; facilityId: string; equipmentId: string; slot: number }
  | { type: 'rinseMedia'; facilityId: string; equipmentId: string; slot: number; water: 'tank' | 'tap' }
  | { type: 'setThermostat'; facilityId: string; equipmentId: string; value: number }
  | { type: 'setLight'; facilityId: string; hours: number }
  | { type: 'useWater'; facilityId: string; itemId: string }
  | { type: 'install'; facilityId: string; itemId: string }
  | { type: 'uninstall'; facilityId: string; equipmentId: string }
  | { type: 'toggleEquipment'; facilityId: string; equipmentId: string }
  | { type: 'upgradeEquipment'; facilityId: string; equipmentId: string }
  | { type: 'placeDecor'; facilityId: string; itemId: string }
  | { type: 'removeDecor'; facilityId: string; index: number }
  | { type: 'treat'; fishId: string; itemId: string }
  | { type: 'upgradeFacility'; facilityId: string }
  | { type: 'buyFacility'; kind: FacilityKind }
  | { type: 'renameFacility'; facilityId: string; name: string }
  | { type: 'claimChallenge'; challengeId: string }
  | { type: 'saveSettings'; settings: Settings }
  | { type: 'updateProfile'; username: string; avatar: string };

export interface ActionResult { ok: boolean; error?: string; state: WorldState; message?: Text }
