# Deploy: Supabase + Cloudflare Pages

Ada dua bagian: **Supabase** (akun, database, logika game di server) dan **Cloudflare Pages** (file web statis). Langkah yang butuh akun pemilik ditandai **[Pemilik]**. Tidak ada kredensial yang disimpan di repo.

## 1. Supabase [Pemilik]

1. Buat proyek di https://supabase.com (paket gratis cukup untuk mulai). Pilih region terdekat, mis. Singapore.
2. Terapkan migrasi database. Pilih salah satu:
   - **Supabase CLI** (disarankan):
     ```bash
     npx supabase login
     npx supabase link --project-ref <PROJECT-REF>
     npx supabase db push          # menjalankan supabase/migrations/*.sql berurutan
     ```
   - **Manual:** buka *SQL Editor* di dashboard, lalu jalankan isi file di `supabase/migrations/` satu per satu sesuai urutan nama file (0001 → 0009). Kalau sebagian sudah pernah dijalankan, cukup jalankan file sesudahnya (misalnya 0005–0009, atau 0008–0009); data pemain lama otomatis disesuaikan.
3. *Authentication → Providers → Email*: aktifkan. Biarkan "Confirm email" menyala untuk produksi.
4. *Authentication → URL Configuration*:
   - **Site URL**: alamat Cloudflare Pages kamu, mis. `https://dunia-ikan.pages.dev`
   - **Redirect URLs**: tambahkan alamat yang sama (dan `http://localhost:5173` untuk pengembangan). Tautan reset kata sandi kembali ke alamat ini dengan `#reset`.
5. *Project Settings → API*: salin **Project URL** dan **anon public key**. Jangan pernah memakai `service_role` key di frontend; game ini tidak membutuhkannya.

Catatan keamanan: klien hanya bisa memanggil `game_load`, `game_sync`, dan `game_act`. Semua harga, koin, hadiah, cooldown, dan waktu offline dihitung di dalam fungsi SQL tersebut memakai jam server. Tabel pemain hanya bisa dibaca pemiliknya (RLS) dan tidak bisa ditulis langsung dari browser.

## 2. Cloudflare Pages [Pemilik]

1. Dashboard Cloudflare → *Workers & Pages* → *Create* → *Pages* → *Connect to Git* → pilih repo `dunia-ikan`.
2. Pengaturan build:
   - Framework preset: **Vite** (atau None)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Environment variable `NODE_VERSION` = `22` (atau biarkan `.nvmrc` yang menentukan)
3. *Environment variables* (Production dan Preview):
   - `VITE_SUPABASE_URL` = Project URL dari langkah 1.5
   - `VITE_SUPABASE_ANON_KEY` = anon public key dari langkah 1.5
   - `VITE_ALLOW_LOCAL_MODE` = `false` jika tidak ingin ada Mode Lokal di produksi (default `true`)
4. *Save and Deploy*. Setiap push ke branch utama akan otomatis dibangun ulang; branch lain jadi preview.
5. Kembali ke Supabase langkah 1.4 dan pastikan alamat `*.pages.dev` (atau domain sendiri) sudah ada di Site URL / Redirect URLs.

Variabel `VITE_*` ditanam ke JavaScript saat build, jadi setelah mengubahnya jalankan *Retry deployment*.

## 3. Cek setelah deploy

- Buka situs → Daftar → konfirmasi email → Masuk. Badge kanan atas harus "Tersimpan di cloud".
- Beri makan ikan, muat ulang halaman: jumlah pakan dan koin harus sama (data dari server).
- Coba dari browser lain dengan akun yang sama: progres ikut.

## Batas layanan gratis (perkiraan, cek halaman harga resmi)

- Supabase Free: database 500 MB, proyek di-pause setelah 7 hari tanpa aktivitas, kuota email auth terbatas per jam (untuk produksi pasang SMTP sendiri di *Auth → SMTP*).
- Cloudflare Pages Free: 500 build per bulan, bandwidth situs statis tidak dibatasi.

## Fungsi server

Logika game berjalan sebagai fungsi PostgreSQL `SECURITY DEFINER` (bukan Edge Functions), sehingga tidak perlu deploy terpisah: `db push` sudah cukup. Batas laju: 120 aksi per menit per pemain. Aksi bersifat idempoten lewat `client_action_id`, jadi pengiriman ulang saat koneksi putus tidak menggandakan pembelian.
