# Hasil evaluasi performa

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 1 dan 11. Ini **data lab**, bukan data pengguna nyata.

Yang diukur adalah kode kandidat rilis akhir, commit `6996914`, yang terpasang di https://kyrion.app. Angka setiap pengukuran ada di [performa-data.md](performa-data.md).

## Ringkasan

| Kriteria | Ambang | Hasil terburuk | Status |
|---|---|---|---|
| N-01 Aksesibilitas | 85 atau lebih | 100 | Terpenuhi |
| P-01 LCP | 2,5 detik atau kurang | 1,53 detik (`/masuk`, mobile) | Terpenuhi |
| P-01 CLS | 0,1 atau kurang | 0 | Terpenuhi |
| P-01 INP | 200 ms atau kurang | 53 ms (`/tanya`) | Terpenuhi |

Aksesibilitas, LCP, dan CLS berasal dari 40 pengukuran saat halaman dimuat. INP berasal dari 20 pengukuran dengan interaksi. Skor performa terendah 87 (`/masuk`, desktop); skor ini tidak punya ambang di protokol.

## Hasil

Median dari 5 pengukuran per halaman per emulasi. Angka dalam kurung adalah nilai terendah dan tertinggi.

| Halaman | Emulasi | Performa | Aksesibilitas | LCP (ms) | CLS | TBT (ms) |
|---|---|---|---|---|---|---|
| `/masuk` | mobile | 100 (100-100) | 100 (100-100) | 1189 (1052-1531) | 0 (0-0) | 2 (2-12) |
| `/masuk` | desktop | 100 (87-100) | 100 (100-100) | 645 (443-1372) | 0 (0-0) | 0 (0-0) |
| `/` | mobile | 100 (99-100) | 100 (100-100) | 980 (851-1000) | 0 (0-0) | 14 (6-79) |
| `/` | desktop | 99 (97-100) | 100 (100-100) | 711 (303-924) | 0 (0-0) | 0 (0-0) |
| `/regulasi/[slug]` | mobile | 100 (100-100) | 100 (100-100) | 1217 (1146-1302) | 0 (0-0) | 14 (9-23) |
| `/regulasi/[slug]` | desktop | 99 (99-100) | 100 (100-100) | 638 (414-799) | 0 (0-0) | 0 (0-0) |
| `/tanya` | mobile | 100 (100-100) | 100 (100-100) | 902 (824-1038) | 0 (0-0) | 33 (5-60) |
| `/tanya` | desktop | 100 (99-100) | 100 (100-100) | 484 (330-723) | 0 (0-0) | 0 (0-0) |

### INP

Median dari 5 pengukuran, dengan nilai terendah dan tertinggi dalam kurung. CPU diperlambat 4 kali.

| Halaman | Interaksi | INP (ms) |
|---|---|---|
| `/masuk` | Mengetik dan menghapus email | 16 (14-18) |
| `/` | Mengetik nama regulasi, lalu mengganti kategori tiga kali | 33 (31-42) |
| `/regulasi/[slug]` | Mengganti dua pilihan versi di Bandingkan versi | 36 (30-38) |
| `/tanya` | Mengetik dan menghapus pertanyaan | 17 (13-53) |

## Perbandingan dengan pengukuran sebelumnya

Median dalam ms, dengan alat dan laptop yang sama. LCP dan TBT dari emulasi mobile.

| Halaman | Metrik | Tampilan lama, 24 Des dini hari | `50d98a8`, 24 Des malam | `6996914`, 25 Des sore |
|---|---|---|---|---|
| `/masuk` | LCP | 933 | 1326 | 1189 |
| `/masuk` | TBT | 8 | 4 | 2 |
| `/masuk` | INP | 15 | 13 | 16 |
| `/` | LCP | 827 | 1372 | 980 |
| `/` | TBT | 14 | 11 | 14 |
| `/` | INP | 35 | 37 | 33 |
| `/regulasi/[slug]` | LCP | 843 | 1026 | 1217 |
| `/regulasi/[slug]` | TBT | 32 | 8 | 14 |
| `/regulasi/[slug]` | INP | 42 | 35 | 36 |
| `/tanya` | LCP | 813 | 1100 | 902 |
| `/tanya` | TBT | 9 | 15 | 33 |
| `/tanya` | INP | 17 | 20 | 17 |

**Yang paling menentukan LCP di sini adalah jaringan laptop, bukan perubahan kode.** Pada 24 Desember dini hari, mengunduh satu berkas statis butuh 59 ms (median). Pada dua pengukuran berikutnya 413 dan 377 ms, dan LCP-nya ikut naik. Karena itu, selisih antara dua kolom terakhir tidak bisa disebut hasil optimasi: tiga halaman lebih cepat, dan `/regulasi/[slug]` lebih lambat. Server menjawab halaman dalam 124 lalu 122 ms (median, dilihat dari laptop).

Ukuran unduhan per halaman naik dari 226 menjadi 231 KB, dan permintaannya dari 15 menjadi 17, antara lain karena pencatat metrik performa dari Praktikum Modul 14.

INP di `/` pada tampilan lama tidak bisa dibandingkan langsung: dulu interaksinya mengklik tautan kategori, sekarang mengetik nama dan mengganti pilihan kategori.

## Kondisi

| Hal | Nilai |
|---|---|
| Sasaran | https://kyrion.app, commit `6996914` |
| Waktu | 25 Desember 2026, 17.03 sampai 17.11 WIB; INP selesai 17.14 WIB |
| Alat | Lighthouse 13.9.1 lewat [alat/ukur-lighthouse.mjs](alat/ukur-lighthouse.mjs), mode navigation, Chrome 159. INP: [alat/ukur-inp.mjs](alat/ukur-inp.mjs), mode timespan |
| Perangkat | Laptop Windows 11, indeks benchmark Lighthouse sekitar 4.330 sampai 5.220 |
| Emulasi mobile | Throttling simulasi: RTT 150 ms, CPU diperlambat 4 kali |
| Emulasi desktop | Throttling simulasi: RTT 40 ms, CPU tidak diperlambat |
| INP | CPU diperlambat 4 kali (throttling DevTools), jaringan tidak diperlambat |
| Cache | Dikosongkan sebelum tiap pengukuran |
| Sesi | `/masuk` tanpa login, tiga halaman lain sebagai Admin |
| Pengulangan | Tidak ada pengukuran yang dibuang atau diulang |

## Keterbatasan

- INP diukur dengan klik dan ketikan otomatis pada interaksi ringan. Mengirim pertanyaan dan mengirim formulir tidak diukur.
- Hasil berasal dari satu laptop dan satu jaringan pada satu waktu. Server sepi.
- Throttling-nya simulasi, jadi bukan ponsel dan jaringan seluler sungguhan.
- Halaman diukur sebagai Admin. Menu Sivitas lebih sedikit, dan halamannya tidak diukur terpisah.
- Lama jawaban asisten tidak termasuk di sini. Angkanya ada di [asisten.md](asisten.md).
- Lighthouse hanya memeriksa sebagian aturan aksesibilitas. Skor 100 bukan berarti bebas masalah.

Laporan Lighthouse lengkapnya (60 berkas JSON) disimpan di laptop Arif, tidak di repository, karena memuat tangkapan layar halaman produksi.

## Optimasi Praktikum Modul 14 (25 Desember 2026)

Halaman `/`, mobile, median 5 kali. Kondisinya berbeda dari tabel di atas (data dan sesi lain), jadi angkanya tidak dibandingkan langsung.

| Metrik | Lokal sebelum | Lokal sesudah | Produksi sebelum | Produksi sesudah |
|---|---|---|---|---|
| LCP (ms) | 644 | 639 | 878 | 856 |
| TBT (ms) | 48 | 20 | 28 | 14 |
| CLS | 0 | 0 | 0 | 0 |

Butir perbaikannya: dialog dimuat saat dibuka, indeks waktu pada log audit, dan streaming halaman audit. Percepatannya tidak bisa dibuktikan pada data sekecil ini. Rincian di [modul-14.md](../praktikum/modul-14.md).
