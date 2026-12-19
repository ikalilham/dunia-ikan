# Laporan Pengujian

Tanggal: 19 Desember 2026. Semua hasil di bawah dari menjalankan perintah sungguhan di lingkungan pengembangan.

| Uji | Perintah | Hasil |
|---|---|---|
| Cek tipe + build produksi | `npm run build` | lulus, tanpa error |
| Unit test aturan game | `npm test` | **26/26 lulus** |
| Database (PostgreSQL 16 lokal, 9 migrasi) | `npm run test:db` | **semua lulus** (gameplay + kimia air + tambah fasilitas) |
| Kesetaraan SQL vs TypeScript (12 jam simulasi) | bagian dari `test:db` | selisih maks ~2e-13 (batas 1e-6), termasuk amonia, nitrit, nitrat, pH, bakteri, dan kondisi media filter |
| Browser end-to-end (Chrome, WebGL SwiftShader), desktop 1280×800 + HP 390×844 | `npm run test:e2e` | **49/49 cek lulus**, tanpa error halaman |

## Yang dicek tes tambah fasilitas (`supabase/tests/test_facilities.sql`)

- Level kurang, koin kurang, jenis tidak valid → ditolak.
- Akuarium ke-2 tepat 600 koin, bernama "Akuarium 2", berisi filter dasar (2 media), bakteri belum tumbuh.
- Mengirim ulang aksi dengan ID sama tidak menagih dua kali.
- Batas 5 akuarium dan 4 kolam (`max_facilities`).
- Klien tidak bisa membuat fasilitas langsung lewat tabel atau fungsi internal.
- Uji upgrade: database dengan migrasi 0001–0007 dan pemain lama, lalu 0008–0009, lalu beli akuarium ke-2 → berhasil.

## Yang dicek tes database (`supabase/tests/test_gameplay.sql`)

- Pengguna anonim tidak bisa memanggil fungsi game.
- Dunia awal dibuat otomatis (300 koin, 2 fasilitas, 2 ikan).
- Beri makan mengurangi pakan; **mengirim ulang aksi dengan ID sama tidak menggandakan efek** (idempoten).
- Pakan yang tidak cocok / tidak punya ditolak.
- Harga diambil dari server (harga palsu dari klien diabaikan).
- Spesies terkunci, jumlah tidak valid, level kurang, koin kurang → ditolak dengan kode error.
- Harga jual = 70% nilai pasar; prestasi jual pertama memberi koin.
- Cooldown bersih-bersih berlaku.
- Klaim tantangan hanya sekali.
- Batas XP harian (pakan maks 40) berlaku.
- **Tulis langsung ke tabel dari browser ditolak**; fungsi internal `di_*` ditolak.
- **Pemain A tidak bisa membaca data pemain B** (RLS).
- Progres offline dibatasi 24 jam dan ikan tidak mati.

## Yang dicek tes kimia air (`supabase/tests/test_water.sql`)

- Dunia awal: filter berisi 2 media, bakteri matang, kimia air ada di state, hadiah penetral klorin.
- Slot media penuh ditolak; bilas air akuarium menjaga bakteri, bilas air keran membunuhnya; media tahan lama kembali saat dilepas; kapas tidak bisa dibilas; slot/nilai tidak valid ditolak.
- Lampu dibatasi 0–14 jam, kolam tidak bisa diatur; termostat dibatasi rentang alat.
- Ganti air tanpa penetral membunuh bakteri; dengan penetral memakai 1 dosis.
- Bakteri starter menambah koloni; item lain ditolak.
- Klien tetap tidak bisa menulis kimia air langsung atau memanggil fungsi internal.
- Uji upgrade: database lama (migrasi 1–4) dengan pemain yang sudah ada, lalu migrasi 5–7 → filter lama otomatis diberi spons + keramik, bakteri matang, penetral klorin diberikan.

## Yang dicek tes browser (`scripts/e2e.mjs`, Mode Lokal)

Masuk Mode Lokal (300 koin) → scene akuarium 3D tampil → beri makan (porsi 20→19) → bersihkan (tombol masuk cooldown) → ganti air 10% memakai 1 penetral klorin → strip tes air tampil → tab Filter menampilkan 2 media dan bilas berhasil → pilih ikan, panel inspeksi muncul, reset kamera → scene kolam 3D tampil → beli Fantail ke akuarium (−50 koin) → spesies terkunci tidak punya tombol beli → tantangan "punya 3 ikan" bisa diklaim, koin bertambah, tidak bisa diklaim ulang → Koleksi/Inventaris/Profil/Pengaturan terbuka → muat ulang halaman, progres tetap → kartu "Tambah akuarium" terkunci di level 1, lalu setelah naik level dan punya koin, beli akuarium ke-2 (600 koin) dan langsung terbuka → akuarium lama berlabel di sebelahnya, lahan akuarium berikutnya tampil, mengetuk label tetangga memindahkan ke sana → gali kolam ke-2 dari lahan berpatok di taman, kolam lama tampil di sebelahnya → kualitas Rendah tetap merender. Dijalankan di ukuran desktop dan HP.

Screenshot ada di `docs/screenshots/`.

## Belum diuji (butuh akun pemilik)

- Login/daftar/reset kata sandi lewat Supabase sungguhan, dan cloud save lintas perangkat. Proyek Supabase belum dibuat dan host Supabase tidak bisa dijangkau dari lingkungan pengembangan. Logika server yang sama sudah diuji penuh di PostgreSQL lokal (tabel di atas), dan `SupabaseBackend` memanggil fungsi yang sama. Setelah proyek dibuat, ikuti bagian "Cek setelah deploy" di `DEPLOYMENT.md`.
- Performa di HP fisik (uji memakai renderer perangkat lunak). Preset kualitas dan penurunan DPR otomatis sudah disiapkan.
