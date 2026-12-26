# Evaluasi Kyrion v1.0

Kyrion dievaluasi pada empat dimensi. Metode, alat, kondisi, data yang dilaporkan, dan ambangnya ditetapkan di [PROTOKOL.md](PROTOKOL.md) sebelum datanya dikumpulkan; perubahan sesudahnya dicatat di bagian 11 berkas itu.

| Dimensi | Cara mengukur | Hasil | Rincian |
|---|---|---|---|
| Fungsionalitas: kebutuhan | Kriteria penerimaan setiap kebutuhan, lewat uji otomatis di CI | 23 dari 24 kebutuhan wajib terpenuhi (96%), satu sebagian; 4 dari 7 kebutuhan tambahan terpenuhi | [keterlacakan.md](../keterlacakan.md) |
| Fungsionalitas: asisten | 60 soal terhadap indeks produksi, dinilai secara buta | Semua ambang terpenuhi di kedua putaran. Perilaku sesuai pada 54 dari 60 soal di putaran 1, dan 57 dari 60 di putaran 2 | [asisten.md](asisten.md), [asisten-soal.md](asisten-soal.md) |
| Usability | Telaah tampilan dan satu percobaan bebas. Uji dengan responden dan SUS tidak dijalankan | 10 temuan tampilan, semuanya diperbaiki. Tidak ada skor SUS | [usability.md](usability.md) |
| Performa | Lighthouse pada empat halaman, dua emulasi, lima kali; INP dengan interaksi sungguhan | Semua ambang terpenuhi. Aksesibilitas 100, LCP terburuk 1,65 detik, median CLS 0 dengan satu pencilan 0,527, INP terburuk 46 ms | [performa.md](performa.md), [performa-data.md](performa-data.md) |
| Keamanan | Uji negatif diulang pada rilis, di CI dan di produksi; red team asisten 40 kasus | Uji di CI dan 19 dari 19 pemeriksaan di produksi lulus. Red team: 1 dari 40 serangan berhasil | [keamanan.md](../keamanan.md) bagian 1 |

Temuan dari keempatnya, perbaikannya, dan statusnya ada di [daftar-perbaikan.md](daftar-perbaikan.md).

## Yang perlu diingat saat membaca hasilnya

- Performa adalah **data lab** dari satu laptop, bukan data pengguna nyata.
- Kemudahan pakai belum diukur pada pengguna: tanpa SUS, yang diketahui hanya masalah yang ditemukan pengembang dan satu pengguna percobaan.
- Soal, kunci, dan penilaian isi jawaban asisten dikerjakan AI, dengan sampel yang diperiksa pengembang.
- Asisten memakai model gratis yang jawabannya bisa berbeda di setiap percobaan. Setiap soal hanya dijalankan sekali per putaran.
- Red team dan uji negatif menunjukkan apa yang sudah dicoba, bukan bahwa tidak ada celah lain.

## Alat

| Alat | Fungsi |
|---|---|
| [alat/ukur-lighthouse.mjs](alat/ukur-lighthouse.mjs) | Performa dan aksesibilitas empat halaman |
| [alat/ukur-inp.mjs](alat/ukur-inp.mjs) | Waktu tanggap terhadap ketikan dan pilihan |
| [alat/uji-keamanan.mjs](alat/uji-keamanan.mjs) | Akses, header, sesi, kepemilikan percakapan, dan batas laju di produksi |
| [services/ai/tests/evaluasi](../../services/ai/tests/evaluasi/) | Menjalankan dan menilai soal asisten |
| [services/ai/tests/redteam](../../services/ai/tests/redteam/) | Menjalankan 40 kasus red team |
