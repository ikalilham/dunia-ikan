import type { ItemDef } from '../types';

const t = (id: string, en: string) => ({ id, en });

export const ITEMS: ItemDef[] = [
  // ---------- Food (one unit = one feeding portion for the whole facility) ----------
  { id: 'food_basic', name: t('Pelet dasar', 'Basic pellets'), description: t('Pakan harian murah untuk ikan hias.', 'Cheap daily food for ornamental fish.'),
    category: 'food', rarity: 'common', price: 20, packQty: 10, sellable: false, unlockLevel: 1,
    food: { nutrition: 25, target: 'ornamental', efficiency: 0.8, waste: 3 } },
  { id: 'food_premium', name: t('Pelet premium', 'Premium pellets'), description: t('Nutrisi tinggi, sedikit kotoran, ikan lebih senang.', 'High nutrition, low waste, happier fish.'),
    category: 'food', rarity: 'uncommon', price: 60, packQty: 10, sellable: false, unlockLevel: 2,
    food: { nutrition: 35, target: 'ornamental', efficiency: 1, waste: 1.5, happiness: 4 } },
  { id: 'food_growth', name: t('Pakan pertumbuhan', 'Growth food'), description: t('Mempercepat pertumbuhan selama 6 jam.', 'Speeds up growth for 6 hours.'),
    category: 'food', rarity: 'uncommon', price: 90, packQty: 10, sellable: false, unlockLevel: 4,
    food: { nutrition: 30, target: 'all', efficiency: 0.9, waste: 4, growth: 6 } },
  { id: 'food_color', name: t('Pakan pencerah warna', 'Colour-enhancing food'), description: t('Warna ikan makin cerah dan nilai jualnya naik.', 'Brighter colours and higher market value.'),
    category: 'food', rarity: 'rare', price: 80, packQty: 10, sellable: false, unlockLevel: 5,
    food: { nutrition: 25, target: 'ornamental', efficiency: 0.9, waste: 2.5, color: 3, happiness: 2 } },
  { id: 'food_predator', name: t('Udang beku', 'Frozen shrimp'), description: t('Pakan daging untuk ikan predator.', 'Meaty food for predator fish.'),
    category: 'food', rarity: 'common', price: 70, packQty: 10, sellable: false, unlockLevel: 1,
    food: { nutrition: 40, target: 'predator', efficiency: 0.9, waste: 5 } },
  { id: 'food_special', name: t('Cacing darah', 'Bloodworms'), description: t('Camilan khusus semua ikan, mengurangi stres.', 'Special treat for all fish, lowers stress.'),
    category: 'food', rarity: 'rare', price: 120, packQty: 10, sellable: false, unlockLevel: 6,
    food: { nutrition: 35, target: 'all', efficiency: 1, waste: 3, stress: 10, happiness: 3 } },
  // ---------- Equipment ----------
  { id: 'filter_basic', name: t('Filter dasar', 'Basic filter'), description: t('Filter gantung 300 L/jam.', 'Hang-on filter, 300 L/h.'),
    category: 'equipment', rarity: 'common', price: 120, packQty: 1, sellable: true, unlockLevel: 1, for: 'both', equip: { type: 'filter', power: 300 } },
  { id: 'filter_advanced', name: t('Filter canggih', 'Advanced filter'), description: t('Filter bertingkat 800 L/jam.', 'Multi-stage filter, 800 L/h.'),
    category: 'equipment', rarity: 'uncommon', price: 380, packQty: 1, sellable: true, unlockLevel: 3, for: 'both', equip: { type: 'filter', power: 800 } },
  { id: 'filter_external', name: t('Filter eksternal', 'External filter'), description: t('Canister eksternal 2.000 L/jam.', 'External canister, 2,000 L/h.'),
    category: 'equipment', rarity: 'rare', price: 950, packQty: 1, sellable: true, unlockLevel: 6, for: 'both', equip: { type: 'filter', power: 2000 } },
  { id: 'filter_premium', name: t('Sistem filtrasi premium', 'Premium filtration system'), description: t('Filtrasi biologis lengkap 6.000 L/jam.', 'Full biological filtration, 6,000 L/h.'),
    category: 'equipment', rarity: 'epic', price: 2600, packQty: 1, sellable: true, unlockLevel: 10, for: 'both', equip: { type: 'filter', power: 6000 } },
  { id: 'aerator_small', name: t('Aerator kecil', 'Small air pump'), description: t('Batu udara untuk tambahan oksigen.', 'Air stone for extra oxygen.'),
    category: 'equipment', rarity: 'common', price: 80, packQty: 1, sellable: true, unlockLevel: 1, for: 'both', equip: { type: 'aerator', power: 200 } },
  { id: 'aerator_large', name: t('Aerator besar', 'Large air pump'), description: t('Pompa udara kuat untuk kolam.', 'Strong air pump for ponds.'),
    category: 'equipment', rarity: 'uncommon', price: 320, packQty: 1, sellable: true, unlockLevel: 4, for: 'both', equip: { type: 'aerator', power: 1200 } },
  { id: 'heater', name: t('Pemanas air', 'Heater'), description: t('Menjaga suhu akuarium di 28°C.', 'Keeps the aquarium at 28°C.'),
    category: 'equipment', rarity: 'common', price: 150, packQty: 1, sellable: true, unlockLevel: 2, for: 'aquarium', equip: { type: 'heater', power: 28 } },
  { id: 'chiller', name: t('Pendingin air', 'Chiller'), description: t('Menjaga suhu di 22°C untuk mas koki.', 'Keeps water at 22°C for goldfish.'),
    category: 'equipment', rarity: 'uncommon', price: 420, packQty: 1, sellable: true, unlockLevel: 5, for: 'aquarium', equip: { type: 'heater', power: 22 } },
  // ---------- Decorations ----------
  { id: 'deco_rock', name: t('Batu alam', 'River rocks'), description: t('Tempat berlindung alami.', 'Natural hiding places.'),
    category: 'decoration', rarity: 'common', price: 40, packQty: 1, sellable: true, unlockLevel: 1, for: 'both', decor: { happiness: 2, model: 'rock' } },
  { id: 'deco_plant', name: t('Tanaman air', 'Aquatic plants'), description: t('Tanaman hidup yang menyerap kotoran.', 'Live plants that absorb waste.'),
    category: 'decoration', rarity: 'common', price: 50, packQty: 1, sellable: true, unlockLevel: 1, for: 'both', decor: { happiness: 3, oxygen: 2, model: 'plant' } },
  { id: 'deco_wood', name: t('Kayu apung', 'Driftwood'), description: t('Akar kayu yang menenangkan ikan.', 'Calming driftwood roots.'),
    category: 'decoration', rarity: 'uncommon', price: 90, packQty: 1, sellable: true, unlockLevel: 2, for: 'aquarium', decor: { happiness: 3, model: 'wood' } },
  { id: 'deco_castle', name: t('Kastil', 'Castle'), description: t('Ornamen kastil klasik.', 'Classic castle ornament.'),
    category: 'decoration', rarity: 'uncommon', price: 120, packQty: 1, sellable: true, unlockLevel: 3, for: 'aquarium', decor: { happiness: 3, model: 'castle' } },
  { id: 'deco_lily', name: t('Teratai', 'Water lilies'), description: t('Daun teratai mengapung memberi teduh.', 'Floating lily pads give shade.'),
    category: 'decoration', rarity: 'common', price: 60, packQty: 1, sellable: true, unlockLevel: 1, for: 'pond', decor: { happiness: 3, oxygen: 2, model: 'lily' } },
  { id: 'deco_lantern', name: t('Lampion batu', 'Stone lantern'), description: t('Lampion batu bergaya taman Jepang.', 'Japanese garden stone lantern.'),
    category: 'decoration', rarity: 'rare', price: 300, packQty: 1, sellable: true, unlockLevel: 6, for: 'pond', decor: { happiness: 4, model: 'lantern' } },
  { id: 'deco_waterfall', name: t('Air terjun mini', 'Mini waterfall'), description: t('Gemericik air yang menambah oksigen.', 'Splashing water that adds oxygen.'),
    category: 'decoration', rarity: 'epic', price: 800, packQty: 1, sellable: true, unlockLevel: 8, for: 'pond', decor: { happiness: 5, oxygen: 10, model: 'waterfall' } },
  // ---------- Treatment ----------
  { id: 'med_general', name: t('Obat ikan', 'Fish medicine'), description: t('Menyembuhkan penyakit dan memulihkan kesehatan +40.', 'Cures illness and restores +40 health.'),
    category: 'treatment', rarity: 'common', price: 70, packQty: 1, sellable: false, unlockLevel: 1, treat: { health: 40, cure: true } },
  { id: 'med_salt', name: t('Garam ikan', 'Aquarium salt'), description: t('Mengurangi stres -25 dan kesehatan +10.', 'Reduces stress -25 and health +10.'),
    category: 'treatment', rarity: 'common', price: 30, packQty: 1, sellable: false, unlockLevel: 1, treat: { health: 10, stress: 25 } },
  // ---------- Special ----------
  { id: 'token_unlock', name: t('Token buka', 'Unlock token'), description: t('Hadiah langka. Disimpan untuk fitur mendatang.', 'Rare reward. Kept for upcoming features.'),
    category: 'special', rarity: 'epic', price: 0, packQty: 1, sellable: false, unlockLevel: 99 }
];

export const ITEM_BY_ID: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
