# Desain Game

## Inti permainan

Pemain mulai dengan 300 koin, satu **Akuarium Utama** (80 L, 1 Oranda, filter dasar + aerator kecil) dan satu **Kolam Utama** (1.200 L, 1 Koi Kohaku). Setiap ikan adalah individu dengan nama, ukuran, berat, umur, tahap tumbuh, warna, kelangkaan, nilai pasar, kesehatan, kebahagiaan, lapar, stres, energi, dan pertumbuhan.

Loop: beri makan → jaga air (bersihkan, ganti air, filter, aerator, suhu) → ikan tumbuh dan nilainya naik → jual atau koleksi → selesaikan tantangan → buka spesies dan perbesar fasilitas.

## Spesies (18)

| Nama | Jenis | Habitat | Kelangkaan | Harga | Ukuran maks (cm) | Suhu (°C) | Terbuka |
|---|---|---|---|---|---|---|---|
| Oranda | Hias | Akuarium | common | 60 | 20 | 18–28 | 1 |
| Ryukin | Hias | Akuarium | common | 70 | 18 | 18–28 | 1 |
| Fantail | Hias | Akuarium & kolam | common | 50 | 18 | 16–29 | 1 |
| Ranchu | Hias | Akuarium | uncommon | 160 | 16 | 18–27 | 3 |
| Telescope | Hias | Akuarium | uncommon | 140 | 17 | 18–27 | 4 + b_clean3 |
| Lionhead | Hias | Akuarium | rare | 320 | 16 | 18–27 | 7 |
| Koi | Hias | Kolam | common | 90 | 60 | 12–30 | 1 |
| Guppy | Hias | Akuarium | common | 25 | 5 | 22–30 | 2 |
| Cupang | Hias | Akuarium | uncommon | 80 | 7 | 24–30 | 3 |
| Manfish | Hias | Akuarium | uncommon | 120 | 15 | 24–30 | 5 + b_species3 |
| Discus | Hias | Akuarium | rare | 450 | 18 | 27–31 | 9 |
| Arwana Super Red | Hias | Akuarium | legendary | 2400 | 70 | 25–31 | 14 + a_rare3 |
| Oscar | Predator | Akuarium | uncommon | 200 | 35 | 23–30 | 5 + i_adult |
| Peacock Bass | Predator | Akuarium & kolam | rare | 380 | 55 | 24–31 | 8 |
| Gabus | Predator | Kolam | uncommon | 180 | 60 | 20–32 | 4 + b_feed5 |
| Piranha | Predator | Akuarium | rare | 300 | 30 | 24–30 | 10 + a_predator |
| Aligator Gar | Predator | Kolam | epic | 900 | 120 | 18–32 | 12 |
| Arwana Silver | Predator | Akuarium | rare | 600 | 90 | 24–30 | 11 |

Tahap tumbuh berdasarkan persentase ukuran maksimum: burayak < 15%, remaja < 40%, pra-dewasa < 75%, dewasa ≥ 75%.

**Kecocokan**: predator tidak menyerang semua ikan. Stres naik bila ada ikan yang bisa memangsanya (ukuran < `preyRatio × ukuran predator`), bila ikan agresif tinggal dengan ikan tenang, bila dua cupang (betta) bersama, atau ikan agresif bersama mas koki. Pemangsaan nyata hanya terjadi bila predator sangat lapar (≥ 85), ada mangsa yang cukup kecil, dengan peluang 8% per jam. Peringatan muncul di layar fasilitas.

## Simulasi per jam (dt ≤ 1 jam)

Air:
- Limbah naik dari ukuran ikan × faktor limbah spesies, dikurangi filter (efisiensi = daya filter / (2 × volume)) dan tanaman.
- Kebersihan turun 0,8/jam + porsi limbah, diperlambat filter.
- Suhu mendekati pemanas/pendingin bila ada, jika tidak suhu lingkungan (akuarium 25 °C; kolam 27 ± 3 °C mengikuti siang-malam WIB).
- Oksigen mendekati permukaan (akuarium 45, kolam 60) + aerator + dekorasi − konsumsi ikan − penalti suhu > 28 °C.
- Kualitas air mendekati 100 − limbah − ¼ kotoran − penalti oksigen rendah.

Ikan:
- Lapar naik sesuai metabolisme spesies dan suhu.
- Stres mendekati (ketidakcocokan lingkungan × 70) + (kecocokan teman × 40) + lapar berat.
- Kesehatan turun bila kualitas air < 35, oksigen < 30, lapar > 85, stres > 60, atau suhu jauh di luar rentang; jika tidak, pulih 1,5/jam. Sakit bila < 35. **Ikan tidak pernah mati karena ditinggal** (kesehatan minimum 5) supaya hukuman tidak berlebihan; obat menyembuhkan sakit.
- Pertumbuhan = laju spesies × nutrisi × kesehatan × kecocokan × ruang × (1 − ukuran/maks), ×1,6 saat efek pakan pertumbuhan.

## Pakan

| Pakan | Untuk | Efek |
|---|---|---|
| Pelet dasar | hias | nutrisi 25, limbah 3 |
| Pelet premium | hias | nutrisi 35, limbah 1,5, +bahagia |
| Pakan pertumbuhan | semua | boost tumbuh 6 jam |
| Pakan pencerah warna | hias | +skor warna (+nilai jual) |
| Udang beku | predator | nutrisi 40 |
| Cacing darah | semua | −stres, +bahagia |

Satu porsi memberi makan semua ikan yang sesuai di fasilitas. **Overfeeding**: pakan yang tidak termakan (ikan sudah kenyang) menambah limbah hingga +12 per porsi, diskalakan volume; pesan "Terlalu banyak pakan!" muncul.

## Perawatan

- **Bersihkan**: gratis, cooldown 1 jam, kebersihan +45, limbah −10.
- **Ganti air 10/25/50%**: biaya 0,02 koin/L, cooldown 1 jam; limbah turun sebanding, suhu bergeser ke air keran 25 °C (bisa menambah stres bila beda suhu besar).
- **Peralatan**: filter dasar/canggih/eksternal/premium (300–6.000 L/jam), aerator kecil/besar, pemanas 28 °C, pendingin 22 °C. Bisa dinyalakan/dimatikan, ditingkatkan sampai Lv 3 (+25% per level; biaya 50% harga × level), atau dilepas kembali ke inventaris. Slot dibatasi level fasilitas.

## Ekonomi

- Nilai pasar = harga × (0,4 + 1,2 × ukuran/maks) × (0,5 + 0,5 × kesehatan/100) × (1 + skor warna/200). Jual = 70% nilai pasar.
- Item yang bisa dijual kembali: 50% harga.
- Semua harga dibaca server dari tabel katalog.

## Fasilitas

| Level | Akuarium (L / ikan / biaya / level pemain) | Kolam (L / ikan / biaya / level pemain) |
|---|---|---|
| 1 | 80 / 4 / – / 1 | 1.200 / 4 / – / 1 |
| 2 | 160 / 6 / 400 / 3 | 2.500 / 6 / 700 / 4 |
| 3 | 300 / 9 / 1.100 / 6 | 5.000 / 9 / 1.800 / 7 |
| 4 | 520 / 12 / 2.600 / 10 | 9.000 / 12 / 4.000 / 11 |
| 5 | 900 / 16 / 5.500 / 14 | 15.000 / 16 / 8.000 / 15 |

### Tambah akuarium & kolam (v1.2)

Pemain bisa memiliki sampai **5 akuarium** dan **4 kolam**. Tombol "Tambah akuarium / Tambah kolam" ada di Beranda dan di samping nama fasilitas di layar akuarium/kolam (juga di Toko → Fasilitas).

| Ke- | Akuarium (koin / level pemain) | Kolam (koin / level pemain) |
|---|---|---|
| 2 | 600 / 3 | 1.500 / 5 |
| 3 | 1.500 / 6 | 4.000 / 9 |
| 4 | 3.500 / 10 | 8.000 / 13 |
| 5 | 7.000 / 14 | – |

**Ekspansi ke samping:** semua akuarium berdiri berjajar di satu ruangan (masing-masing di atas kabinetnya), dan semua kolam digali berjajar di satu taman. Di ujung barisan ada lahan kosong untuk tempat berikutnya: kabinet kosong dengan garis kaca putus-putus (akuarium) atau tanah berpatok dan bertali (kolam), dengan papan "Lahan akuarium/kolam baru" berisi tombol beli atau level yang dibutuhkan. Tetangga diberi label nama; label yang keluar layar menempel di tepi dengan panah, dan mengetuknya memindahkan kamera ke sana.

Fasilitas baru mulai di level 1, sudah berisi **filter dasar dengan spons + ring keramik**, tetapi airnya baru: bakteri baik belum tumbuh, jadi siklus nitrogen harus berjalan dulu (mulai dengan sedikit ikan, atau pakai bakteri botolan). Harga, level, dan batas jumlah diperiksa di server (`di_apply` di migrasi 0009).

## Level & XP

XP untuk level L = 60 × (L − 1)^1,6 (kumulatif). Batas XP harian per sumber (anti-farming): pakan 2 XP (maks 40/hari), bersihkan 8 (48), ganti air 5 (25), beli ikan 5 (50), jual ikan 5 (50), naik tahap 25 (400), rawat 3 (15). Upgrade fasilitas 50 XP. Hadiah tantangan tidak dibatasi.

## Tantangan (17)

| ID | Nama | Kategori | Syarat | Hadiah | Butuh |
|---|---|---|---|---|---|
| b_own3 | Teman pertama | beginner | fish_owned ≥ 3 | 60 koin, 30 XP | - |
| b_feed5 | Waktunya makan | beginner | feed_count ≥ 5 | 40 koin, 30 XP | - |
| b_clean3 | Si rajin bersih | beginner | clean_count ≥ 3 | 60 koin, 40 XP | - |
| b_clean90 | Air jernih | beginner | best_cleanliness ≥ 90 | 50 koin, 30 XP | - |
| b_grow1 | Tumbuh besar | beginner | max_growth_cm ≥ 1 | 80 koin, 50 XP | - |
| b_species3 | Koleksi kecil | beginner | species_owned ≥ 3 | 100 koin, 60 XP | {"level":2} |
| i_species5 | Kolektor | intermediate | species_owned ≥ 5 | 250 koin, 120 XP | {"challenge":"b_species3"} |
| i_aq_up | Akuarium lebih luas | intermediate | aquarium_level ≥ 2 | 150 koin, 100 XP | {"level":3} |
| i_pond_up | Kolam lebih luas | intermediate | pond_level ≥ 2 | 200 koin, 100 XP | {"level":4} |
| i_adult | Dewasa | intermediate | adult_count ≥ 1 | 300 koin, 150 XP | {"level":3} |
| i_rare | Ikan langka | intermediate | rare_owned ≥ 1 | 300 koin, 150 XP | {"level":6} |
| i_equip5 | Teknisi | intermediate | equipment_installed ≥ 5 | 150 koin, 80 XP | - |
| a_predator | Penjinak predator | advanced | predator_owned ≥ 2 | 500 koin, 250 XP | {"level":6} |
| a_rare3 | Kolektor langka | advanced | rare_species_owned ≥ 3 | 1000 koin, 400 XP | {"challenge":"i_rare"} |
| a_level15 | Ahli ikan | advanced | player_level ≥ 15 | 2000 koin, 0 XP | {"level":10} |
| a_maxed | Fasilitas maksimal | advanced | facilities_maxed ≥ 2 | 3000 koin, 800 XP | {"level":12} |
| a_value | Koleksi bernilai | advanced | collection_value ≥ 10000 | 1500 koin, 600 XP | {"level":10} |

Status: terkunci / aktif / selesai (bisa diklaim) / sudah diklaim (dengan waktu klaim). Klaim divalidasi server dan hanya bisa sekali. Ditambah 5 prestasi yang otomatis memberi koin.

## Kimia air & media filter (v1.1)

Setiap fasilitas punya **amonia, nitrit, nitrat (ppm), pH, dan dua koloni bakteri baik** (pengurai amonia dan pengurai nitrit). Semuanya terlihat di strip "Tes air" dan tab **Tes air**.

**Siklus nitrogen per jam:**
- Ikan menghasilkan amonia = Σ(ukuran × faktor limbah × 5) / volume; kotoran (limbah) menambah 0,0003 × limbah. Tanaman menyerap sedikit amonia dan nitrat.
- Bakteri A mengubah amonia → nitrit, bakteri N mengubah nitrit → nitrat (×1,35). Kecepatan = 0,5 × koloni / volume × faktor suhu × faktor oksigen.
- Koloni tumbuh logistik menuju **kapasitas biologis** (luas permukaan media + permukaan dasar: akuarium 10, kolam 80), hanya bila ada "makanan" (amonia/nitrit). Tanpa makanan koloni pelan-pelan menyusut. Filter yang dimatikan tidak dihitung, jadi bakterinya ikut mati perlahan.
- Fasilitas awal sudah matang (bakteri 80%). Fasilitas yang baru dibeli **belum matang**: amonia naik dulu, lalu nitrit, ±6–7 hari sampai stabil. Bantu dengan bakteri starter, zeolit, atau ganti air.
- Nitrifikasi menurunkan pH sedikit; pH ditarik pelan ke 7,4 (air keran). Karang menahan pH di ±8,0, gambut menurunkan ke ±6,5.
- Racun amonia naik dengan pH: efek = amonia × 10^(pH − 7,5).

**Efek ke ikan:** stres naik karena amonia, nitrit, nitrat > 40, dan pH di luar rentang spesies. Kesehatan turun bila amonia efektif > 0,5, nitrit > 1, nitrat > 100, atau pH meleset > 0,8. Setiap spesies punya rentang pH (mas koki 7,0–8,0, discus 5,5–7,0, dst.).

**Media filter** (slot: dasar 2, canggih 3, eksternal 4, premium 5; filter baru dijual tanpa media):

| Media | Jenis | Permukaan bakteri | Catatan |
|---|---|---|---|
| Spons filter | mekanik | 15 | menyaring kotoran, bisa dibilas |
| Kapas filter | mekanik halus | 2 | paling jernih, mampet 3× lebih cepat, harus diganti |
| Ring keramik | biologis | 40 | rumah utama bakteri, bisa dibilas |
| Bio-ball | biologis | 30 | lebih murah, cocok kolam |
| Karbon aktif | kimia | 5 | kualitas air +5, lumut lebih lambat, habis ±14 hari |
| Zeolit | kimia | 5 | menyerap amonia langsung sampai jenuh |
| Pecahan karang | buffer | 10 | pH ke ±8,0 |
| Gambut | asam | 5 | pH ke ±6,5, habis ±3 minggu |

- Media makin **mampet** seiring kotoran; aliran filter turun hingga 60% dan penyaringan melemah.
- **Bilas air akuarium**: kotoran hilang 85%, bakteri di media itu hilang 10%. **Bilas air keran**: bersih total, tapi 90% bakteri di media itu mati. Melepas media membuang bakterinya; media tahan lama kembali ke inventaris, media habis pakai dibuang.
- **Ganti air** memakai 1 dosis **penetral klorin** (default). Tanpa penetral, klorin membunuh hingga 30% bakteri (pada 50%) dan ikan stres.
- **Termostat** pemanas 20–32 °C (hanya memanaskan), pendingin 16–26 °C (hanya mendinginkan).
- **Lampu akuarium** 0–14 jam/hari: makin lama, lumut makin cepat. Kolam memakai cahaya matahari.

## Audio

Semua suara disintesis dengan Web Audio API (klik, pakan, gelembung, cipratan, beli, prestasi, ambience bawah air, musik pentatonik lembut). Tidak ada file audio berhak cipta.
