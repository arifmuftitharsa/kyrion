# Kriptografi Kyrion

Kriptografi di Kyrion menjawab dua pertanyaan: apakah berkas regulasi masih sama dengan yang disahkan, dan apakah catatan pengesahannya asli. Isi dokumen tidak dienkripsi di aplikasi karena umum bagi sivitas; yang terenkripsi adalah salinannya di cadangan.

## Menjalankan uji

Dari klon bersih, tanpa basis data, kunci, atau `.env`:

```bash
cd apps/web
npm ci
npm run uji:kripto
```

Yang diharapkan: semua berkas uji lulus. Di Windows, tiga uji izin berkas dilewati karena mode berkas POSIX tidak berlaku di sana. Hasil pada v1.0 ada di [EVALUASI.md](../../EVALUASI.md).

## Menyiapkan kunci

Semua berkas kunci harus berada di luar repository. Lokasinya diisi di `apps/web/.env.local`; peran tiap kunci ada di [peran-kunci.md](peran-kunci.md).

| Variabel | Isi | Dipakai saat |
|---|---|---|
| `KYRION_MASTER_KEY_FILE` | Kunci induk HMAC | PDF diunggah dan diunduh |
| `KYRION_SIGNING_KEY_FILE` | Kunci privat Ed25519 | Versi disahkan |
| `KYRION_KEYRING_FILE` | Daftar kunci publik dan statusnya | Versi disahkan dan berkas diperiksa |

### Menyiapkan kunci induk

1. Isi `KYRION_MASTER_KEY_FILE` di `apps/web/.env.local` dengan lokasi berkas kunci di luar repository (contoh variabel ada di `apps/web/.env.example`).
2. Buat berkas kunci, dari `apps/web`:

   ```bash
   npx tsx prisma/buat-kunci.ts
   ```

3. Tandatangani versi berberkas yang sudah ada, dari `apps/web`:

   ```bash
   npx tsx --conditions=react-server prisma/backfill-integritas.ts
   ```

Skrip pembuat kunci tidak pernah mencetak isi kunci dan menolak menimpa berkas yang sudah ada. Buat cadangan berkas kunci di tempat aman: tanpa kunci itu, semua unduhan versi berberkas ditolak.

### Menyiapkan kunci penandatangan

0. Pastikan database dev berjalan dan sudah dimigrasi, seperti di setup umum: `docker compose up -d db` (dari root repository), lalu `npx prisma migrate dev` (dari `apps/web`). Perintah `buat` menulis baris ke tabel `signing_keys` lewat Prisma dan membaca `DATABASE_URL` dari `.env.local`.
1. Pengesahan versi memerlukan kunci penandatangan dan gagal tertutup tanpanya: UI menampilkan pesan kunci belum siap, API menjawab 503.
2. Urutan (folder `apps/web`):
   1. Isi `KYRION_KEYRING_FILE` di `.env.local` dengan jalur berkas keyring di luar repository. Skrip menolak jalan bila variabel ini kosong.
   2. Buat kunci, dengan `--out` ke berkas di luar repository:
      `npx tsx prisma/kelola-kunci.ts buat --out <berkas>`
   3. Isi `KYRION_SIGNING_KEY_FILE` di `.env.local` dengan berkas dari `--out`.
   4. Mulai ulang server dev.
3. Berkas kunci privat dan keyring harus di luar repository: kode menolak jalur di dalam repository. Berkas kunci privat yang sudah ada tidak ditimpa. Contoh pola jalur ada di komentar `prisma/kelola-kunci.ts`. Jangan di-commit.
4. Perintah `buat` menulis berkas keyring dan baris `signing_keys` di basis data sekaligus.

### Memutar dan mencabut kunci

```bash
npx tsx prisma/kelola-kunci.ts putar --out <berkas>
```

```bash
npx tsx prisma/kelola-kunci.ts cabut --id <id>
```

Perintahnya dijalankan dari `apps/web`. Kunci yang diputar tetap dipakai memeriksa tanda tangan lama; kunci yang dicabut menolak semuanya. Penandatanganan ulang belum ada.

## Mencoba pengesahan dan Verify file

1. Jalankan aplikasi dengan langkah di [pengembangan.md](../pengembangan.md).
2. Siapkan kunci induk dan kunci penandatangan seperti di atas, lalu mulai ulang `npm run dev`.
3. Masuk sebagai Admin. Unggah PDF sebagai versi baru, sahkan, unduh, lalu periksa di `/admin/verifikasi`.
4. PDF hasil unduhan dinyatakan asli dan sah bila tanggal berlakunya sudah tiba dan belum ada versi yang lebih baru. PDF yang diubah dinyatakan tidak cocok.

## Dokumen

| Isi | Lokasi |
|---|---|
| Skenario, uji kritis, hasil, temuan, titik lemah integrasi, dan keterbatasan | [EVALUASI.md](../../EVALUASI.md) |
| Semua mekanisme, parameter, dan standarnya | [KEPUTUSAN.md](../../KEPUTUSAN.md) bagian 12.1 |
| Tujuan, tempat simpan, dan siklus hidup kunci | [peran-kunci.md](peran-kunci.md) |
| Alur pengesahan dan verifikasi | [alur-tanda-tangan.md](alur-tanda-tangan.md) |
| Integritas catatan versi (F-31) | [integritas-versi.md](integritas-versi.md) |
| Rancangan halaman Verify file (F-33) | [rancangan-fitur-f33.md](rancangan-fitur-f33.md) |
| Skenario uji per tag | [krip-0.2](tabel-skenario.md), [krip-0.3](tabel-skenario-krip-0.3.md) |
| Rancangan dan hasil uji per tag | [riwayat.md](riwayat.md) |
| Kebutuhan sampai hasil uji | [docs/keterlacakan.md](../keterlacakan.md) |
| Keluaran perintah dan tangkapan layar | [bukti/](bukti/) |
