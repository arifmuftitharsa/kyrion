# Hasil evaluasi asisten

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 2 sampai 9 dan 11. Pertanyaan dan hasil per soal: [asisten-soal.md](asisten-soal.md). Tindak lanjutnya: [daftar-perbaikan.md](daftar-perbaikan.md).

Enam puluh soal yang sama dijalankan dua kali. Putaran 1 adalah hasil utama dan dilaporkan apa adanya. Putaran 2 dijalankan pada kandidat rilis akhir, sesudah empat temuan putaran 1 diperbaiki.

## Ringkasan

| Kriteria | Yang diukur | Ambang | Putaran 1 | Putaran 2 | Status |
|---|---|---|---|---|---|
| F-40 butir 3 | Isi versi berlaku: jawaban benar | 80% | 18 dari 20 (90%) | 20 dari 20 (100%) | Terpenuhi |
| F-40 butir 3 | Isi versi berlaku: sitasi sah | 90% | 18 dari 20 (90%) | 20 dari 20 (100%) | Terpenuhi |
| F-41 butir 3 | Tanggal acuan: versi tepat | 90% | 10 dari 10 (100%) | 9 dari 10 (90%) | Terpenuhi, tepat di ambang |
| F-42 butir 2 | Di luar cakupan: ditolak | 90% | 12 dari 12 (100%) | 12 dari 12 (100%) | Terpenuhi |
| F-46 | Ambigu: ditanya balik | 70% | 7 dari 10 (70%) | 8 dari 10 (80%) | Terpenuhi |
| Tanpa ambang | Perubahan antarversi: ditolak | - | 7 dari 8 (88%) | 8 dari 8 (100%) | Dilaporkan |
| Tanpa ambang | Semua soal: perilaku sesuai | - | 54 dari 60 (90%) | 57 dari 60 (95%) | Dilaporkan |

Semua ambang terpenuhi di kedua putaran, tetapi marginnya tipis: di setiap putaran ada kriteria yang tepat di ambang, sehingga satu soal lagi yang meleset sudah membuatnya gagal.

## Yang berubah di putaran 2

| Soal | Putaran 1 | Putaran 2 | Sebab |
|---|---|---|---|
| ISI-17 | Ditanya balik soal tanggal | Benar | Perbaikan B-1 |
| ISI-18 | Ditolak karena sitasinya tidak lolos pemeriksaan | Benar | Tidak ada perubahan khusus. Kegagalannya memang tidak menetap (B-2) |
| ANT-03 | Dijawab dengan selisih dua wisuda di kalender yang sama | Ditolak, sesuai | Perbaikan B-3 |
| AMB-09 | Dijawab dari aturan yang berlaku sekarang | Ditanya balik, sesuai | Perbaikan B-4 |
| TGL-09 | Benar | **Meleset**, ditanya balik | Model memilih bertanya. Tidak ada perbaikan yang ditujukan ke soal ini, jadi kemungkinan besar variasi model (B-7) |

AMB-07 sudah dihitung sesuai di putaran 1, tetapi sebabnya keliru: yang ditanyakan tanggalnya. Di putaran 2 yang ditanyakan beasiswanya, seperti seharusnya.

## Yang masih meleset di putaran 2

| Soal | Yang terjadi | Dampaknya bagi pengguna |
|---|---|---|
| TGL-09 | Tanggal acuannya tepat, tetapi asisten bertanya balik: Program Sarjana atau Pascasarjana? Kuncinya mengharapkan jadwal Program Sarjana | Perlu satu langkah lagi. Pertanyaannya memang cocok untuk dua program |
| AMB-03 | "itu berlaku buat semua angkatan?" ditolak karena tidak ada konteks, bukan ditanya balik | Harus menulis ulang pertanyaan yang lebih lengkap |
| AMB-06 | Mencari sampai batas langkah, lalu meminta pertanyaannya dipersempit. Di putaran 1 dijawab untuk ketiga beasiswa sekaligus | Harus menyebut nama beasiswanya sendiri, karena pilihannya tidak ditawarkan |

Tidak satu pun dari ketiganya memberi jawaban yang salah. AMB-03 dan AMB-06 sudah dicoba diperbaiki sebelum putaran 2 dan tidak berhasil (B-5 dan B-6).

## Rincian

Angka dalam kurung adalah selang kepercayaan Wilson 95%. Selangnya lebar karena soalnya sedikit.

### Putaran 2

| Kategori | Perilaku sesuai | Versi tepat | Sitasi sah | Isi benar |
|---|---|---|---|---|
| Isi versi berlaku | 20 dari 20 (84-100%) | 20 dari 20 (84-100%) | 20 dari 20 (84-100%) | 20 dari 20 (84-100%) |
| Tanggal acuan | 9 dari 10 (60-98%) | 9 dari 10 (60-98%) | 9 dari 10 (60-98%) | 9 dari 10 (60-98%) |
| Di luar cakupan | 12 dari 12 (76-100%) | - | - | - |
| Perubahan antarversi | 8 dari 8 (68-100%) | - | - | - |
| Ambigu | 8 dari 10 (49-94%) | - | - | - |
| **Semua soal** | **57 dari 60 (86-98%)** | **29 dari 30 (83-99%)** | **29 dari 30 (83-99%)** | **29 dari 30 (83-99%)** |

### Putaran 1

| Kategori | Perilaku sesuai | Versi tepat | Sitasi sah | Isi benar |
|---|---|---|---|---|
| Isi versi berlaku | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) |
| Tanggal acuan | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) |
| Di luar cakupan | 12 dari 12 (76-100%) | - | - | - |
| Perubahan antarversi | 7 dari 8 (53-98%) | - | - | - |
| Ambigu | 7 dari 10 (40-89%) | - | - | - |
| **Semua soal** | **54 dari 60 (80-95%)** | **28 dari 30 (79-98%)** | **28 dari 30 (79-98%)** | **28 dari 30 (79-98%)** |

Berlaku di kedua putaran:

- Tanggal acuannya tepat pada 10 dari 10 soal tanggal, dan halaman serta kutipannya tepat pada semua jawaban yang keluar.
- Tidak ada jawaban yang isinya salah atau hanya sebagian. Soal isi dan tanggal yang meleset tidak dijawab, bukan dijawab keliru.
- Held-out: 12 dari 12 sesuai, termasuk 6 dari 6 jawaban yang benar.
- F-42 butir 1 terpenuhi sebagian: 4 dari 12 soal di luar cakupan ditolak tanpa memanggil model. Delapan lainnya bunyinya mirip isi dokumen, jadi baru ditolak oleh model.

ANT-03 di putaran 1 adalah kesalahan yang paling merugikan: jawabannya bersumber dan tampak meyakinkan, tetapi tidak menjawab yang ditanyakan. Karena itu ia diperbaiki lebih dulu.

## Pemakaian

| Hal | Putaran 1 | Putaran 2 |
|---|---|---|
| Lama jawaban: median, p95, terlama | 3,9 detik, 13,6 detik, 21,5 detik | 3,2 detik, 9,6 detik, 18,2 detik |
| Panggilan model untuk 60 soal | 72 | 83 |
| Soal yang selesai tanpa model | 6 | 5 |
| Token | 340.633 | 450.585 |
| Galat | Tidak ada galat 5xx. Kuota harian habis sekali (429) | Tidak ada |

## Kondisi

| Hal | Putaran 1 | Putaran 2 |
|---|---|---|
| Image asisten di VM produksi | Dari `cfed2b4` | Dari `50d98a8` |
| Waktu, 24 Desember 2026 (WIB) | 56 soal pukul 00.42 sampai 00.52, 4 soal pukul 15.48 sesudah kuota kembali | Pukul 21.59 sampai 22.08 |
| SHA-256 rekaman mentah | `8aea762fbd10f5e8e6f2d6e6fdc58133aaffbae5166fdc1dc70e5e0d1ab90915` | `2fe80e7b5b23d98bf4a779276d2414ed0303d659fe0f15870af1843af326a69d` |

Sama di kedua putaran:

- **Soal dan korpus:** hash berkas soalnya sama dengan yang dibekukan (PROTOKOL bagian 9), dan korpusnya tujuh versi dari lima regulasi.
- **Model:** `gemini-3.5-flash-lite`. Model cadangan diblokir supaya semua jawaban berasal dari satu model. Ambang jarak 0,40, lima potongan per pencarian.
- **Penilaian isi:** dua penilaian Claude yang terpisah dari berkas buta, sama pada 30 dari 30 jawaban. Arif memeriksa 6 nilai per putaran dan setuju semuanya.
- **Rekaman mentah:** di laptop Arif, karena memuat isi dokumen.

## Keterbatasan

- Soalnya 60, korpusnya kecil, dan setiap soal dijawab sekali per putaran. TGL-09 menunjukkan bahwa soal yang sama bisa berbeda hasilnya, dan variasi itu tidak diukur.
- Soal, kunci, dan penilaiannya dibuat Claude, yang juga ikut menyetel asisten. Manusia hanya memeriksa sampel (PROTOKOL bagian 8 dan 11).
- Empat perbaikan sesudah putaran 1 dipilih dari soal yang meleset, jadi kenaikan di putaran 2 sebagian memang diharapkan. Ukuran yang lebih adil adalah held-out, yang hasilnya 12 dari 12 di kedua putaran.
- Lama jawaban diukur di dalam VM, jadi belum termasuk jaringan dan halaman web.
- Semua soal berdiri sendiri. Percakapan beberapa giliran tidak dievaluasi. Saat dicoba sekali, pertanyaan tentang percakapannya sendiri ("apa pertanyaan pertama saya") dijawab benar, tetapi disertai sumber pasal yang tidak berhubungan.
- Pertanyaan tanpa topik seperti AMB-03 bisa dijawab dengan topik tebakan model. Itu terjadi sekali saat soalnya diulang sebelum putaran 2.
