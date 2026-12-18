# Arsitektur

## Alur data

```
UI (React) ──act(action)──▶ GameBackend ──▶ SupabaseBackend ──rpc game_act──▶ PostgreSQL (aturan resmi)
     ▲                         │                                              │
     └──── WorldState ◀────────┴──────────────── state terbaru ◀──────────────┘
```

- **Server berwenang penuh.** `game_act(action, client_action_id)` mengunci baris pemain, menjalankan simulasi sampai `now()`, memvalidasi aksi, mencatat transaksi, lalu mengembalikan state lengkap. Klien tidak pernah mengirim harga, saldo, atau hadiah.
- **Idempoten.** Setiap aksi punya UUID; unique key `(user_id, client_action_id)` membuat pengiriman ulang mengembalikan hasil yang sama.
- **Sinkron berkala.** Klien memanggil `game_sync()` tiap 60 detik dan saat tab kembali aktif. Status simpan terlihat di kanan atas (Tersimpan / Menyimpan / Offline / Gagal / Mode Lokal).
- **Prediksi tampilan.** Di antara sinkron, `tickPrediction()` menjalankan salinan simulasi TypeScript agar bar status bergerak halus. Hasil prediksi tidak pernah dikirim ke server.
- **Progres offline.** Dihitung server dari `last_sim_at` ke `now()`, maksimal 24 jam, langkah per jam. Jam perangkat tidak dipakai.

## Aturan kembar SQL dan TypeScript

`src/core` berisi aturan yang sama dengan `supabase/migrations/*_game_logic.sql`. TypeScript dipakai untuk Mode Lokal, prediksi tampilan, dan unit test. `scripts/parity.ts` menjalankan kedua implementasi dengan input yang sama dan gagal bila selisihnya lebih dari 1e-6. Katalog (spesies, item, tantangan, level fasilitas) ditulis sekali di TypeScript dan di-generate ke SQL oleh `npm run gen:seed`.

## Keamanan

- RLS menyala di semua tabel. Pemain hanya bisa `select` data miliknya; tidak ada grant `insert/update/delete` untuk `anon`/`authenticated`.
- Fungsi internal `di_*` dicabut dari `public`, `anon`, `authenticated`. Hanya `game_load/game_sync/game_act` yang diberikan ke `authenticated`.
- Frontend hanya memakai anon key. Tidak ada service-role key di mana pun.
- Batas 120 aksi/menit, panjang nama dibatasi, jumlah beli dibatasi 1–20, XP harian per sumber dibatasi (anti-farming).

## 3D

- `render3d/World3D.tsx`: Canvas, preset kualitas (Rendah/Sedang/Tinggi/Ultra: DPR, bayangan, jumlah gelembung/batu/tanaman, detail ikan), `PerformanceMonitor` menurunkan DPR otomatis bila FPS turun, kamera orbit dengan batas, reset halus, dan mode inspeksi (kamera mengikuti ikan terpilih).
- `render3d/fish/fishModel.ts`: model ikan prosedural per bentuk tubuh/ekor dengan warna per individu; badan melentur lewat shader. Spesies bisa diberi `model.glb` nanti untuk memakai model Blender.
- `render3d/fish/agent.ts`: perilaku renang per spesies (kecepatan, kedalaman favorit, istirahat, bergerombol), mengejar pakan, kabur dari predator lapar, predator mengintai. Hanya visual; tidak mengubah data.
- Air memakai warna/keruh sesuai kualitas air & kebersihan; kaca berlumut saat kotor; partikel kotoran sesuai limbah; caustic di dasar.

## Persiapan breeding

Tabel `breeding_records` dan kolom `sex`, `genes`, `parent_a`, `parent_b` sudah ada. Belum ada gameplay breeding.

## Menambah bahasa

Tambah kolom di `src/i18n/index.ts` dan nilai di tipe `Lang`. Nama spesies/item/tantangan berbentuk `{ id, en }`.
