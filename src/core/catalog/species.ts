import type { Species } from '../types';

// Species catalog v1. The SQL seed (supabase/migrations/0002_catalog.sql) is generated
// from this file by `npm run gen:seed`, so client and server always share the same numbers.
// Add a species here, regenerate the seed and ship a new migration.

const t = (id: string, en: string) => ({ id, en });

export const SPECIES: Species[] = [
  // ---------- Ornamental: goldfish ----------
  { id: 'oranda', name: t('Oranda', 'Oranda'), description: t('Mas koki berjambul lembut di kepala. Ramah dan cocok untuk pemula.', 'Goldfish with a soft head cap. Friendly and beginner-safe.'),
    category: 'ornamental', family: 'goldfish', habitat: 'aquarium', rarity: 'common', price: 60, maxSizeCm: 20, growthCmPerDay: 0.35, weightK: 0.028,
    tempMin: 18, tempMax: 28, aggression: 0.05, preyRatio: 0, metabolism: 3.2, wasteFactor: 0.06, spaceLitresPerCm: 3, unlockLevel: 1, phMin: 7.0, phMax: 8.0,
    model: { shape: 'goldfish', tail: 'fan', colors: ['#ff7a1a', '#f4f0ea', '#d8261c'] }, swim: { speed: 0.09, turn: 1.4, depth: 0.5, wander: 0.4, rest: 0.25, school: 0.3 } },
  { id: 'ryukin', name: t('Ryukin', 'Ryukin'), description: t('Punggung tinggi dan ekor panjang, aktif berenang.', 'High back and long tail, an active swimmer.'),
    category: 'ornamental', family: 'goldfish', habitat: 'aquarium', rarity: 'common', price: 70, maxSizeCm: 18, growthCmPerDay: 0.35, weightK: 0.03,
    tempMin: 18, tempMax: 28, aggression: 0.08, preyRatio: 0, metabolism: 3.4, wasteFactor: 0.06, spaceLitresPerCm: 3, unlockLevel: 1, phMin: 7.0, phMax: 8.0,
    model: { shape: 'goldfish', tail: 'double', colors: ['#fff1e4', '#e8341c', '#ffb21a'] }, swim: { speed: 0.11, turn: 1.6, depth: 0.55, wander: 0.55, rest: 0.2, school: 0.3 } },
  { id: 'fantail', name: t('Fantail', 'Fantail'), description: t('Mas koki ekor kipas yang tangguh, bisa di akuarium atau kolam.', 'Hardy fan-tailed goldfish for aquarium or pond.'),
    category: 'ornamental', family: 'goldfish', habitat: 'both', rarity: 'common', price: 50, maxSizeCm: 18, growthCmPerDay: 0.4, weightK: 0.026,
    tempMin: 16, tempMax: 29, aggression: 0.06, preyRatio: 0, metabolism: 3.2, wasteFactor: 0.06, spaceLitresPerCm: 3, unlockLevel: 1, phMin: 6.8, phMax: 8.2,
    model: { shape: 'goldfish', tail: 'fan', colors: ['#ff9a2a', '#ffcf5a', '#ff5a3a'] }, swim: { speed: 0.12, turn: 1.6, depth: 0.5, wander: 0.5, rest: 0.2, school: 0.4 } },
  { id: 'ranchu', name: t('Ranchu', 'Ranchu'), description: t('Raja mas koki tanpa sirip punggung, badan bulat.', 'The king of goldfish: round body, no dorsal fin.'),
    category: 'ornamental', family: 'goldfish', habitat: 'aquarium', rarity: 'uncommon', price: 160, maxSizeCm: 16, growthCmPerDay: 0.3, weightK: 0.034,
    tempMin: 18, tempMax: 27, aggression: 0.03, preyRatio: 0, metabolism: 3.0, wasteFactor: 0.065, spaceLitresPerCm: 3.2, unlockLevel: 3, phMin: 7.0, phMax: 8.0,
    model: { shape: 'ranchu', tail: 'double', colors: ['#ff6a1a', '#ffffff', '#c8201a'] }, swim: { speed: 0.07, turn: 1.2, depth: 0.4, wander: 0.3, rest: 0.4, school: 0.3 } },
  { id: 'telescope', name: t('Telescope', 'Telescope'), description: t('Mata menonjol seperti teropong. Penglihatan kurang, butuh air tenang.', 'Protruding telescope eyes. Poor sight, likes calm water.'),
    category: 'ornamental', family: 'goldfish', habitat: 'aquarium', rarity: 'uncommon', price: 140, maxSizeCm: 17, growthCmPerDay: 0.32, weightK: 0.03,
    tempMin: 18, tempMax: 27, aggression: 0.02, preyRatio: 0, metabolism: 3.0, wasteFactor: 0.06, spaceLitresPerCm: 3, unlockLevel: 4, unlockChallenge: 'b_clean3', phMin: 7.0, phMax: 8.0,
    model: { shape: 'goldfish', tail: 'double', colors: ['#2b2632', '#ff7a1a', '#c9c2b8'] }, swim: { speed: 0.07, turn: 1.1, depth: 0.45, wander: 0.3, rest: 0.4, school: 0.2 } },
  { id: 'lionhead', name: t('Lionhead', 'Lionhead'), description: t('Jambul tebal seperti surai singa, tanpa sirip punggung.', 'Thick wen like a lion mane, no dorsal fin.'),
    category: 'ornamental', family: 'goldfish', habitat: 'aquarium', rarity: 'rare', price: 320, maxSizeCm: 16, growthCmPerDay: 0.28, weightK: 0.035,
    tempMin: 18, tempMax: 27, aggression: 0.03, preyRatio: 0, metabolism: 3.0, wasteFactor: 0.065, spaceLitresPerCm: 3.2, unlockLevel: 7, phMin: 7.0, phMax: 8.0,
    model: { shape: 'ranchu', tail: 'fan', colors: ['#d8261c', '#ffd28a', '#f4f0ea'] }, swim: { speed: 0.07, turn: 1.2, depth: 0.4, wander: 0.3, rest: 0.45, school: 0.3 } },
  // ---------- Ornamental: other ----------
  { id: 'koi', name: t('Koi', 'Koi'), description: t('Ikan kolam klasik dengan pola warna indah. Bisa tumbuh besar.', 'Classic pond fish with beautiful patterns. Grows large.'),
    category: 'ornamental', family: 'other', habitat: 'pond', rarity: 'common', price: 90, maxSizeCm: 60, growthCmPerDay: 0.9, weightK: 0.014,
    tempMin: 12, tempMax: 30, aggression: 0.1, preyRatio: 0, metabolism: 3.0, wasteFactor: 0.05, spaceLitresPerCm: 12, unlockLevel: 1, phMin: 7.0, phMax: 8.5,
    model: { shape: 'koi', tail: 'fork', colors: ['#fffaf2', '#ff5a1f', '#1f1a1a', '#ffc23d'] }, swim: { speed: 0.18, turn: 1.0, depth: 0.55, wander: 0.4, rest: 0.15, school: 0.5 } },
  { id: 'guppy', name: t('Guppy', 'Guppy'), description: t('Kecil, ceria, ekor warna-warni. Suka bergerombol.', 'Small, cheerful, colourful tail. Loves schooling.'),
    category: 'ornamental', family: 'other', habitat: 'aquarium', rarity: 'common', price: 25, maxSizeCm: 5, growthCmPerDay: 0.12, weightK: 0.02,
    tempMin: 22, tempMax: 30, aggression: 0.05, preyRatio: 0, metabolism: 4.0, wasteFactor: 0.04, spaceLitresPerCm: 2, unlockLevel: 2, phMin: 7.0, phMax: 8.5,
    model: { shape: 'guppy', tail: 'delta', colors: ['#4fb3ff', '#ff4fa0', '#ffd23f', '#7cf27a'] }, swim: { speed: 0.14, turn: 3.0, depth: 0.7, wander: 0.8, rest: 0.1, school: 0.9 } },
  { id: 'betta', name: t('Cupang', 'Betta'), description: t('Sirip panjang menjuntai. Jantan agresif kepada sesama cupang.', 'Long flowing fins. Males fight other bettas.'),
    category: 'ornamental', family: 'other', habitat: 'aquarium', rarity: 'uncommon', price: 80, maxSizeCm: 7, growthCmPerDay: 0.12, weightK: 0.02,
    tempMin: 24, tempMax: 30, aggression: 0.55, preyRatio: 0, metabolism: 3.5, wasteFactor: 0.04, spaceLitresPerCm: 3, unlockLevel: 3, phMin: 6.0, phMax: 7.5,
    model: { shape: 'betta', tail: 'veil', colors: ['#c8102e', '#2a4bd7', '#7b2cbf', '#f4f0ea'] }, swim: { speed: 0.06, turn: 1.8, depth: 0.75, wander: 0.3, rest: 0.5, school: 0 } },
  { id: 'angelfish', name: t('Manfish', 'Angelfish'), description: t('Badan pipih tinggi dengan sirip panjang. Anggun.', 'Tall flat body with long fins. Elegant.'),
    category: 'ornamental', family: 'other', habitat: 'aquarium', rarity: 'uncommon', price: 120, maxSizeCm: 15, growthCmPerDay: 0.2, weightK: 0.02,
    tempMin: 24, tempMax: 30, aggression: 0.3, preyRatio: 0.25, metabolism: 3.2, wasteFactor: 0.05, spaceLitresPerCm: 4, unlockLevel: 5, unlockChallenge: 'b_species3', phMin: 6.0, phMax: 7.5,
    model: { shape: 'angel', tail: 'lyre', colors: ['#e8e6dc', '#1d1d1d', '#d9a63a'] }, swim: { speed: 0.07, turn: 1.3, depth: 0.6, wander: 0.3, rest: 0.3, school: 0.5 } },
  { id: 'discus', name: t('Discus', 'Discus'), description: t('Raja akuarium air tawar. Butuh air hangat dan sangat bersih.', 'King of freshwater tanks. Needs warm, very clean water.'),
    category: 'ornamental', family: 'other', habitat: 'aquarium', rarity: 'rare', price: 450, maxSizeCm: 18, growthCmPerDay: 0.18, weightK: 0.025,
    tempMin: 27, tempMax: 31, aggression: 0.15, preyRatio: 0, metabolism: 3.0, wasteFactor: 0.05, spaceLitresPerCm: 5, unlockLevel: 9, phMin: 5.5, phMax: 7.0,
    model: { shape: 'disc', tail: 'round', colors: ['#e8452c', '#2aa7c9', '#ffb21a'] }, swim: { speed: 0.06, turn: 1.0, depth: 0.5, wander: 0.2, rest: 0.4, school: 0.6 } },
  { id: 'arowana_red', name: t('Arwana Super Red', 'Super Red Arowana'), description: t('Ikan naga merah langka. Simbol keberuntungan, harga sangat tinggi.', 'Rare red dragon fish. A symbol of luck, very valuable.'),
    category: 'ornamental', family: 'other', habitat: 'aquarium', rarity: 'legendary', price: 2400, maxSizeCm: 70, growthCmPerDay: 0.35, weightK: 0.006,
    tempMin: 25, tempMax: 31, aggression: 0.45, preyRatio: 0.2, metabolism: 2.6, wasteFactor: 0.04, spaceLitresPerCm: 6, unlockLevel: 14, unlockChallenge: 'a_rare3', phMin: 6.0, phMax: 7.2,
    model: { shape: 'arowana', tail: 'round', colors: ['#d8261c', '#ff6a3a', '#ffb08a'] }, swim: { speed: 0.12, turn: 0.7, depth: 0.85, wander: 0.3, rest: 0.1, school: 0 } },
  // ---------- Predators ----------
  { id: 'oscar', name: t('Oscar', 'Oscar'), description: t('Cichlid cerdas dan rakus. Memangsa ikan kecil.', 'Smart, greedy cichlid. Eats small fish.'),
    category: 'predator', family: 'other', habitat: 'aquarium', rarity: 'uncommon', price: 200, maxSizeCm: 35, growthCmPerDay: 0.45, weightK: 0.03,
    tempMin: 23, tempMax: 30, aggression: 0.65, preyRatio: 0.3, metabolism: 3.6, wasteFactor: 0.08, spaceLitresPerCm: 6, unlockLevel: 5, unlockChallenge: 'i_adult', phMin: 6.0, phMax: 7.5,
    model: { shape: 'cichlid', tail: 'round', colors: ['#3a3a3a', '#ff6a1a', '#8a5a2a'] }, swim: { speed: 0.1, turn: 1.4, depth: 0.45, wander: 0.4, rest: 0.25, school: 0 } },
  { id: 'peacock_bass', name: t('Peacock Bass', 'Peacock Bass'), description: t('Pemburu cepat bercorak loreng. Cocok di kolam besar.', 'Fast striped hunter. Suited to large ponds.'),
    category: 'predator', family: 'other', habitat: 'both', rarity: 'rare', price: 380, maxSizeCm: 55, growthCmPerDay: 0.6, weightK: 0.012,
    tempMin: 24, tempMax: 31, aggression: 0.7, preyRatio: 0.35, metabolism: 4.0, wasteFactor: 0.08, spaceLitresPerCm: 10, unlockLevel: 8, phMin: 6.0, phMax: 7.5,
    model: { shape: 'cichlid', tail: 'fork', colors: ['#c9b23a', '#3a5a2a', '#e8452c'] }, swim: { speed: 0.2, turn: 1.5, depth: 0.5, wander: 0.6, rest: 0.1, school: 0 } },
  { id: 'snakehead', name: t('Gabus', 'Snakehead'), description: t('Predator kolam bertubuh panjang, kuat dan tahan banting.', 'Long-bodied pond predator, strong and hardy.'),
    category: 'predator', family: 'other', habitat: 'pond', rarity: 'uncommon', price: 180, maxSizeCm: 60, growthCmPerDay: 0.55, weightK: 0.008,
    tempMin: 20, tempMax: 32, aggression: 0.6, preyRatio: 0.35, metabolism: 3.4, wasteFactor: 0.07, spaceLitresPerCm: 8, unlockLevel: 4, unlockChallenge: 'b_feed5', phMin: 6.0, phMax: 8.0,
    model: { shape: 'snakehead', tail: 'round', colors: ['#4f5a3c', '#22281a', '#c9c4a0'] }, swim: { speed: 0.12, turn: 1.0, depth: 0.25, wander: 0.3, rest: 0.4, school: 0 } },
  { id: 'piranha', name: t('Piranha', 'Piranha'), description: t('Gigi tajam, perut merah. Lebih tenang bila berkelompok.', 'Sharp teeth, red belly. Calmer in groups.'),
    category: 'predator', family: 'other', habitat: 'aquarium', rarity: 'rare', price: 300, maxSizeCm: 30, growthCmPerDay: 0.35, weightK: 0.035,
    tempMin: 24, tempMax: 30, aggression: 0.75, preyRatio: 0.45, metabolism: 4.2, wasteFactor: 0.08, spaceLitresPerCm: 6, unlockLevel: 10, unlockChallenge: 'a_predator', phMin: 5.5, phMax: 7.5,
    model: { shape: 'piranha', tail: 'fork', colors: ['#7d8a96', '#e8452c', '#4a5560'] }, swim: { speed: 0.14, turn: 2.0, depth: 0.5, wander: 0.5, rest: 0.15, school: 0.7 } },
  { id: 'alligator_gar', name: t('Aligator Gar', 'Alligator Gar'), description: t('Ikan purba bermoncong buaya. Raksasa kolam.', 'Ancient fish with a crocodile snout. Pond giant.'),
    category: 'predator', family: 'other', habitat: 'pond', rarity: 'epic', price: 900, maxSizeCm: 120, growthCmPerDay: 0.8, weightK: 0.004,
    tempMin: 18, tempMax: 32, aggression: 0.5, preyRatio: 0.3, metabolism: 3.0, wasteFactor: 0.07, spaceLitresPerCm: 14, unlockLevel: 12, phMin: 6.5, phMax: 8.0,
    model: { shape: 'gar', tail: 'round', colors: ['#7a7a5a', '#3a3a2a', '#c9c4a0'] }, swim: { speed: 0.1, turn: 0.6, depth: 0.7, wander: 0.2, rest: 0.45, school: 0 } },
  { id: 'arowana_silver', name: t('Arwana Silver', 'Silver Arowana'), description: t('Pemburu permukaan yang melompat menangkap mangsa.', 'Surface hunter that leaps to catch prey.'),
    category: 'predator', family: 'other', habitat: 'aquarium', rarity: 'rare', price: 600, maxSizeCm: 90, growthCmPerDay: 0.6, weightK: 0.004,
    tempMin: 24, tempMax: 30, aggression: 0.6, preyRatio: 0.3, metabolism: 3.2, wasteFactor: 0.06, spaceLitresPerCm: 7, unlockLevel: 11, phMin: 6.0, phMax: 7.5,
    model: { shape: 'arowana', tail: 'round', colors: ['#c9d2d6', '#e8b04a', '#f2f6f8'] }, swim: { speed: 0.13, turn: 0.7, depth: 0.85, wander: 0.4, rest: 0.1, school: 0 } }
];

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
export const speciesFits = (s: Species, kind: 'aquarium' | 'pond') => s.habitat === 'both' || s.habitat === kind;
