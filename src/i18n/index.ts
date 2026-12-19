import type { Lang, Text } from '../core/types';

// Indonesian is the default language. To add a language: add a column here and to Lang in core/types.ts.
const D = {
  app_sub: ['Simulator Akuarium & Kolam 3D', '3D Aquarium & Pond Life Simulator'],
  nav_home: ['Beranda', 'Home'], nav_aquarium: ['Akuarium', 'Aquarium'], nav_pond: ['Kolam', 'Pond'], nav_collection: ['Koleksi', 'Collection'],
  nav_shop: ['Toko', 'Shop'], nav_challenges: ['Tantangan', 'Challenges'], nav_inventory: ['Inventaris', 'Inventory'], nav_profile: ['Profil', 'Profile'], nav_settings: ['Pengaturan', 'Settings'],
  login: ['Masuk', 'Log in'], register: ['Daftar', 'Register'], logout: ['Keluar', 'Log out'], email: ['Email', 'Email'], password: ['Kata sandi', 'Password'],
  username: ['Nama pemain', 'Player name'], forgot: ['Lupa kata sandi?', 'Forgot password?'], send_reset: ['Kirim tautan reset', 'Send reset link'],
  reset_sent: ['Tautan reset sudah dikirim ke email kamu.', 'A reset link has been sent to your email.'],
  confirm_email: ['Cek email kamu untuk konfirmasi akun, lalu masuk.', 'Check your email to confirm the account, then log in.'],
  new_password: ['Kata sandi baru', 'New password'], save_password: ['Simpan kata sandi', 'Save password'],
  local_mode: ['Main di Mode Lokal', 'Play in Local Mode'],
  local_note: ['Mode Lokal menyimpan progres hanya di browser ini, tanpa akun dan tanpa cloud.', 'Local Mode saves progress only in this browser, with no account or cloud.'],
  online_missing: ['Server online belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY untuk login dan cloud save.', 'The online server is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable login and cloud save.'],
  status_saved: ['Tersimpan di cloud', 'Saved to cloud'], status_saving: ['Menyimpan…', 'Saving…'], status_offline: ['Offline, mencoba lagi…', 'Offline, retrying…'],
  status_error: ['Gagal sinkron', 'Sync failed'], status_local: ['Mode Lokal (tidak di cloud)', 'Local Mode (not cloud)'],
  level: ['Level', 'Level'], coins: ['Koin', 'Coins'], total_fish: ['Total ikan', 'Total fish'], daily: ['Aktivitas terbaru', 'Recent activity'],
  water_quality: ['Kualitas air', 'Water quality'], oxygen: ['Oksigen', 'Oxygen'], temperature: ['Suhu', 'Temperature'], cleanliness: ['Kebersihan', 'Cleanliness'], waste: ['Kotoran', 'Waste'],
  capacity: ['Kapasitas', 'Capacity'], volume: ['Volume', 'Volume'], feed: ['Beri makan', 'Feed'], clean: ['Bersihkan', 'Clean'], water_change: ['Ganti air', 'Water change'],
  upgrade: ['Perbesar', 'Upgrade'], equipment: ['Peralatan', 'Equipment'], decorations: ['Dekorasi', 'Decorations'], fish: ['Ikan', 'Fish'],
  health: ['Kesehatan', 'Health'], happiness: ['Kebahagiaan', 'Happiness'], hunger: ['Lapar', 'Hunger'], stress: ['Stres', 'Stress'], energy: ['Energi', 'Energy'],
  growth: ['Pertumbuhan', 'Growth'], size: ['Ukuran', 'Size'], weight: ['Berat', 'Weight'], age: ['Umur', 'Age'], days: ['hari', 'days'], stage: ['Tahap', 'Stage'],
  fry: ['Burayak', 'Fry'], juvenile: ['Remaja', 'Juvenile'], subadult: ['Pra-dewasa', 'Sub-adult'], adult: ['Dewasa', 'Adult'],
  ornamental: ['Ikan hias', 'Ornamental'], predator: ['Predator', 'Predator'], rarity: ['Kelangkaan', 'Rarity'],
  common: ['Biasa', 'Common'], uncommon: ['Tidak biasa', 'Uncommon'], rare: ['Langka', 'Rare'], epic: ['Epik', 'Epic'], legendary: ['Legendaris', 'Legendary'],
  market_value: ['Nilai pasar', 'Market value'], sell: ['Jual', 'Sell'], sell_for: ['Jual seharga', 'Sell for'], buy: ['Beli', 'Buy'], move: ['Pindahkan', 'Move'], rename: ['Ganti nama', 'Rename'], treat: ['Rawat', 'Treat'],
  sick: ['Sakit', 'Sick'], no_fish_here: ['Belum ada ikan di sini. Beli di Toko.', 'No fish here yet. Buy some in the Shop.'],
  select_food: ['Pilih pakan', 'Choose food'], no_food: ['Tidak punya pakan. Beli di Toko.', 'No food. Buy some in the Shop.'],
  install: ['Pasang', 'Install'], uninstall: ['Lepas', 'Remove'], on: ['Nyala', 'On'], off: ['Mati', 'Off'], place: ['Taruh', 'Place'],
  slots: ['slot', 'slots'], reset_camera: ['Reset kamera', 'Reset camera'], fullscreen: ['Layar penuh', 'Fullscreen'],
  shop_fish: ['Ikan', 'Fish'], shop_food: ['Pakan', 'Food'], shop_equipment: ['Peralatan', 'Equipment'], shop_decoration: ['Dekorasi', 'Decorations'], shop_treatment: ['Obat', 'Treatment'], shop_facility: ['Fasilitas', 'Facilities'],
  search: ['Cari…', 'Search…'], all: ['Semua', 'All'], locked: ['Terkunci', 'Locked'], need_level: ['Butuh level', 'Needs level'], need_challenge: ['Selesaikan tantangan', 'Complete challenge'],
  for_aquarium: ['Akuarium', 'Aquarium'], for_pond: ['Kolam', 'Pond'], for_both: ['Akuarium & kolam', 'Aquarium & pond'], choose_facility: ['Pilih tempat', 'Choose where'],
  active: ['Aktif', 'Active'], completed: ['Selesai, klaim!', 'Completed, claim!'], claimed: ['Sudah diklaim', 'Claimed'], claim: ['Klaim', 'Claim'], reward: ['Hadiah', 'Reward'],
  beginner: ['Pemula', 'Beginner'], intermediate: ['Menengah', 'Intermediate'], advanced: ['Lanjutan', 'Advanced'],
  achievements: ['Prestasi', 'Achievements'], collection_progress: ['Spesies dikoleksi', 'Species collected'], owned: ['Dimiliki', 'Owned'], not_owned: ['Belum dimiliki', 'Not owned'],
  graphics: ['Kualitas grafis', 'Graphics quality'], low: ['Rendah', 'Low'], medium: ['Sedang', 'Medium'], high: ['Tinggi', 'High'], ultra: ['Ultra', 'Ultra'],
  sound: ['Efek suara', 'Sound effects'], music: ['Musik', 'Music'], camera_speed: ['Kecepatan kamera', 'Camera speed'], invert_zoom: ['Balik arah zoom', 'Invert zoom'], language: ['Bahasa', 'Language'],
  save: ['Simpan', 'Save'], cancel: ['Batal', 'Cancel'], close: ['Tutup', 'Close'], account: ['Akun', 'Account'], change_password: ['Ganti kata sandi', 'Change password'],
  buy_facility: ['Beli fasilitas baru', 'Buy a new facility'], add_aquarium: ['Tambah akuarium', 'Add aquarium'], add_pond: ['Tambah kolam', 'Add pond'], expand_aquarium: ['Lahan akuarium baru', 'Space for a new aquarium'], expand_pond: ['Lahan kolam baru', 'Plot for a new pond'],
  new_tank_hint: ['Termasuk filter dasar. Bakteri baik perlu tumbuh dulu, jadi mulai dengan sedikit ikan.', 'Includes a basic filter. Good bacteria still need to grow, so start with a few fish.'], max: ['Maksimal', 'Max'], cost: ['Biaya', 'Cost'], qty: ['Jumlah', 'Qty'], use: ['Pakai', 'Use'],
  loading: ['Memuat dunia ikanmu…', 'Loading your fish world…'], retry: ['Coba lagi', 'Retry'], compat_warn: ['Ada ikan yang tidak cocok tinggal bersama', 'Some fish are not compatible together'],
  stats: ['Statistik', 'Statistics'], member_since: ['Bermain sejak', 'Playing since'], collection_value: ['Nilai koleksi', 'Collection value'],
  inspect: ['Lihat', 'Inspect'], hint_select: ['Ketuk ikan untuk melihat detailnya. Geser untuk memutar kamera, cubit atau scroll untuk zoom.', 'Tap a fish to inspect it. Drag to orbit, pinch or scroll to zoom.'],
  equip_upgrade: ['Tingkatkan', 'Upgrade'], percent: ['persen', 'percent'], empty_inventory: ['Inventaris kosong.', 'Inventory is empty.'],
  facility: ['Fasilitas', 'Facility'], next_level: ['Level berikutnya', 'Next level'], avatar: ['Avatar', 'Avatar'],
  predator_risk: ['Predator lapar bisa memangsa ikan kecil!', 'Hungry predators may eat small fish!'],
  water_test: ['Tes air', 'Water test'], ammonia: ['Amonia', 'Ammonia'], nitrite: ['Nitrit', 'Nitrite'], nitrate: ['Nitrat', 'Nitrate'], ph: ['pH', 'pH'],
  bacteria: ['Bakteri baik', 'Good bacteria'], cycle_new: ['Filter belum matang: amonia/nitrit bisa naik. Pakai bakteri starter, zeolit, atau ganti air rutin.', 'Filter not cycled yet: ammonia/nitrite may rise. Use bottled bacteria, zeolite, or regular water changes.'],
  warn_ammonia: ['Amonia beracun! Ganti air dan cek filter.', 'Toxic ammonia! Change water and check the filter.'],
  warn_nitrite: ['Nitrit tinggi! Ganti air, jangan bilas media dengan air keran.', 'High nitrite! Change water; do not rinse media in tap water.'],
  warn_nitrate: ['Nitrat menumpuk, saatnya ganti air.', 'Nitrate is building up; time for a water change.'],
  warn_ph: ['pH tidak cocok untuk sebagian ikan di sini.', 'pH does not suit some fish here.'],
  warn_clog: ['Media filter mampet, aliran melemah. Bilas medianya.', 'Filter media is clogged and flow is weak. Rinse it.'],
  tab_filter: ['Filter', 'Filter'], flow: ['Aliran', 'Flow'], media: ['Media filter', 'Filter media'], clog: ['Kotor', 'Clogged'], life: ['Sisa', 'Left'],
  rinse_tank: ['Bilas air akuarium', 'Rinse in tank water'], rinse_tap: ['Bilas air keran', 'Rinse in tap water'], remove: ['Lepas', 'Remove'],
  rinse_tap_warn: ['Air keran membunuh bakteri di media ini. Yakin?', 'Tap water kills the bacteria on this media. Sure?'],
  add_media: ['Tambah media', 'Add media'], empty_slot: ['Slot kosong', 'Empty slot'], no_filter: ['Belum ada filter. Pasang filter di tab Peralatan.', 'No filter yet. Install one in the Equipment tab.'],
  media_hint: ['Urutan ideal: mekanik (spons/kapas) → biologis (keramik/bio-ball) → kimia (karbon, zeolit, karang, gambut).', 'Ideal order: mechanical (sponge/wool) → biological (ceramic/bio-balls) → chemical (carbon, zeolite, coral, peat).'],
  thermostat: ['Termostat', 'Thermostat'], light: ['Lampu', 'Light'], hours_day: ['jam/hari', 'h/day'],
  light_hint: ['Lampu lebih lama = tanaman senang tapi lumut cepat tumbuh.', 'Longer light = happy plants but faster algae.'],
  conditioner: ['Pakai penetral klorin', 'Use water conditioner'], use_bacteria: ['Tuang bakteri starter', 'Add bottled bacteria'],
  shop_media: ['Media filter', 'Filter media'], shop_water: ['Perawatan air', 'Water care'], dose: ['dosis', 'doses']
} as const satisfies Record<string, readonly [string, string]>;

export type Key = keyof typeof D;
export const tr = (lang: Lang, k: Key) => D[k][lang === 'en' ? 1 : 0];
export const tx = (lang: Lang, t: Text | undefined) => (t ? t[lang] ?? t.id : '');

const ERR: Record<string, [string, string]> = {
  not_enough_coins: ['Koin tidak cukup', 'Not enough coins'], species_locked: ['Spesies ini masih terkunci', 'This species is still locked'],
  wrong_habitat: ['Tidak cocok untuk tempat ini', 'Not suitable for this place'], facility_full: ['Tempat ini sudah penuh. Perbesar dulu.', 'This place is full. Upgrade it first.'],
  item_missing: ['Barang tidak ada di inventaris', 'Item not in inventory'], no_eaters: ['Tidak ada ikan yang memakan pakan ini di sini', 'No fish here eat this food'],
  cooldown: ['Tunggu {minutes} menit lagi', 'Wait {minutes} more minutes'], no_slot: ['Slot penuh. Perbesar fasilitas untuk slot tambahan.', 'No free slot. Upgrade the facility for more.'],
  one_heater: ['Hanya boleh satu pemanas/pendingin', 'Only one heater/chiller allowed'], max_level: ['Sudah level maksimal', 'Already max level'],
  level_required: ['Butuh level pemain {level}', 'Requires player level {level}'], item_locked: ['Butuh level pemain {level}', 'Requires player level {level}'],
  max_facilities: ['Jumlah fasilitas sudah maksimal', 'Facility limit reached'], already_claimed: ['Hadiah sudah diklaim', 'Reward already claimed'],
  not_completed: ['Tantangan belum selesai', 'Challenge not completed'], rate_limited: ['Terlalu cepat, tunggu sebentar', 'Too fast, wait a moment'],
  network: ['Koneksi terputus. Mencoba lagi…', 'Connection lost. Retrying…'], not_authenticated: ['Sesi berakhir, silakan masuk lagi', 'Session ended, please log in again'],
  invalid: ['Permintaan tidak valid', 'Invalid request'], fish_not_found: ['Ikan tidak ditemukan', 'Fish not found'], facility_not_found: ['Fasilitas tidak ditemukan', 'Facility not found'],
  local_no_account: ['Mode Lokal tidak memakai akun', 'Local Mode has no account'], auth: ['{detail}', '{detail}'], server: ['Kesalahan server: {detail}', 'Server error: {detail}'],
  no_save: ['Data belum ada', 'No save found'], not_rinsable: ['Media ini tidak bisa dibilas, ganti yang baru', 'This media cannot be rinsed; replace it']
};
export function errText(lang: Lang, code: string, params: Record<string, string | number> = {}) {
  const e = ERR[code] ?? [code, code];
  return e[lang === 'en' ? 1 : 0].replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
}
