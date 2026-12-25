# Hasil evaluasi performa

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 1 dan 11. Ini **data lab**, bukan data pengguna nyata.

Yang diukur adalah tampilan v1.0 yang terpasang di https://kyrion.app. Hasil tampilan sebelumnya ada di [Perbandingan](#perbandingan-dengan-tampilan-lama).

## Ringkasan

| Kriteria | Ambang | Hasil terburuk | Status |
|---|---|---|---|
| N-01 Aksesibilitas | 85 atau lebih | 100 | Terpenuhi |
| P-01 LCP | 2,5 detik atau kurang | 2,45 detik (`/masuk`, mobile) | Terpenuhi |
| P-01 CLS | 0,1 atau kurang | 0 | Terpenuhi |
| P-01 INP | 200 ms atau kurang | 48 ms (`/`) | Terpenuhi |

Aksesibilitas, LCP, dan CLS berasal dari 40 pengukuran saat halaman dimuat. INP berasal dari 20 pengukuran dengan interaksi. Skor performa terendah 91 (`/masuk`, mobile); skor ini tidak punya ambang di protokol.

## Hasil

Median dari 5 pengukuran per halaman per emulasi. Angka dalam kurung adalah nilai terendah dan tertinggi.

| Halaman | Emulasi | Performa | Aksesibilitas | LCP (ms) | CLS | TBT (ms) |
|---|---|---|---|---|---|---|
| `/masuk` | mobile | 99 (91-100) | 100 (100-100) | 1326 (1127-2446) | 0 (0-0) | 4 (3-33) |
| `/masuk` | desktop | 100 (97-100) | 100 (100-100) | 587 (541-953) | 0 (0-0) | 0 (0-0) |
| `/` | mobile | 100 (96-100) | 100 (100-100) | 1372 (1155-1972) | 0 (0-0) | 11 (9-46) |
| `/` | desktop | 100 (100-100) | 100 (100-100) | 325 (298-442) | 0 (0-0) | 0 (0-0) |
| `/regulasi/[slug]` | mobile | 100 (100-100) | 100 (100-100) | 1026 (872-1124) | 0 (0-0) | 8 (7-23) |
| `/regulasi/[slug]` | desktop | 100 (94-100) | 100 (100-100) | 517 (435-1103) | 0 (0-0) | 0 (0-0) |
| `/tanya` | mobile | 100 (100-100) | 100 (100-100) | 1100 (866-1203) | 0 (0-0) | 15 (4-51) |
| `/tanya` | desktop | 100 (100-100) | 100 (100-100) | 445 (342-620) | 0 (0-0) | 0 (0-0) |

### INP

Median dari 5 pengukuran, dengan nilai terendah dan tertinggi dalam kurung. CPU diperlambat 4 kali.

| Halaman | Interaksi | INP (ms) |
|---|---|---|
| `/masuk` | Mengetik dan menghapus email | 13 (13-17) |
| `/` | Mengetik nama regulasi, lalu mengganti kategori tiga kali | 37 (35-48) |
| `/regulasi/[slug]` | Mengganti dua pilihan versi di Bandingkan versi | 35 (34-38) |
| `/tanya` | Mengetik dan menghapus pertanyaan | 20 (14-34) |

## Perbandingan dengan tampilan lama

Median. LCP dan TBT dari emulasi mobile, dalam ms. Tampilan lama diukur 24 Desember 2026 dini hari dengan alat dan laptop yang sama.

| Halaman | LCP lama | LCP baru | TBT lama | TBT baru | INP lama | INP baru |
|---|---|---|---|---|---|---|
| `/masuk` | 933 | 1326 | 8 | 4 | 15 | 13 |
| `/` | 827 | 1372 | 14 | 11 | 35 | 37 |
| `/regulasi/[slug]` | 843 | 1026 | 32 | 8 | 42 | 35 |
| `/tanya` | 813 | 1100 | 9 | 15 | 17 | 20 |

**LCP naik karena pengunduhannya lebih lambat, bukan karena halamannya lebih berat.** Ukuran unduhan per halaman hampir sama (median 232 KB dulu, 226 KB sekarang), dan jumlah permintaannya turun dari sekitar 32 menjadi 15. Yang berbeda adalah lamanya mengunduh berkas statis: median 59 ms pada pengukuran dini hari, 413 ms pada pengukuran malam, paling lama 3,4 detik. Pada pengukuran malam yang paling lancar (median 118 ms), LCP `/regulasi/[slug]` 872 ms, dekat dengan 843 ms pada tampilan lama.

Penyebabnya hampir pasti jaringan laptop, bukan server. Setengah jam sesudah pengukuran, server menjawab `/masuk` dari dalam VM dalam 41 sampai 55 ms pada 20 permintaan. Dari laptop, membuka sambungannya saja butuh 30 sampai 257 ms, dan sekali 7,6 detik.

INP di `/` tidak bisa dibandingkan langsung: dulu interaksinya mengklik tautan kategori, sekarang mengetik nama dan mengganti pilihan kategori.

## Kondisi

| Hal | Nilai |
|---|---|
| Sasaran | https://kyrion.app, commit `50d98a8` |
| Waktu | 24 Desember 2026, 21.38 sampai 21.50 WIB; INP selesai 21.53 WIB |
| Alat | Lighthouse 13.9.1 lewat [alat/ukur-lighthouse.mjs](alat/ukur-lighthouse.mjs), mode navigation, Chrome 159. INP: [alat/ukur-inp.mjs](alat/ukur-inp.mjs), mode timespan |
| Perangkat | Laptop Windows 11, indeks benchmark Lighthouse sekitar 2.960 sampai 5.260 |
| Emulasi mobile | Throttling simulasi: RTT 150 ms, CPU diperlambat 4 kali |
| Emulasi desktop | Throttling simulasi: RTT 40 ms, CPU tidak diperlambat |
| INP | CPU diperlambat 4 kali (throttling DevTools), jaringan tidak diperlambat |
| Cache | Dikosongkan sebelum tiap pengukuran |
| Sesi | `/masuk` tanpa login, tiga halaman lain sebagai Admin |
| Pengulangan | Satu berkas dibuang dan diukur ulang: `/` mobile pertama dibuka sebelum login selesai, jadi yang terukur halaman masuk |

## Keterbatasan

- INP diukur dengan klik dan ketikan otomatis pada interaksi ringan. Mengirim pertanyaan dan mengirim formulir tidak diukur.
- Hasil berasal dari satu laptop dan satu jaringan pada satu waktu, dan koneksinya sedang tidak stabil (lihat Perbandingan). Server sepi.
- Throttling-nya simulasi, jadi bukan ponsel dan jaringan seluler sungguhan.
- Halaman diukur sebagai Admin. Menu Sivitas lebih sedikit, dan halamannya tidak diukur terpisah.
- Lama jawaban asisten tidak termasuk di sini. Angkanya ada di [asisten.md](asisten.md).
- Lighthouse hanya memeriksa sebagian aturan aksesibilitas. Skor 100 bukan berarti bebas masalah.

Data mentah (60 berkas JSON per pengukuran) disimpan di laptop Arif, tidak di repository, karena memuat tangkapan layar halaman produksi.

## Optimasi Praktikum Modul 14 (25 Desember 2026)

Halaman `/`, mobile, median 5 kali. Kondisinya berbeda dari tabel di atas (data dan sesi lain), jadi angkanya tidak dibandingkan langsung.

| Metrik | Lokal sebelum | Lokal sesudah | Produksi sebelum | Produksi sesudah |
|---|---|---|---|---|
| LCP (ms) | 644 | 639 | 878 | 856 |
| TBT (ms) | 48 | 20 | 28 | 14 |
| CLS | 0 | 0 | 0 | 0 |

Butir perbaikannya: dialog dimuat saat dibuka, indeks waktu pada log audit, dan streaming halaman audit. Percepatannya tidak bisa dibuktikan pada data sekecil ini. Rincian di [modul-14.md](../praktikum/modul-14.md).
