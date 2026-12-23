# Hasil evaluasi performa (Lighthouse)

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 1 dan 11. Ini **data lab**, bukan data pengguna nyata.

## Ringkasan

| Kriteria | Ambang | Hasil terburuk dari 40 pengukuran | Status |
|---|---|---|---|
| N-01 Aksesibilitas | 85 atau lebih | 100 | Terpenuhi |
| P-01 LCP | 2,5 detik atau kurang | 0,94 detik (`/masuk`, mobile) | Terpenuhi |
| P-01 CLS | 0,1 atau kurang | 0 | Terpenuhi |
| P-01 INP | 200 ms atau kurang | Tidak diukur; TBT terburuk 84 ms | Belum dinilai |

TBT hanya pendekatan untuk INP, jadi tidak dipakai untuk menyatakan INP terpenuhi.

## Hasil

Median dari 5 pengukuran per halaman per emulasi. Angka dalam kurung adalah nilai terendah dan tertinggi.

| Halaman | Emulasi | Performa | Aksesibilitas | LCP (ms) | CLS | TBT (ms) |
|---|---|---|---|---|---|---|
| `/masuk` | mobile | 100 (100-100) | 100 (100-100) | 933 (929-935) | 0 (0-0) | 8 (2-8) |
| `/masuk` | desktop | 100 (100-100) | 100 (100-100) | 272 (271-286) | 0 (0-0) | 0 (0-0) |
| `/` | mobile | 100 (100-100) | 100 (100-100) | 827 (823-838) | 0 (0-0) | 14 (7-52) |
| `/` | desktop | 100 (100-100) | 100 (100-100) | 249 (245-250) | 0 (0-0) | 0 (0-0) |
| `/regulasi/[slug]` | mobile | 100 (100-100) | 100 (100-100) | 843 (790-857) | 0 (0-0) | 32 (28-84) |
| `/regulasi/[slug]` | desktop | 100 (100-100) | 100 (100-100) | 248 (236-251) | 0 (0-0) | 0 (0-0) |
| `/tanya` | mobile | 100 (100-100) | 100 (100-100) | 813 (810-828) | 0 (0-0) | 9 (1-33) |
| `/tanya` | desktop | 100 (100-100) | 100 (100-100) | 248 (244-293) | 0 (0-0) | 0 (0-0) |

## Kondisi

| Hal | Nilai |
|---|---|
| Sasaran | https://kyrion.app, kode web dari `ea3fd20`. Sesudah commit itu, kode aplikasi web tidak berubah sampai pengukuran |
| Waktu | 24 Desember 2026, 01.30 sampai 01.37 WIB |
| Alat | Lighthouse 13.9.1 lewat [alat/ukur-lighthouse.mjs](alat/ukur-lighthouse.mjs), mode navigation, Chrome 159 |
| Perangkat | Laptop Windows 11, indeks benchmark Lighthouse sekitar 3.250 sampai 5.270 |
| Emulasi mobile | Throttling simulasi: RTT 150 ms, CPU diperlambat 4 kali |
| Emulasi desktop | Throttling simulasi: RTT 40 ms, CPU tidak diperlambat |
| Cache | Dikosongkan sebelum tiap pengukuran |
| Sesi | `/masuk` tanpa login, tiga halaman lain sebagai Admin |

## Keterbatasan

- Hasil berasal dari satu laptop dan satu jaringan pada satu waktu dini hari, saat server sepi.
- Throttling-nya simulasi, jadi bukan ponsel dan jaringan seluler sungguhan.
- Halaman diukur sebagai Admin. Menu Sivitas lebih sedikit, dan halamannya tidak diukur terpisah.
- Lama jawaban asisten tidak termasuk di sini. Angkanya berasal dari runner evaluasi asisten.
- Lighthouse hanya memeriksa sebagian aturan aksesibilitas. Skor 100 bukan berarti bebas masalah.

Data mentah (40 berkas JSON) disimpan di laptop Arif, tidak di repository, karena memuat tangkapan layar halaman produksi.
