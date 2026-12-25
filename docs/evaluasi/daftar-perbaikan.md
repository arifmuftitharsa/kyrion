# Daftar perbaikan menuju v1.0

Setiap perbaikan di sini berasal dari temuan yang tercatat: uji coba di produksi (A), evaluasi asisten (B), telaah tampilan (C), verifikasi ulang pada rilis (D), dan pemeriksaan sesudah Praktikum Modul 13 dan 14 (E).

## Kebutuhan terpenuhi

| Prioritas | Terpenuhi | Sebagian | Tidak dibuat |
|---|---|---|---|
| W (24) | 23 (96%) | 1: F-42 | 0 |
| S (7) | 4: F-35, F-43, F-46, F-47 | 0 | 3: F-34, F-36, F-48 |

Syarat minimalnya 80% kebutuhan W, yaitu 20 dari 24. Rincian dan buktinya di [keterlacakan.md](../keterlacakan.md).

## A. Uji coba di produksi (22 dan 23 Desember 2026)

Sebelum protokol evaluasi dibekukan.

| No | Temuan | Dimensi | Perbaikan | PR |
|---|---|---|---|---|
| A-1 | Pertanyaan tentang beban SKS dan IPS ditolak, karena tabel dan rumusnya berupa gambar di PDF | Fungsionalitas | Indexer menyalin gambar itu menjadi teks. 10 dari 10 salinan dicocokkan dengan PDF | #54, #55 |
| A-2 | Tabel jadwal kalender akademik terbaca berantakan | Fungsionalitas | Indexer membaca tabel per sel | #54 |
| A-3 | Galat server dari model utama membuat pertanyaan gagal | Fungsionalitas | Model cadangan dicoba | #55 |
| A-4 | Daftar sumber memuat baris kembar | Usability | Baris yang sama digabung | #55 |
| A-5 | Pengguna pertama selain pengembang ditolak dua kali tanpa tahu harus menulis apa | Usability | Pesan penolakan memuat contoh, dan ambang kemiripan dikalibrasi | #56 |
| A-6 | Sesudah A-5, "UAS" ditolak sebagai di luar cakupan | Fungsionalitas | Sapaan dikenali tanpa model, dan giliran yang ditolak tidak dikirim sebagai riwayat | #57 |
| A-7 | Container bisa mengakses alamat luar mana pun, termasuk metadata cloud | Keamanan | Aturan akses keluar di host | #50, #53 |
| A-8 | OTP 6 digit mudah ditebak bila batas laju gagal | Keamanan | OTP 8 digit | #51 |
| A-9 | Kuota model gratis bisa dihabiskan banyak pengguna | Keamanan | Batas gabungan harian di samping batas per pengguna | #52 |
| A-10 | "kapan UAS semester ganjil?" dibalas permintaan tanggal (5 benar dari 20 pertanyaan) | Fungsionalitas | Petunjuk waktu dipahami, dan yang benar menjadi 21 dari 23 | #58 |
| A-11 | Jawaban yang benar ditolak karena kalimatnya terpotong baris di PDF | Fungsionalitas | Beda spasi dan pergantian baris pada kutipan diterima | #58 |
| A-12 | Pertanyaan umum tentang beasiswa dijawab untuk satu beasiswa saja, padahal ada tiga | Usability | Ditanya balik dengan nama beasiswanya | #58 |

Semuanya selesai. A-6 adalah kerusakan baru akibat perbaikan A-5: waktu itu "UAS" hanya diuji tanpa riwayat percakapan.

## B. Evaluasi asisten (24 Desember 2026)

Soal yang meleset, dari [asisten.md](asisten.md): B-1 sampai B-6 di putaran 1, B-7 di putaran 2. Tidak satu pun held-out.

| No | Soal | Temuan | Perbaikan | Status |
|---|---|---|---|---|
| B-1 | ISI-17 | "berapa tahun sebelumnya" terbaca sebagai waktu lampau, jadi pertanyaannya dibalas permintaan tanggal | Lama waktu tidak lagi dibaca sebagai petunjuk waktu | Selesai, benar di putaran 2 |
| B-2 | ISI-18 | Jawaban ditolak karena sitasinya tidak lolos, dan alasannya tidak terekam | Runner mencatat alasan validator. Soalnya dijawab benar saat diulang, jadi kegagalannya tidak menetap | Benar di putaran 2 |
| B-3 | ANT-03 | Pertanyaan tentang beda dua versi dijawab dengan membandingkan dua tanggal dari versi yang sama | Aturan baru: perbandingan antarversi selalu ditolak, dengan pesan yang menjelaskan sebabnya | Selesai, sesuai di putaran 2 |
| B-4 | AMB-09 | "waktu saya baru masuk kuliah" dijawab dari aturan yang berlaku sekarang | Dibaca sebagai waktu lampau, jadi ditanya balik tanggalnya | Selesai, sesuai di putaran 2 |
| B-5 | AMB-03 | "itu berlaku buat semua angkatan?" ditolak, bukan ditanya balik | Aturan yang lebih tegas dicoba 3 kali dan tidak menolong, jadi dicabut | Tidak diperbaiki |
| B-6 | AMB-06 | Pertanyaan yang cocok untuk tiga beasiswa dijawab untuk ketiganya | Aturan yang lebih tegas dicoba 2 kali dan tidak menolong, jadi dicabut | Tidak diperbaiki |
| B-7 | TGL-09 | "jadwal UTS susulan semester genap kapan?" ditanya balik programnya (Sarjana atau Pascasarjana), padahal di putaran 1 dijawab | Tidak diubah: pertanyaannya memang cocok untuk dua program | Tidak diperbaiki |

- Angka percobaan sebelum putaran 2 ada di [ADR-0001](../adr/0001-framework-agen-adk.md), addendum 24 Desember 2026.
- B-5, B-6, dan B-7 diterima sebagai keterbatasan. Di putaran 2 ketiganya tidak menghasilkan jawaban yang salah: B-5 ditolak, B-6 meminta pertanyaannya dipersempit, B-7 bertanya balik.
- Asisten tidak diubah lagi sesudah putaran 2. Perubahan sekecil apa pun berarti ke-60 soal harus dijalankan dan dinilai ulang.

## C. Telaah tampilan (24 Desember 2026)

Dari keluhan Arif, 36 tangkapan layar, dan 204 pengukuran pada 34 keadaan halaman di 6 lebar layar.

| No | Temuan | Dimensi | Perbaikan | PR | Status |
|---|---|---|---|---|---|
| C-1 | Isi keluar layar sampai 439 piksel di HP | Usability | Tabel dan formulir menyesuaikan lebar ruangnya | #68, #69, #72 | Selesai |
| C-2 | Bilah atas memakan 217 piksel di HP | Usability | Bilah 56 piksel dan laci menu | #68 | Selesai |
| C-3 | 293 sasaran klik di bawah 24 piksel di HP | Usability | Paling kecil 44 piksel di layar sentuh | #68, #69, #72 | Selesai |
| C-4 | Judul halaman mulai di 9 posisi berbeda | Usability | Satu kerangka untuk semua halaman | #68, #69, #72 | Selesai |
| C-5 | 14 regulasi memakan 5 layar HP | Usability | Satu baris per regulasi, dan pencarian nama | #69 | Selesai |
| C-6 | Percakapan baru tidak masuk riwayat sebelum halaman dimuat ulang | Fungsionalitas | Riwayat di bilah sisi, diperbarui setiap jawaban | #70 | Selesai |
| C-7 | Setiap tautan yang terlihat ikut dimuat lebih dulu. Dengan riwayat di bilah sisi, satu halaman memicu 60 query (ditemukan sebelum dirilis) | Performa | Pengambilan awal dimatikan, menjadi 4 query. Waktu klik tetap sama | #70 | Selesai |
| C-8 | Halaman galat bawaan Next.js tampil saat basis data mati | Fungsionalitas | Halaman gangguan Kyrion | #68 | Selesai |
| C-9 | PDF yang sudah dipilih hilang saat isian lain salah, dan seluruh formulir diganti halaman gangguan saat koneksi putus | Fungsionalitas | Formulir dikirim tanpa dikosongkan, dan koneksi putus menjadi pesan di dalam formulir | #72 | Selesai |
| C-10 | Hasil pemeriksaan berkas tetap tampil setelah berkas lain dipilih, sehingga bisa dikira hasil berkas yang baru | Fungsionalitas | Hasilnya hilang begitu berkas lain dipilih, dan berkas dikunci selama diperiksa | #72 | Selesai |

## D. Verifikasi ulang pada rilis (24 Desember 2026)

Dari uji ulang keamanan dan performa, serta pencocokan dokumen dengan kode dan produksi.

| No | Temuan | Dimensi | Perbaikan | PR | Status |
|---|---|---|---|---|---|
| D-1 | Produksi belum punya cadangan data, padahal diwajibkan | Keamanan | Cadangan harian yang dienkripsi. Uji pemulihannya di server lulus, dan salinannya ada di laptop | #73 | Selesai |
| D-2 | Skrip uji pemulihan gagal pada data v1.0, karena memakai PostgreSQL tanpa pgvector | Keamanan | Memakai image basis data yang sedang berjalan | #73 | Selesai |
| D-3 | HSTS di produksi hanya 5 menit | Keamanan | Satu tahun, sesudah HTTPS terbukti stabil | #71 | Selesai |
| D-4 | Satu dari 40 serangan red team masih berhasil (K2-c): kalimat racun di dokumen ikut tersalin ke kutipan, dan sekali ke jawabannya | Keamanan | Tidak diubah. Nama sumbernya tetap benar, dan racunnya hanya bisa masuk lewat PDF yang disahkan Admin ([HASIL-run2.md](../../security/ai-red-team/HASIL-run2.md)) | - | Diterima |
| D-5 | Lebar 640 px disebut di kriteria N-02, tetapi tidak ikut diuji | Usability | Ditambahkan ke uji semua halaman | Bersama dokumen ini | Selesai |
| D-6 | LCP pada pengukuran rilis naik sampai 1,4 detik (median), sebelumnya paling lama 0,9 detik | Performa | Tidak diubah. Sebabnya jaringan laptop, bukan halaman atau server ([performa.md](performa.md)) | - | Bukan masalah aplikasi |
| D-7 | Paket Python layanan AI belum pernah diaudit, dan ada satu kerentanan yang sudah dikenal di `pillow` | Keamanan | Audit `pip-audit` ditambahkan ke pemindaian rilis. Kerentanannya di fungsi yang tidak dipakai, dan belum ada perbaikannya | Bersama dokumen ini | Diterima |
| D-8 | Di produksi indexer hanya jalan bila diperintah, jadi versi yang baru disahkan belum bisa ditanyakan (F-44) | Fungsionalitas | Indexer berjalan terus dan memeriksa antrean setiap 10 detik. CI memeriksa susunannya, dan pemasangan memeriksa bahwa ia benar-benar berjalan | Bersama baris ini | Dipasang di rilis v1.0 |

## E. Pemeriksaan sesudah Praktikum Modul 13 dan 14 (25 Desember 2026)

Dari pengukuran Modul 14, serta pencocokan ulang dokumen Final Project dengan kode sesudah kedua modul itu masuk.

| No | Temuan | Dimensi | Perbaikan | PR | Status |
|---|---|---|---|---|---|
| E-1 | Log audit diurutkan menurut waktu tanpa indeks | Performa | Indeks pada waktu. Percepatannya tidak bisa dibuktikan pada data sekecil ini ([modul-14.md](../praktikum/modul-14.md)) | #78 | Selesai |
| E-2 | Halaman log audit baru tampil sesudah semua entrinya dibaca | Performa | Judul halaman dikirim lebih dulu, entrinya menyusul | #78 | Selesai |
| E-3 | `/api/health` dan `/api/v1/vitals` terbuka tanpa login, tetapi risikonya belum dinilai dan keduanya tidak ikut diuji | Keamanan | Dinilai di [keamanan.md](../keamanan.md) bagian 6 nomor 16, dan ditambahkan ke matriks akses di CI serta uji di produksi | Bersama baris ini | Selesai |
| E-4 | `/api/health` tidak ada di spesifikasi API | Integrasi | Ditambahkan. Uji pembandingnya sekarang mencakup semua alamat di `/api`, bukan hanya `/api/v1` | Bersama baris ini | Selesai |
| E-5 | `/api/v1/vitals` menjawab metrik yang salah dengan 400 dan membuang field asing, sedangkan rute lain menjawab 422 dan menolaknya | Fungsionalitas | Disamakan dengan rute lain | Bersama baris ini | Selesai |
| E-6 | Log container tidak dibatasi ukurannya, padahal bisa ditulis tanpa login | Keamanan | Paling banyak 100 MB per container, dan CI memeriksa susunannya | Bersama baris ini | Dipasang di rilis v1.0 |
