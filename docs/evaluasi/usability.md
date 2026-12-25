# Evaluasi Usability Kyrion

Status: **uji dengan responden dan kuesioner SUS tidak dijalankan**, atas keputusan Arif pada 25 Desember 2026. Jadi tidak ada skor SUS. Yang dilaporkan di bagian 6 adalah telaah tampilan dan satu percobaan bebas. Bagian 1 sampai 5 adalah rencana uji yang disusun 23 dan 24 Desember 2026, disimpan supaya bisa dijalankan kelak.
Sumber: Panduan Final Project bagian G dan slide PAW pekan 15.

## 1. Tujuan dan responden

Mengukur seberapa mudah Kyrion dipakai mahasiswa, dosen, atau staf Universitas Pertamina yang belum pernah memakainya.

- Target 5 sampai 8 responden [ASUMSI]. Panduan tidak menyebut jumlah minimal.
- Teman sekelas PAW dihitung sejawat dan dilaporkan terpisah.
- Percobaan bebas oleh satu mahasiswa pada 23 Desember 2026 tidak dihitung, karena tanpa tugas dan kuesioner yang sama. Temuannya tetap masuk daftar perbaikan.

## 2. Kondisi

- Kandidat rilis di https://kyrion.app. Tidak ada pemasangan versi baru selama hari pengujian, dan commit yang terpasang dicatat.
- Satu per satu lewat panggilan video dengan layar dibagikan, sekitar 15 menit per orang.
- Responden memakai perangkatnya sendiri. Diusahakan ada yang memakai HP dan ada yang memakai laptop.
- Kalimat pembuka dan kalimat tugas dibacakan sama untuk semua orang. Selama tugas, pengembang tidak membantu. Bantuan teknis, misalnya kode masuk tidak sampai, boleh diberikan dan dicatat.

## 3. Tugas

Batas tiap tugas 3 menit. Lewat dari itu dicatat tidak selesai.

| Tugas | Kalimat untuk responden | Dianggap selesai bila | Fitur |
|---|---|---|---|
| T1 | Masuk ke kyrion.app pakai email kampus kamu. | Halaman Regulations tampil | F-20 |
| T2 | Cari tahu Peraturan Akademik versi berapa yang berlaku sekarang, dan mulai berlaku kapan. | Menyebut versi 2025 dan 15 September 2025 | F-01, F-02 |
| T3 | IPS terakhir kamu 3,10. Cari tahu maksimal berapa SKS yang boleh kamu ambil. | Menyebut angka yang sama dengan Pasal 24 versi 2025 | F-40 |
| T4 | Kakak tingkatmu mau tahu aturan yang berlaku pada 1 Maret 2024. Cari tahu maksimal berapa SKS yang boleh diambil waktu itu kalau IPS-nya 3,30, dan dari Peraturan Akademik versi berapa. | Menyebut angka yang sama dengan Pasal 24 versi 2022, dan menyebut versi itu | F-41 |
| T5 | Tanpa bertanya ulang, temukan lagi jawaban dari tugas ketiga tadi. | Membuka percakapan lama itu dari riwayat di menu | F-43 |

## 4. Instrumen dan data

- Kuesioner: SUS versi Indonesia 10 butir, skala 1 sampai 5 (Sharfina dan Santoso, 2016, doi:10.1109/ICACSIS.2016.7872776), diisi segera sesudah tugas. Redaksi dan urutannya tidak diubah.
- Dicatat pengembang: perangkat, selesai atau tidak, waktu, layar tempat berhenti atau salah, kata yang salah dimengerti (termasuk nama menu berbahasa Inggris dan status versi), dan komentar.
- Responden diberi tahu tujuan uji dan menyetujuinya. Nama dan nomor telepon tidak dicatat; dipakai kode R1, R2, dan seterusnya. Mereka diberi tahu bahwa pertanyaan dikirim ke Gemini versi gratis dan bisa dibaca Admin.
- Data tidak direkayasa dan tidak dibuat AI.

## 5. Perhitungan dan penafsiran

Butir ganjil: jawaban dikurangi 1. Butir genap: 5 dikurangi jawaban. Jumlahnya dikali 2,5, menghasilkan 0 sampai 100 per responden. Skor bukan persentase.

Dilaporkan n, skor tiap responden, rerata, dan rentang, dengan sejawat terpisah. Rerata ditafsirkan dengan skala kata sifat Bangor, Kortum, dan Miller (2009). Dengan responden sebanyak ini hasilnya hanya indikasi, bukan kesimpulan tentang seluruh sivitas.

## 6. Hasil

### Telaah tampilan (24 Desember 2026)

- **Metode:** 36 tangkapan layar dan 204 pengukuran pada 34 keadaan halaman di 6 lebar layar, ditambah keluhan Arif sebagai pemakai. Dikerjakan pada tampilan lama, sebelum dirombak.
- **Hasil:** 10 temuan, semuanya sudah diperbaiki. Daftarnya di [daftar-perbaikan.md](daftar-perbaikan.md) bagian C.

| Yang diukur | Tampilan lama | Tampilan v1.0 |
|---|---|---|
| Isi yang keluar layar di HP | sampai 439 piksel | 0 |
| Sasaran klik di bawah 24 piksel di HP | 293 | 0, paling kecil 44 piksel |
| Tinggi bilah atas di HP | 217 piksel | 56 piksel |

Dua angka pertama tampilan v1.0 diperiksa uji otomatis pada semua halaman, di delapan lebar layar dan tiga mesin peramban (`apps/web/e2e/tampilan.spec.ts`).

### Percobaan bebas (23 Desember 2026)

Satu mahasiswa memakai Kyrion di produksi tanpa tugas, tanpa kuesioner, dan tanpa pencatatan waktu. Pertanyaannya ditolak dua kali, dan ia tidak tahu harus menulis apa. Sesudah itu pesan penolakan memuat contoh pertanyaan (A-5 di daftar perbaikan).

### Keterbatasan

- Tanpa responden dan SUS, kemudahan pakai menurut pengguna tidak terukur.
- Telaah tampilan hanya menemukan masalah yang bisa diukur atau dilihat pengembang, bukan kebingungan pengguna baru. Satu orang pada percobaan bebas tidak mewakili sivitas.
- Nama menu berbahasa Inggris dan arti status versi belum pernah diujikan ke pengguna.
