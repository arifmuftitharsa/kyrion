# Hasil evaluasi performa

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 1 dan 11. Ini **data lab**, bukan data pengguna nyata.

Yang diukur adalah aplikasi v1.0, commit `37a518b`, yang terpasang di https://kyrion.app. Angka setiap pengukuran ada di [performa-data.md](performa-data.md).

## Ringkasan

| Kriteria | Ambang | Hasil | Status |
|---|---|---|---|
| N-01 Aksesibilitas | 85 atau lebih | 100 di semua pengukuran | Terpenuhi |
| P-01 LCP | 2,5 detik atau kurang | Terburuk 1,65 detik (`/masuk`, mobile) | Terpenuhi |
| P-01 CLS | 0,1 atau kurang | Median 0 di semua halaman; satu pencilan 0,527 (`/tanya`, mobile) | Terpenuhi menurut median |
| P-01 INP | 200 ms atau kurang | Terburuk 46 ms (`/regulasi/[slug]`) | Terpenuhi |

Aksesibilitas, LCP, dan CLS berasal dari 40 pengukuran saat halaman dimuat. INP berasal dari 20 pengukuran dengan interaksi. Protokol menetapkan median sebagai angka yang dilaporkan. Skor performa terendah 79, dari pengukuran yang sama dengan pencilan CLS itu; skor ini tidak punya ambang di protokol.

## Hasil

Median dari 5 pengukuran per halaman per emulasi. Angka dalam kurung adalah nilai terendah dan tertinggi.

| Halaman | Emulasi | Performa | Aksesibilitas | LCP (ms) | CLS | TBT (ms) |
|---|---|---|---|---|---|---|
| `/masuk` | mobile | 100 (99-100) | 100 (100-100) | 951 (936-1646) | 0 (0-0) | 3 (3-12) |
| `/masuk` | desktop | 100 (100-100) | 100 (100-100) | 320 (287-330) | 0 (0-0) | 0 (0-0) |
| `/` | mobile | 100 (100-100) | 100 (100-100) | 853 (824-928) | 0 (0-0) | 14 (4-39) |
| `/` | desktop | 99 (94-100) | 100 (100-100) | 762 (528-1147) | 0 (0-0) | 0 (0-0) |
| `/regulasi/[slug]` | mobile | 100 (100-100) | 100 (100-100) | 1329 (1227-1424) | 0 (0-0) | 19 (9-37) |
| `/regulasi/[slug]` | desktop | 100 (98-100) | 100 (100-100) | 636 (293-879) | 0 (0-0) | 0 (0-0) |
| `/tanya` | mobile | 100 (79-100) | 100 (100-100) | 815 (789-969) | 0 (0-0,527) | 29 (7-67) |
| `/tanya` | desktop | 100 (100-100) | 100 (100-100) | 335 (242-458) | 0 (0-0) | 0 (0-0) |

### Satu pencilan CLS

Pengukuran ke-4 `/tanya` di emulasi mobile mencatat CLS 0,527, sedangkan 39 pengukuran lain 0. Hasilnya tetap dimasukkan.

- Lighthouse mencatat seluruh `body` bergeser dan menduga pemuatan font sebagai penyebabnya.
- Pada rekaman layarnya, tampilan tidak berubah lagi sejak pertama muncul di 149 ms.
- Halaman yang sama dimuat 120 kali pada versi ini dan 120 kali pada versi sebelumnya (`7044998`) di Chromium, di luar produksi. Tidak ada yang bergeser.

Penyebab pastinya belum diketahui.

### INP

Median dari 5 pengukuran, dengan nilai terendah dan tertinggi dalam kurung. CPU diperlambat 4 kali.

| Halaman | Interaksi | INP (ms) |
|---|---|---|
| `/masuk` | Mengetik dan menghapus email | 33 (33-34) |
| `/` | Mengetik nama regulasi, lalu mengganti kategori tiga kali | 35 (32-43) |
| `/regulasi/[slug]` | Mengganti dua pilihan versi di Bandingkan versi | 40 (33-46) |
| `/tanya` | Mengetik dan menghapus pertanyaan | 33 (32-33) |

## Perbandingan dengan pengukuran sebelumnya

Median dalam ms, dengan alat dan laptop yang sama. LCP dan TBT dari emulasi mobile.

| Halaman | Metrik | Tampilan lama, 24 Des dini hari | `50d98a8`, 24 Des malam | `6996914`, 25 Des sore | `7044998`, 26 Des 22.03 | `37a518b`, 26 Des 23.26 |
|---|---|---|---|---|---|---|
| `/masuk` | LCP | 933 | 1326 | 1189 | 1305 | 951 |
| `/masuk` | TBT | 8 | 4 | 2 | 5 | 3 |
| `/masuk` | INP | 15 | 13 | 16 | 33 | 33 |
| `/` | LCP | 827 | 1372 | 980 | 1295 | 853 |
| `/` | TBT | 14 | 11 | 14 | 25 | 14 |
| `/` | INP | 35 | 37 | 33 | 34 | 35 |
| `/regulasi/[slug]` | LCP | 843 | 1026 | 1217 | 891 | 1329 |
| `/regulasi/[slug]` | TBT | 32 | 8 | 14 | 10 | 19 |
| `/regulasi/[slug]` | INP | 42 | 35 | 36 | 46 | 40 |
| `/tanya` | LCP | 813 | 1100 | 902 | 1289 | 815 |
| `/tanya` | TBT | 9 | 15 | 33 | 9 | 29 |
| `/tanya` | INP | 17 | 20 | 17 | 33 | 33 |

**Selisih antarkolom tidak bisa disebut hasil optimasi.** Dua kolom terakhir berjarak satu setengah jam dan kodenya hanya berbeda di bilah sisi serta rincian log audit, tetapi median LCP-nya berbeda sampai sekitar 470 ms, ke dua arah. Jaringan dan server lebih menentukan daripada perubahan kode.

INP `/masuk` dan `/tanya` naik dari sekitar 17 menjadi 33 ms sejak 26 Desember, sebelum bilah sisi diubah. Hampir semua nilainya tepat 33 ms, yaitu lama dua bingkai layar 60 Hz, jadi dugaannya penyegaran layar saat pengukuran. Penyebabnya tidak diperiksa, dan nilainya jauh di bawah ambang.

Setiap halaman mengunduh 226 sampai 234 KB lewat 17 atau 18 permintaan (median).

INP di `/` pada tampilan lama tidak bisa dibandingkan langsung: dulu interaksinya mengklik tautan kategori, sekarang mengetik nama dan mengganti pilihan kategori.

## Kondisi

| Hal | Nilai |
|---|---|
| Sasaran | https://kyrion.app, commit `37a518b` |
| Waktu | 26 Desember 2026, 23.26 sampai 23.37 WIB; INP selesai 23.47 WIB |
| Alat | Lighthouse 13.9.1 lewat [alat/ukur-lighthouse.mjs](alat/ukur-lighthouse.mjs), mode navigation, Chrome 159. INP: [alat/ukur-inp.mjs](alat/ukur-inp.mjs), mode timespan |
| Perangkat | Laptop Windows 11, indeks benchmark Lighthouse sekitar 3.140 sampai 5.190 |
| Emulasi mobile | Throttling simulasi: RTT 150 ms, CPU diperlambat 4 kali |
| Emulasi desktop | Throttling simulasi: RTT 40 ms, CPU tidak diperlambat |
| INP | CPU diperlambat 4 kali (throttling DevTools), jaringan tidak diperlambat |
| Cache | Dikosongkan sebelum tiap pengukuran |
| Sesi | `/masuk` tanpa login, tiga halaman lain sebagai Admin |
| Pengulangan | Tidak ada hasil yang dibuang. Alat berhenti sekali sebelum pengukuran ke-5 `/regulasi/[slug]` desktop menghasilkan data, lalu dilanjutkan dari sana |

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
