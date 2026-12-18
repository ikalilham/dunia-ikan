import type { AchievementDef, ChallengeDef } from '../types';

const t = (id: string, en: string) => ({ id, en });

export const CHALLENGES: ChallengeDef[] = [
  // ---------- Beginner ----------
  { id: 'b_own3', category: 'beginner', name: t('Teman pertama', 'First friends'), description: t('Miliki 3 ikan.', 'Own 3 fish.'),
    metric: 'fish_owned', target: 3, reward: { coins: 60, xp: 30 } },
  { id: 'b_feed5', category: 'beginner', name: t('Waktunya makan', 'Feeding time'), description: t('Beri makan ikan 5 kali.', 'Feed your fish 5 times.'),
    metric: 'feed_count', target: 5, reward: { coins: 40, xp: 30, items: [{ itemId: 'food_basic', qty: 10 }] } },
  { id: 'b_clean3', category: 'beginner', name: t('Si rajin bersih', 'Tidy keeper'), description: t('Bersihkan akuarium atau kolam 3 kali.', 'Clean an aquarium or pond 3 times.'),
    metric: 'clean_count', target: 3, reward: { coins: 60, xp: 40, items: [{ itemId: 'med_salt', qty: 2 }] } },
  { id: 'b_clean90', category: 'beginner', name: t('Air jernih', 'Crystal water'), description: t('Capai kebersihan air 90%.', 'Reach 90% water cleanliness.'),
    metric: 'best_cleanliness', target: 90, reward: { coins: 50, xp: 30 } },
  { id: 'b_grow1', category: 'beginner', name: t('Tumbuh besar', 'Growing up'), description: t('Besarkan seekor ikan 1 cm dari ukuran awalnya.', 'Grow a fish 1 cm from its starting size.'),
    metric: 'max_growth_cm', target: 1, reward: { coins: 80, xp: 50, items: [{ itemId: 'food_growth', qty: 5 }] } },
  { id: 'b_species3', category: 'beginner', name: t('Koleksi kecil', 'Small collection'), description: t('Miliki 3 spesies berbeda.', 'Own 3 different species.'),
    metric: 'species_owned', target: 3, reward: { coins: 100, xp: 60 }, requires: { level: 2 } },
  // ---------- Intermediate ----------
  { id: 'i_species5', category: 'intermediate', name: t('Kolektor', 'Collector'), description: t('Miliki 5 spesies berbeda.', 'Own 5 different species.'),
    metric: 'species_owned', target: 5, reward: { coins: 250, xp: 120 }, requires: { challenge: 'b_species3' } },
  { id: 'i_aq_up', category: 'intermediate', name: t('Akuarium lebih luas', 'Bigger tank'), description: t('Tingkatkan akuarium ke level 2.', 'Upgrade an aquarium to level 2.'),
    metric: 'aquarium_level', target: 2, reward: { coins: 150, xp: 100, items: [{ itemId: 'deco_plant', qty: 1 }] }, requires: { level: 3 } },
  { id: 'i_pond_up', category: 'intermediate', name: t('Kolam lebih luas', 'Bigger pond'), description: t('Tingkatkan kolam ke level 2.', 'Upgrade a pond to level 2.'),
    metric: 'pond_level', target: 2, reward: { coins: 200, xp: 100, items: [{ itemId: 'deco_lily', qty: 1 }] }, requires: { level: 4 } },
  { id: 'i_adult', category: 'intermediate', name: t('Dewasa', 'All grown up'), description: t('Besarkan seekor ikan sampai dewasa.', 'Raise a fish to adulthood.'),
    metric: 'adult_count', target: 1, reward: { coins: 300, xp: 150 }, requires: { level: 3 } },
  { id: 'i_rare', category: 'intermediate', name: t('Ikan langka', 'Rare find'), description: t('Miliki seekor ikan langka (rare ke atas).', 'Own a rare (or better) fish.'),
    metric: 'rare_owned', target: 1, reward: { coins: 300, xp: 150 }, requires: { level: 6 } },
  { id: 'i_equip5', category: 'intermediate', name: t('Teknisi', 'Technician'), description: t('Pasang total 5 peralatan.', 'Have 5 pieces of equipment installed.'),
    metric: 'equipment_installed', target: 5, reward: { coins: 150, xp: 80 } },
  // ---------- Advanced ----------
  { id: 'a_predator', category: 'advanced', name: t('Penjinak predator', 'Predator tamer'), description: t('Miliki 2 ikan predator.', 'Own 2 predator fish.'),
    metric: 'predator_owned', target: 2, reward: { coins: 500, xp: 250 }, requires: { level: 6 } },
  { id: 'a_rare3', category: 'advanced', name: t('Kolektor langka', 'Rare collector'), description: t('Miliki 3 spesies langka.', 'Own 3 rare species.'),
    metric: 'rare_species_owned', target: 3, reward: { coins: 1000, xp: 400, items: [{ itemId: 'token_unlock', qty: 1 }] }, requires: { challenge: 'i_rare' } },
  { id: 'a_level15', category: 'advanced', name: t('Ahli ikan', 'Fish master'), description: t('Capai level pemain 15.', 'Reach player level 15.'),
    metric: 'player_level', target: 15, reward: { coins: 2000, xp: 0 }, requires: { level: 10 } },
  { id: 'a_maxed', category: 'advanced', name: t('Fasilitas maksimal', 'Maxed out'), description: t('Tingkatkan satu akuarium dan satu kolam ke level 5.', 'Upgrade one aquarium and one pond to level 5.'),
    metric: 'facilities_maxed', target: 2, reward: { coins: 3000, xp: 800 }, requires: { level: 12 } },
  { id: 'a_value', category: 'advanced', name: t('Koleksi bernilai', 'Valuable collection'), description: t('Nilai koleksi ikan mencapai 10.000 koin.', 'Fish collection worth 10,000 coins.'),
    metric: 'collection_value', target: 10000, reward: { coins: 1500, xp: 600 }, requires: { level: 10 } }
];

export const CHALLENGE_BY_ID: Record<string, ChallengeDef> = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'ach_first_sale', name: t('Pedagang pemula', 'First sale'), description: t('Jual ikan pertama.', 'Sell your first fish.'), metric: 'fish_sold', target: 1, coins: 50 },
  { id: 'ach_feed100', name: t('Pemberi makan setia', 'Faithful feeder'), description: t('Beri makan 100 kali.', 'Feed 100 times.'), metric: 'feed_count', target: 100, coins: 300 },
  { id: 'ach_species10', name: t('Ensiklopedia ikan', 'Fish encyclopedia'), description: t('Pernah memiliki 10 spesies sekaligus.', 'Own 10 species at once.'), metric: 'species_owned', target: 10, coins: 800 },
  { id: 'ach_giant', name: t('Raksasa', 'Giant'), description: t('Besarkan ikan sampai 50 cm.', 'Grow a fish to 50 cm.'), metric: 'max_fish_size_cm', target: 50, coins: 600 },
  { id: 'ach_level10', name: t('Penghobi sejati', 'True hobbyist'), description: t('Capai level 10.', 'Reach level 10.'), metric: 'player_level', target: 10, coins: 500 }
];
