# Laporan Pengujian

Tanggal: 18 Desember 2026. Semua hasil di bawah dari menjalankan perintah sungguhan di lingkungan pengembangan.

| Uji | Perintah | Hasil |
|---|---|---|
| Cek tipe + build produksi | `npm run build` | lulus, tanpa error |
| Unit test aturan game | `npm test` | **17/17 lulus** |
| Database (PostgreSQL 16 lokal, 4 migrasi) | `npm run test:db` | **semua lulus** |
| Kesetaraan SQL vs TypeScript (12 jam simulasi) | bagian dari `test:db` | selisih maks 2,6e-13 (batas 1e-6) |
| Browser end-to-end (Chrome, WebGL SwiftShader), desktop 1280×800 + HP 390×844 | `npm run test:e2e` | **27/27 cek lulus**, tanpa error halaman |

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

## Yang dicek tes browser (`scripts/e2e.mjs`, Mode Lokal)

Masuk Mode Lokal (300 koin) → scene akuarium 3D tampil → beri makan (porsi 20→19) → bersihkan (tombol masuk cooldown) → pilih ikan, panel inspeksi muncul, reset kamera → scene kolam 3D tampil → beli Fantail ke akuarium (−50 koin) → spesies terkunci tidak punya tombol beli → tantangan "punya 3 ikan" bisa diklaim, koin bertambah, tidak bisa diklaim ulang → Koleksi/Inventaris/Profil/Pengaturan terbuka → muat ulang halaman, progres tetap → kualitas Rendah tetap merender. Dijalankan di ukuran desktop dan HP.

Screenshot ada di `docs/screenshots/`.

## Belum diuji (butuh akun pemilik)

- Login/daftar/reset kata sandi lewat Supabase sungguhan, dan cloud save lintas perangkat. Proyek Supabase belum dibuat dan host Supabase tidak bisa dijangkau dari lingkungan pengembangan. Logika server yang sama sudah diuji penuh di PostgreSQL lokal (tabel di atas), dan `SupabaseBackend` memanggil fungsi yang sama. Setelah proyek dibuat, ikuti bagian "Cek setelah deploy" di `DEPLOYMENT.md`.
- Performa di HP fisik (uji memakai renderer perangkat lunak). Preset kualitas dan penurunan DPR otomatis sudah disiapkan.
