# Dunia Ikan — Simulator Akuarium & Kolam 3D

Game web 3D untuk memelihara ikan hias dan ikan predator di akuarium dan kolam. Pemain membeli ikan, memberi pakan, menjaga kualitas air, memasang peralatan, menyelesaikan tantangan, dan memperbesar fasilitas. Bahasa default Indonesia (bisa diganti ke English di Pengaturan).

**Stack:** React 19 + TypeScript + Vite, Three.js lewat React Three Fiber + Drei, Zustand, Supabase (Auth + Postgres + RLS + fungsi server).

## Menjalankan di komputer

Butuh Node.js 22 (lihat `.nvmrc`).

```bash
npm install
cp .env.example .env.local     # isi URL & anon key Supabase (lihat docs/DEPLOYMENT.md)
npm run dev                    # buka http://localhost:5173
```

Tanpa Supabase pun game bisa dicoba lewat tombol **Main di Mode Lokal**. Mode Lokal menyimpan progres hanya di browser itu dan ditandai jelas "tidak di cloud". Untuk mematikannya di produksi, isi `VITE_ALLOW_LOCAL_MODE=false`.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | server pengembangan |
| `npm run build` | cek tipe + build produksi ke `dist/` |
| `npm test` | unit test aturan game (Vitest) |
| `npm run test:db` | jalankan semua migrasi di PostgreSQL lokal + tes gameplay/keamanan + tes kesetaraan SQL vs TypeScript |
| `npm run test:e2e` | uji browser (Chrome) di Mode Lokal, desktop + HP, dengan screenshot |
| `npm run gen:seed` | buat ulang `supabase/migrations/*_catalog.sql` dari katalog TypeScript |

## Dokumen

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — langkah Supabase + Cloudflare Pages
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — struktur kode, alur data, keamanan
- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — spesies, rumus, ekonomi, XP, tantangan
- [docs/TESTING.md](docs/TESTING.md) — laporan pengujian

## Struktur singkat

```
src/core/        aturan game murni (tipe, katalog, simulasi, aksi) — juga dipakai Mode Lokal & tes
src/backend/     SupabaseBackend (online) dan LocalBackend (Mode Lokal)
src/state/       store Zustand
src/render3d/    scene 3D: akuarium, kolam, model ikan prosedural, perilaku renang, kamera
src/ui/          layar: Beranda, Akuarium, Kolam, Koleksi, Toko, Tantangan, Inventaris, Profil, Pengaturan
src/audio/       suara sintesis Web Audio (tanpa file audio berlisensi)
supabase/        migrasi SQL (skema, katalog, logika game server, RLS) + tes
scripts/         generator seed, tes DB, tes paritas, tes e2e
```
