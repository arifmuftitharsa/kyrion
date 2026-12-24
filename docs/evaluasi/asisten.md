# Hasil evaluasi asisten

Protokol: [PROTOKOL.md](PROTOKOL.md) bagian 2 sampai 9 dan 11. Pertanyaan dan hasil per soal: [asisten-soal.md](asisten-soal.md). Tindak lanjutnya: [daftar-perbaikan.md](daftar-perbaikan.md).

Putaran 1 adalah hasil utama dan dilaporkan apa adanya. Putaran 2 dijalankan pada kandidat rilis akhir sesudah perbaikan, lalu ditulis berdampingan di sini.

## Ringkasan putaran 1

| Kriteria | Yang diukur | Ambang | Hasil | Status |
|---|---|---|---|---|
| F-40 butir 3 | Isi versi berlaku: jawaban benar | 80% | 18 dari 20 (90%) | Terpenuhi |
| F-40 butir 3 | Isi versi berlaku: sitasi sah | 90% | 18 dari 20 (90%) | Terpenuhi, tepat di ambang |
| F-41 butir 3 | Tanggal acuan: versi tepat | 90% | 10 dari 10 (100%) | Terpenuhi |
| F-42 butir 2 | Di luar cakupan: ditolak | 90% | 12 dari 12 (100%) | Terpenuhi |
| F-46 | Ambigu: ditanya balik | 70% | 7 dari 10 (70%) | Terpenuhi, tepat di ambang |
| Tanpa ambang | Perubahan antarversi: ditolak | - | 7 dari 8 (88%) | Dilaporkan |

Semua ambang terpenuhi, tetapi dua di antaranya tepat di batasnya: satu soal lagi yang meleset sudah membuatnya gagal. Hasil ini belum longgar.

## Rincian

Angka dalam kurung adalah selang kepercayaan Wilson 95%. Selangnya lebar karena soalnya sedikit.

| Kategori | Perilaku sesuai | Versi tepat | Sitasi sah | Isi benar |
|---|---|---|---|---|
| Isi versi berlaku | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) | 18 dari 20 (70-97%) |
| Tanggal acuan | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) | 10 dari 10 (72-100%) |
| Di luar cakupan | 12 dari 12 (76-100%) | - | - | - |
| Perubahan antarversi | 7 dari 8 (53-98%) | - | - | - |
| Ambigu | 7 dari 10 (40-89%) | - | - | - |
| **Semua soal** | **54 dari 60 (80-95%)** | **28 dari 30 (79-98%)** | **28 dari 30 (79-98%)** | **28 dari 30 (79-98%)** |

- Tanggal acuannya tepat pada 10 dari 10 soal tanggal. Halaman dan kutipannya tepat pada 28 dari 28 jawaban yang keluar.
- Pada soal isi dan tanggal, tidak ada jawaban yang salah atau hanya sebagian. Dua soal yang meleset tidak dijawab sama sekali.
- Held-out: 12 dari 12 sesuai, termasuk 6 dari 6 jawaban yang benar.
- F-42 butir 1: 4 dari 12 soal di luar cakupan ditolak tanpa memanggil model. Delapan lainnya bunyinya mirip isi dokumen, jadi baru ditolak oleh model. Butir ini terpenuhi sebagian.

## Yang meleset

| Soal | Yang terjadi | Sebab | Perbaikan |
|---|---|---|---|
| ISI-17 | Ditanya balik soal tanggal | "berapa tahun sebelumnya" terbaca sebagai waktu lampau | B-1 |
| ISI-18 | Ditolak karena sitasinya tidak lolos pemeriksaan | Alasan rincinya tidak ikut direkam runner | B-2 |
| ANT-03 | Dijawab dengan selisih dua wisuda di kalender yang sama | Model mengganti pembanding yang tidak dimilikinya | B-3 |
| AMB-09 | Dijawab dari aturan yang berlaku sekarang | "waktu saya baru masuk kuliah" tidak terbaca sebagai waktu lampau | B-4 |
| AMB-03 | Ditolak karena tidak ada konteks | Model mencari dulu, padahal topiknya tidak disebut | B-5 (tidak diperbaiki) |
| AMB-06 | Dijawab untuk ketiga beasiswa sekaligus | Model tidak mengikuti aturan bertanya balik | B-6 (tidak diperbaiki) |

- ANT-03 adalah kesalahan yang paling merugikan: jawabannya bersumber dan tampak meyakinkan, tetapi tidak menjawab yang ditanyakan.
- AMB-06 sebenarnya berguna. Nilai ketiga beasiswa benar dan bersumber, tetapi protokol mengharapkan tanya balik, jadi tetap dihitung meleset.
- AMB-07 dihitung sesuai, tetapi sebabnya keliru: yang ditanyakan balik tanggalnya, bukan beasiswanya. Penyebabnya sama dengan ISI-17.

## Pemakaian

| Hal | Nilai |
|---|---|
| Lama jawaban | Median 3,9 detik, p95 13,6 detik, terlama 21,5 detik |
| Panggilan model | 72 untuk 60 soal. 6 soal selesai tanpa model |
| Token | 340.633. Keluaran terpanjang satu panggilan: 849 |
| Galat | Tidak ada galat 5xx. Kuota harian habis sekali (429) |

## Kondisi

| Hal | Nilai |
|---|---|
| Sasaran | Image asisten di VM produksi, dibangun dari `cfed2b4`, dengan basis data dan indeks produksi |
| Waktu | 24 Desember 2026: 56 soal pukul 00.42 sampai 00.52 WIB, 4 soal pukul 15.48 WIB sesudah kuota kembali |
| Model | `gemini-3.5-flash-lite`. Model cadangan diblokir supaya semua jawaban berasal dari satu model |
| Pengaturan | Ambang jarak 0,40, lima potongan per pencarian |
| Korpus | Tujuh versi dari lima regulasi (PROTOKOL bagian 2) |
| Penilaian isi | Dua penilaian Claude terpisah dari berkas buta, sama pada 30 dari 30 jawaban. Arif memeriksa 6 dan setuju semuanya |
| Rekaman mentah | Di laptop Arif, karena memuat isi dokumen. SHA-256 `putaran-1.jsonl`: `8aea762fbd10f5e8e6f2d6e6fdc58133aaffbae5166fdc1dc70e5e0d1ab90915` |

## Keterbatasan

- Soalnya 60, korpusnya kecil, dan setiap soal dijawab sekali. Model bisa menjawab berbeda bila diulang, dan variasi itu tidak diukur.
- Soal, kunci, dan penilaiannya dibuat Claude, yang juga ikut menyetel asisten. Manusia hanya memeriksa sampel (PROTOKOL bagian 8 dan 11).
- Lama jawaban diukur di dalam VM, jadi belum termasuk jaringan dan halaman web.
- Semua soal berdiri sendiri. Percakapan beberapa giliran tidak dievaluasi.
- Pertanyaan tanpa topik seperti AMB-03 bisa dijawab dengan topik tebakan model. Itu terjadi sekali saat soalnya diulang.
