# Dokumen Teknis Modul 14 — Pengukuran dan Optimasi Performa

Nama/NIM : Arif Mufti Tharsa / 105224041
Repositori : github.com/arifmuftitharsa/kyrion
URL produksi (HTTPS) : https://kyrion.app
Pull request : #78 (merge commit `f060e81`)

Halaman yang diukur adalah `/` (daftar regulasi), padanan "katalog" di modul.

## 1. Kondisi Uji

Lighthouse 13.9.1 (kategori performa), Chrome 159, mode mobile dengan throttling simulate, 5 kali per kondisi dan diambil median. Lokal memakai `npm run build` lalu `npm run start`. Rincian dan penyesuaian dari modul ada di [kondisi-uji.md](perf/kondisi-uji.md).

## 2. Pengukuran Awal

| Metrik (median) | Lokal (`6aca19a`) | Produksi (`010d37e`) |
|---|---|---|
| Skor performa | 100 | 100 |
| LCP | 644 ms | 878 ms |
| TBT | 48 ms | 28 ms |
| CLS | 0 | 0 |

- Elemen LCP: paragraf subjudul halaman (`div ... text-ink-2`), sama sebelum dan sesudah.
- INP terburuk dari trace DevTools (CPU 4x): 37 ms saat mengetik di kotak cari. Tangkapan layar: [inp-sebelum.png](perf/inp-sebelum.png).
- Tidak ada metrik yang berada di luar kategori baik, jadi ruang perbaikannya kecil.

## 3. Optimasi

| Temuan | Metrik sasaran | Perubahan | Berkas | Commit |
|---|---|---|---|---|
| Dialog konfirmasi hapus percakapan ikut dimuat walau jarang dibuka | JS awal | `next/dynamic` | `components/MenuPercakapan.tsx` | `bfc3748` |
| Audit log diurutkan menurut waktu tanpa indeks yang sesuai | Waktu query | Indeks `(created_at, id)` | `prisma/schema.prisma` dan migrasi `20261225070000_indeks_audit_waktu` | `bfc3748` |
| Judul halaman audit menunggu sampai 200 entri selesai dibaca | Waktu sampai kerangka tampil | `<Suspense>` di halaman audit | `app/admin/audit/page.tsx` | `597da25` |

Gambar tidak dioptimasi dengan `next/image` karena halaman tidak punya gambar. Font sudah memakai `next/font` (Geist) sejak sebelumnya.

Streaming semula dipasang di halaman daftar regulasi. Uji Playwright di CI menunjukkan pencarian tanpa JavaScript (F-01) rusak, karena isi yang di-streaming baru dipasang oleh JavaScript. Halaman daftar dikembalikan, dan streaming dipindah ke halaman audit. Di halaman audit, tanpa JavaScript yang tampil hanya teks "Memuat entri audit…".

### JavaScript sebelum dan sesudah

| Ukuran (median 5 kali) | Sebelum | Sesudah |
|---|---|---|
| Lokal, JS terkirim | 155.212 B | 159.399 B |
| Produksi, JS terkirim | 153.060 B | 157.254 B |

Tiga modul klien terbesar di rute `/` (mentah / terkompresi), sama sebelum dan sesudah:

| Modul | Ukuran |
|---|---|
| `react-dom-client` | 203.369 / 63.936 B |
| `polyfill-nomodule` (tidak dimuat peramban modern) | 112.594 / 39.434 B |
| `react-server-dom-turbopack-client` | 24.065 / 7.790 B |

JavaScript naik sekitar 4,2 kB. Pustaka Web Vitals yang baru ditambahkan berukuran 3.447 B terkompresi. Manfaat `next/dynamic` pada dialog tidak terlihat di angka ini.

## 4. Basis Data

**Jumlah query.** Dengan `PRISMA_LOG=query`, satu muat halaman `/` menjalankan 8 query: `sessions`, `users`, `users` (pengguna aktif), `conversations`, `categories`, `regulations`, `categories` (`IN`), dan `versions`. Muat pertama sesudah server menyala 9 query, karena ada satu `UPDATE` sesi.

Jumlah itu tetap dengan 34 regulasi, jadi **tidak ditemukan N+1**: relasi sudah diambil dengan `IN`. Kode query halaman ini tidak diubah, sehingga sesudahnya juga 8. N+1 tidak dibuat-buat hanya untuk diperbaiki.

**Indeks.** `EXPLAIN ANALYZE` untuk query audit (24 baris di basis data lokal):

| | Rencana | Execution time |
|---|---|---|
| Sebelum | Sort + Seq Scan | 0,067 ms |
| Sesudah | Sort + Seq Scan | 0,103 ms |

PostgreSQL tetap memilih Seq Scan karena tabelnya kecil. Selisih waktunya gangguan pengukuran. Indeks ini baru berguna saat log audit membesar, dan manfaatnya belum terukur.

**Cache Components: tidak dipakai.** `cacheComponents: true` dicoba, dan build gagal dua kali: `dynamic` di `/api/health` tidak kompatibel, lalu `/_not-found` mengakses data saat prerender karena root layout membaca sesi. Konfigurasi dikembalikan dan hanya streaming yang dikerjakan.

## 5. Perbandingan

| Metrik (median) | Lokal sebelum | Lokal sesudah | Produksi sebelum | Produksi sesudah |
|---|---|---|---|---|
| Skor performa | 100 | 100 | 100 | 100 |
| LCP | 644 ms | 639 ms | 878 ms | 856 ms |
| TBT | 48 ms | 20 ms | 28 ms | 14 ms |
| CLS | 0 | 0 | 0 | 0 |
| INP (trace, lokal) | 37 ms | 45 ms | - | - |

Lokal sesudah dan produksi sesudah diukur pada `f060e81`.

| Core Web Vital | Ambang baik | Hasil terburuk | Status |
|---|---|---|---|
| LCP | 2,5 detik | 856 ms | Baik |
| INP | 200 ms | 45 ms | Baik |
| CLS | 0,1 | 0 | Baik |

**Yang bisa disimpulkan.** LCP praktis tidak berubah. TBT turun, tetapi angkanya kecil dan penyebabnya tidak dibuktikan. INP naik 8 ms, dari satu rekaman per kondisi. Tiga optimasi di atas tidak menghasilkan percepatan yang bisa dibuktikan pada data sekecil ini.

Keterbatasan:

- Data lab dari satu laptop dan satu jaringan.
- Satu pengukuran lokal sesudah pada `bfc3748` memberi LCP 774 ms, jadi variasi antarjalan sekitar 130 ms lebih besar daripada selisih sebelum dan sesudah.
- Streaming di halaman audit tidak diukur: halaman itu tidak termasuk pengukuran Lighthouse dan datanya hanya puluhan baris.
- INP diukur dari satu rekaman per kondisi.

## 6. Pemantauan dan Rollback

`app/_components/web-vitals.tsx` mengirim TTFB, FCP, LCP, CLS, dan INP ke `POST /api/v1/vitals`, yang memvalidasinya dan menulis satu baris ke log. Contoh dari log produksi, 25 Desember 2026:

```json
{"jenis":"web-vital","waktu":"2026-12-25T07:47:20.839Z","name":"INP","value":8,"rating":"good","id":"v6-1798184840145-6970087964798","halaman":"/"}
{"jenis":"web-vital","waktu":"2026-12-25T07:47:20.985Z","name":"LCP","value":341.90000000596046,"rating":"good","id":"v6-1798184841668-4593854146293","halaman":"/"}
{"jenis":"web-vital","waktu":"2026-12-25T07:47:21.464Z","name":"FCP","value":13.700000017881393,"rating":"good","id":"v6-1798184842292-5073365521364","halaman":"/"}
{"jenis":"web-vital","waktu":"2026-12-25T07:47:21.467Z","name":"CLS","value":0,"rating":"good","id":"v6-1798184841668-2391940653517","halaman":"/"}
```

Baris ini berasal dari penjelajahan penulis sendiri. Nilai FCP dan LCP belasan milidetik kemungkinan dari navigasi di dalam aplikasi, bukan muat halaman penuh.

**Rollback:**

1. Di server, pasang lagi commit sebelumnya: `bash deploy/pasang.sh 010d37e`. Skrip memeriksa CI, mencadangkan data, membangun image, dan menjalankan uji asap.
2. Di repository, batalkan merge lewat pull request: `git revert -m 1 f060e81`.
3. Migrasi tidak ikut mundur. Migrasi ini hanya menambah indeks, jadi versi lama tetap berjalan.

## 7. Catatan Pemanfaatan AI

Claude dipakai untuk menulis kode optimasi, skrip ukur, uji, dan dokumen ini. Pengukuran, migrasi, pemasangan, dan pemeriksaan log dijalankan penulis. Dua kesalahan dari kode buatan AI (streaming merusak pencarian tanpa JavaScript, dan kiriman Web Vitals membuat satu uji gagal) tertangkap CI sebelum merge. Catatan per perubahan ada di [AI_LOG.md](../../AI_LOG.md).
