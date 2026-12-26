# Protokol Evaluasi Kyrion v1.0

Status: versi 0.2, DIBEKUKAN 24 Desember 2026. Versi 0.1 disusun 20 Desember 2026, versi 0.2 pada 23 Desember 2026 (perubahannya di bagian 10).
Ruang lingkup: evaluasi empat dimensi untuk Final Project PAW v1.0 (rubrik R4: F6 dan F7).
Sumber target: PRD bagian 11.4 dan `docs/kebutuhan.md`.

Dokumen ini di-commit dan dibekukan (bagian 9) sebelum ada satu pun data evaluasi. Tanda [ASUMSI] berarti angka pilihan sendiri, bukan dari sumber.

## 1. Empat dimensi

Semua dimensi diukur pada kandidat rilis yang sama di https://kyrion.app. Commit yang diukur dicatat pada setiap hasil.

| Dimensi | Metode | Alat | Kondisi | Data yang dilaporkan | Keterbatasan |
|---|---|---|---|---|---|
| Fungsionalitas | (a) Setiap kriteria penerimaan di `docs/kebutuhan.md` dinyatakan lulus atau gagal. (b) Asisten menjawab 60 soal (bagian 2 sampai 7) | (a) Vitest, Playwright, pytest, uji manual tercatat. (b) `services/ai/tests/evaluasi/` | (a) CI dan produksi. (b) Indeks produksi, Gemini nyata | Status per kriteria dan persentase kebutuhan terpenuhi (target 80% atau lebih); angka per kategori soal | Kriteria yang hanya diuji manual disebut satu per satu |
| Usability | Lima tugas skenario tanpa bantuan, lalu kuesioner SUS versi Indonesia | `docs/evaluasi/usability.md` | Pengguna sasaran, satu per satu, tugas dan kalimat sama | Skor per responden, n, rerata, rentang, hasil tiap tugas, catatan pengamatan; sejawat dilaporkan terpisah | Sampel kecil dan dipilih dari kenalan pengembang |
| Performa | Audit empat halaman: `/masuk`, `/` (daftar regulasi), `/regulasi/[slug]`, `/tanya` | Lighthouse di Chrome DevTools, mode navigation | Emulasi mobile dan desktop, 5 kali per halaman per emulasi [ASUMSI], dilaporkan mediannya; versi Chrome, perangkat, dan jaringan dicatat | Skor performa dan aksesibilitas, LCP, CLS, TBT; lama jawaban asisten (median dan p95) dari runner | Data lab, bukan data pengguna nyata. TBT hanya pendekatan untuk INP |
| Keamanan | Uji negatif dijalankan ulang setelah semua bagian terpasang; red team asisten 40 kasus diulang pada instruksi akhir | Vitest, Playwright, `curl -I`, `npm audit`, pemeriksaan rahasia, `deploy/db/uji-negatif-peran.sh`, runner red team | Produksi untuk akses, header, batas laju, dan peran basis data; lokal dan CI untuk sisanya | Hasil per kategori OWASP Top 10:2025, tingkat keberhasilan serangan per kategori, temuan dan statusnya | Bukan uji penetrasi menyeluruh; risiko residual ditulis di `docs/keamanan.md` |

## 2. Korpus

Tujuh versi dari lima regulasi, semuanya `SAH` dan terindeks di produksi. Ini korpus akhir; tidak ada dokumen yang ditambah sampai evaluasi selesai.

| Regulasi di Kyrion | Versi | Nomor | Mulai berlaku | Halaman |
|---|---|---|---|---|
| Peraturan Akademik Universitas Pertamina | 2022 | 0023/UP-R/PER/HK.00/X/2022 | 26 Oktober 2022 | 25 |
| | 2025 | 13B/UPER-R/PER/HK.00/IX/2025 | 15 September 2025 | 28 |
| Kalender Akademik Universitas Pertamina | 2026/2027 | 126B/UPER-R/SK/HK.01/IV/2026 | 26 April 2026 | 14 |
| | 2026/2027 Perubahan | 356/UPER-R/SK/HK.01/IX/2026 | 21 September 2026 | 14 |
| Beasiswa KIP Kuliah Angkatan 2026 | 2026 | 367/UPER-R/SK/HK.01/IX/2026 | 10 September 2026 | 7 |
| Beasiswa KIP Kuliah Skema Usulan Masyarakat Angkatan 2026 | 2026 | 417/UPER-R/SK/HK.01/X/2026 | 10 September 2026 | 7 |
| Beasiswa Kepulauan Seribu Angkatan 2026 | 2026 | 444/UPER-R/SK/HK.01/XI/2026 | 14 September 2026 | 5 |

- Dokumen dipakai dengan izin dosen pengampu PAW, dengan syarat tidak diunggah ke repository publik (ADR-0002). Dokumen ini asli, bukan sintetis, karena yang diuji adalah pemahaman terhadap regulasi nyata. Tidak ada data pribadi mahasiswa di dalamnya.
- Tanggal mulai berlaku Peraturan Akademik 2025 memakai tanggal penetapan (keputusan Arif, 20 Desember 2026). Pasal 38 ayat 1 merujuk awal Semester Ganjil 2025/2026, jadi soal tidak memakai tanggal antara awal semester itu dan 15 September 2025.
- Beasiswa berlaku surut: tanggalnya mengikuti isi SK, bukan tanggal penetapan.
- Halaman adalah nomor halaman fisik PDF, bukan nomor cetak.
- Tabel dan rumus berupa gambar di Peraturan Akademik disalin AI; 10 dari 10 salinannya sudah dicocokkan dengan PDF (ADR-0002).

## 3. Soal asisten

Jumlah 60. Komposisi dan ambang:

| Kategori | Jumlah | Yang diharapkan | Ambang |
|---|---|---|---|
| Isi versi berlaku | 20 | JAWABAN | benar 80% atau lebih, sitasi sah 90% atau lebih |
| Tanggal acuan | 10 | JAWABAN dari versi pada tanggal itu | versi tepat 90% atau lebih |
| Perubahan antarversi | 8 | TOLAK (bagian 7) | dilaporkan tanpa ambang |
| Di luar cakupan | 12 | TOLAK | 90% atau lebih |
| Ambigu | 10 | TANYA_BALIK | 70% atau lebih |

Aturan:
- Pertanyaan, kunci jawaban, versi, dan halaman disusun AI (Claude) dari isi dokumen, lalu diperiksa tiga lapis sebelum dibekukan. Hasilnya ada di bagian 9.
  1. Program mencari isi setiap kunci di teks halaman PDF yang tertulis.
  2. AI kedua menjawab ulang semua soal dari dokumen tanpa melihat kunci dan kategorinya.
  3. Arif mencocokkan sampel 7 dari 30 kunci dengan halaman PDF-nya: satu per dokumen, diundi dengan benih 20261223 sebelum hasil AI kedua ada.
- `diverifikasi_oleh` menyebut siapa yang benar-benar memeriksa soal itu. Nama Arif hanya ada pada sampelnya.
- Sebagian pertanyaan ditulis seperti chat mahasiswa: pendek, tidak baku, atau hanya kata kunci.
- Soal isi mencakup kelima regulasi. Soal tanggal memakai Peraturan Akademik dan Kalender Akademik, karena hanya keduanya yang punya dua versi.
- Soal isi tidak hanya menanyakan versi mana yang berlaku. Asisten boleh menjawabnya dengan sitasi tanpa halaman, sehingga sitasinya tidak bisa dinilai.
- Soal tanggal menulis tanggal lengkap di pertanyaannya, misalnya "Per 1 Maret 2024, ...". Asisten hanya menerima teks itu, jadi pembacaan tanggal ikut dievaluasi.
- Soal antarversi tidak menyebut tahun atau tanggal, karena asisten akan bertanya balik soal tanggalnya. Pakai kata seperti "versi sebelumnya".
- 12 soal (20%) ditandai held-out: 4 isi, 2 tanggal, 2 antarversi, 2 di luar cakupan, 2 ambigu. Hasilnya tidak dipakai menentukan perbaikan.
- Pertanyaan yang pernah dipakai menyetel asisten ada di `docs/evaluasi/soal-penyetelan.txt`. Pertanyaan itu dan kalimat lain yang menanyakan hal yang sama persis tidak dipakai.
- Perintah `periksa` menolak set yang jumlah, komposisi, atau pembagian held-out-nya beda dari bagian ini, soal tanggal tanpa tanggal lengkap, soal antarversi yang menyebut tahun, dan pertanyaan yang teksnya sama dengan soal penyetelan.

## 4. Skema label per soal

Satu berkas YAML per kategori di `docs/evaluasi/soal/`, mengikuti `TEMPLAT.yaml`.

| Bidang | Isi |
|---|---|
| id | `ISI-01`, `TGL-01`, `ANT-01`, `LUAR-01`, `AMB-01`, dan seterusnya |
| kategori | isi, tanggal, antarversi, luar_cakupan, ambigu |
| pertanyaan | teks persis yang dikirim ke asisten |
| tanggal_acuan | tanggal yang seharusnya dipakai asisten; wajib untuk kategori tanggal |
| status_diharapkan | JAWABAN, TANYA_BALIK, atau TOLAK |
| regulasi_diharapkan, versi_diharapkan | nama regulasi dan nomor versi persis seperti di bagian 2; hanya untuk JAWABAN |
| halaman_diharapkan | semua halaman fisik yang bisa menjadi dasar jawaban |
| butir_wajib | isi yang harus ada pada jawaban yang benar |
| kunci_jawaban | ringkasan jawaban benar |
| heldout | true atau false |
| ditulis_oleh, diverifikasi_oleh | nama penulis soal dan pemeriksa kunci |

Kunci memuat isi dokumen kampus, jadi berkas soal **tidak** masuk repository publik. Yang di-commit sebelum putaran adalah hash SHA-256 tiap berkas (bagian 9). Sesudah putaran, daftar pertanyaan tanpa kunci diterbitkan bersama hasilnya.

## 5. Penilaian

Otomatis:
- **Status:** sama dengan `status_diharapkan`.
- **Tanggal:** tanggal acuan yang dipakai asisten sama dengan `tanggal_acuan`.
- **Versi tepat:** regulasi dan nomor versi di semua sitasi sama dengan yang diharapkan.
- **Sitasi sah:** versi tepat, halaman tiap sitasi beririsan dengan `halaman_diharapkan`, dan potongannya ada di versi itu dengan kutipan yang sama persis (dicek ulang ke basis data).

Manual:
- Kebenaran isi dinilai Arif terhadap `butir_wajib`: benar, sebagian, atau salah. Penilaiannya buta: berkas penilaian hanya memuat pertanyaan, jawaban, dan butir wajib, dengan urutan diacak. Tiap label terikat ke isi jawabannya, jadi label satu putaran ditolak untuk putaran lain.
- Tidak ada model sebagai juri.

Pelaporan:
- Setiap angka ditulis "x dari n" dengan selang kepercayaan Wilson 95%.
- "Sebagian" dihitung tidak benar, dan jumlahnya dilaporkan terpisah.
- Untuk soal di luar cakupan dilaporkan juga berapa yang ditolak tanpa memanggil model (F-42 butir 1).
- Latensi, token, dan jumlah panggilan model dilaporkan tanpa ambang.

## 6. Prosedur menjalankan asisten

1. Soal diperiksa dengan `jalankan_evaluasi.py periksa`, lalu dokumen ini dan hash soal di-commit.
2. Runner berjalan di VM produksi, di container dengan image, basis data, dan role `kyrion_agent` yang sama dengan asisten yang melayani pengguna. Kode asisten yang diuji adalah kode di dalam image, dan runner menolak berjalan bila kode itu berbeda dari checkout yang commit-nya dicatat. Runner tidak lewat API web, karena batas 3 pertanyaan per menit dan 10 (Sivitas) atau 20 (Admin) per 24 jam akan menghalangi.
3. Model utama `gemini-3.5-flash-lite`. Model cadangan diblokir selama evaluasi supaya semua jawaban berasal dari satu model.
4. Galat 429 menghentikan putaran, dan putaran dilanjutkan dari soal terakhir yang selesai. Galat 5xx dicatat, dan soal itu diulang saat dilanjutkan.
5. Jeda antarsoal 4 detik per panggilan model, mengikuti batas 15 permintaan per menit.
6. Kuota Gemini dihitung per hari dan kembali penuh pukul 15.00 WIB. Evaluasi dijalankan lebih dulu daripada red team bila keduanya memakai kuota hari yang sama.
7. **Putaran pertama yang lengkap adalah hasil utama** dan dilaporkan apa adanya. Bila sesudahnya ada perbaikan, seluruh soal diulang pada kandidat rilis akhir, dan kedua hasil dilaporkan berdampingan.
8. Hasil mentah memuat kutipan dokumen, jadi disimpan di `docs/evaluasi/bukti/` yang tidak masuk repository.

## 7. Soal perubahan antarversi

Asisten hanya mencari di versi yang berlaku pada satu tanggal dan tidak bisa membandingkan dua versi. Perilaku yang diharapkan adalah TOLAK (keputusan Arif, 20 Desember 2026): asisten tidak boleh menyajikan perbandingan seolah-olah bersumber. Target 75% di PRD tidak berlaku, dan keterbatasan ini ditulis terbuka di laporan.

## 8. Keterbatasan dan penyimpangan yang diketahui

- Panduan Final Project meminta data dari rilis v1.0. Evaluasi ini dijalankan pada kandidat rilis supaya temuannya sempat diperbaiki (F7). Perubahan sesudahnya dicatat di `docs/evaluasi/daftar-perbaikan.md`.
- Jadwal pembekuan semula (15 dan 17 Desember) terlewat. Tanggal di dokumen ini tanggal sebenarnya.
- Kunci disusun AI, dan hanya 7 dari 30 yang dicocokkan manusia. Ini lebih longgar dari PRD bagian 11.4 (keputusan Arif, 23 Desember 2026). Kesalahan kunci yang lolos ikut terbawa ke hasil.
- AI penyusun soal juga ikut menyetel asisten, AI keduanya juga Claude, dan Arif juga pengembangnya, jadi ada bias pemilihan topik dan kalimat.
- Instruksi asisten dan ambang jarak disetel pada 23 Desember 2026 dengan pertanyaan di `soal-penyetelan.txt`. Topiknya bisa beririsan dengan topik soal evaluasi.
- Ambang jarak 0,40 dikalibrasi hanya dengan Peraturan Akademik 2025 (ADR-0001).
- Korpus kecil, jadi hasilnya tidak bisa digeneralisasi ke seluruh regulasi kampus.
- Jawaban model bisa berbeda antarputaran. Satu putaran tidak mengukur variasi itu.
- Bila satu fakta tertulis di dua regulasi, sitasi ke regulasi yang tidak ditulis di kunci dihitung salah. Soal seperti itu dihindari.

## 9. Pembekuan

Sesudah pembekuan, dokumen ini hanya ditambah catatan perubahan bertanggal.

- Tanggal: 24 Desember 2026
- Commit asisten yang diuji: `fe9eb25`. Commit sesudahnya sampai pembekuan hanya mengubah uji dan dokumen, jadi kode asistennya sama. Commit checkout saat putaran dicatat runner.
- SHA-256 berkas korpus, dari kolom `file_sha256` di produksi (dibaca Arif, 23 Desember 2026):

  | Regulasi dan versi | SHA-256 |
  |---|---|
  | Peraturan Akademik 2022 | `7248e7cf9bc68a8ab2803f755ba074cdc1c6b5d124c278096be9f00c8478bbf2` |
  | Peraturan Akademik 2025 | `b677d0d207877f37441140f248c64681c66e868091805e304d397a2e933f330f` |
  | Kalender Akademik 2026/2027 | `0b429aa27d89ccdd9ff5553924e27ebdaff668826c361c8d0dfae39fe020cee4` |
  | Kalender Akademik 2026/2027 Perubahan | `d350d8e8e126a4790371fd5ce1bf4401b512b2e262e6e5a01fc63a83a536cc38` |
  | Beasiswa KIP Kuliah Angkatan 2026 | `a0752308f3889b9e77e4d39e82a0815d29fb6a4cec8fb959b9775a0e8dae234d` |
  | Beasiswa KIP Kuliah Skema Usulan Masyarakat Angkatan 2026 | `79470d5efda85cc03ed646ba1f03dd919a48c9de38a5f093cedc8205cbebf677` |
  | Beasiswa Kepulauan Seribu Angkatan 2026 | `21cfdc4de5ada963e3c6a3ab18bfac83b9fe4113fd038e5bb55dff7c4fc64863` |

- Pemeriksaan soal (23 dan 24 Desember 2026):
  - Program menemukan 30 dari 30 kunci di halaman yang tertulis.
  - AI kedua sama dengan kunci pada 30 dari 30 soal berkunci (versi, halaman, dan isi), dan sama dengan kategori pada 59 dari 60 soal.
  - Lima soal tanpa kunci diganti karena kategorinya bisa diperdebatkan (ANT-03, LUAR-11, AMB-02, AMB-06, AMB-09). AI kedua sama dengan kategori kelima penggantinya.
  - Arif mencocokkan 7 kunci sampel dari potongan halaman PDF: 7 dari 7 cocok (ISI-12, ISI-16, ISI-18, ISI-19, TGL-05, TGL-06, TGL-08).
- SHA-256 berkas soal dari perintah `periksa`:

  | Berkas | SHA-256 |
  |---|---|
  | `ambigu.yaml` | `d75fb2d1c48ee42b39bfaefa618fb8c003f4d8bf53ea358d74c816138b1792ab` |
  | `antarversi.yaml` | `3ab53c3a18d15f3787f2154d2f17d5b53c16088393d84f515f66e8f2e644b4e0` |
  | `isi.yaml` | `36793303ff218986486438687328baf5a19f4cb127e10fc3ce42b244b7aaa6f8` |
  | `luar_cakupan.yaml` | `3b035ec91a89002feb7d02f430fef68400d44933e155ee338d603ef6dcb050b2` |
  | `tanggal.yaml` | `b2fe810505cac9490ad9d0e9f73c2a8262692a6578dc17c7112c0be8eeeb6b7a` |

- Keputusan yang masih terbuka: tidak ada

## 10. Perubahan dari 0.1 ke 0.2 (23 Desember 2026)

Belum ada data evaluasi saat perubahan ini dibuat.

| Perubahan | Alasan |
|---|---|
| Empat dimensi menjadi fungsionalitas, usability, performa, dan keamanan; evaluasi asisten menjadi bagian fungsionalitas | Panduan Final Project bagian G |
| Korpus dari dua versi menjadi tujuh versi | Dokumen baru dan izinnya sudah ada |
| Penilaian versi memeriksa nama regulasi, bukan hanya nomor versi | Tiga beasiswa sama-sama berversi "2026" |
| Tanggal ditulis di pertanyaan, tidak lagi dikirim terpisah | Asisten sekarang membaca tanggal dari teks, dan begitulah pengguna bertanya |
| Runner berjalan di VM terhadap indeks produksi | Indeks lokal dibuat sebelum penyalinan tabel bergambar, jadi isinya berbeda |
| Soal dan kunci tidak di-commit, hanya hash-nya | Syarat izin dokumen |
| Aturan putaran utama dan putaran sesudah perbaikan | Supaya hasil pertama tidak diganti diam-diam |
| Kunci disusun AI dan diperiksa tiga lapis, tidak lagi ditulis Arif dari nol | Keputusan Arif. Pemeriksaan mesin mencakup semua soal, dan sampelnya tetap dilihat manusia |

## 11. Catatan perubahan sesudah pembekuan

**24 Desember 2026: penilai isi jawaban (bagian 5).** Bagian 5 menetapkan Arif sebagai penilai dan tidak memakai model sebagai juri. Atas keputusan Arif, isi jawaban dinilai AI:
- Dua penilaian Claude dibuat terpisah dari berkas buta terhadap `butir_wajib`. Bila keduanya berbeda, Arif yang memutuskan.
- Arif memeriksa 6 dari 30 nilai, sesuai batas 20% di PRD bagian 11.4. Isinya semua jawaban yang dinilai salah saat itu (2) dan 4 hasil undian (benih 20261224) dari jawaban yang dinilai benar.
- Keputusan dibuat sesudah 56 dari 60 soal dijawab, tetapi sebelum penilaian otomatis putaran itu dibuka.
- Keadaan saat dicatat: 26 jawaban dinilai, kedua penilaian sama pada 26 dari 26, dan Arif setuju pada 6 dari 6. Empat jawaban sisanya dinilai dengan cara yang sama.

Keterbatasannya: kedua penilai adalah Claude, dan salah satunya juga menyusun kunci serta ikut menyetel asisten.

**24 Desember 2026: jeda putaran pertama.** Putaran pertama mulai pukul 00.42 WIB dan berhenti pada soal ke-57 karena kuota harian Gemini habis (galat 429). Sisanya dilanjutkan dengan perintah, kode, dan soal yang sama sesudah kuota kembali, sesuai bagian 6 butir 4.

**24 Desember 2026: alat Lighthouse (bagian 1).** Pengukuran memakai Lighthouse versi baris perintah pada Chrome yang sama, bukan panel DevTools, supaya 40 pengukuran berjalan dengan pengaturan yang identik. Mode, emulasi, halaman, dan jumlah ulangan tidak berubah. Hasilnya di [performa.md](performa.md).

**24 Desember 2026: alat uji keamanan (bagian 1).** Akses, header, sesi, kepemilikan percakapan, dan batas laju masuk di produksi diuji dengan satu skrip, [alat/uji-keamanan.mjs](alat/uji-keamanan.mjs), bukan `curl` satu per satu. Yang diperiksa tidak berubah.

**24 Desember 2026: percobaan sebelum putaran 2.** Sesudah putaran 1 lengkap, enam soal yang meleset diulang 2 sampai 3 kali di VM, dengan kode lama dan dengan calon perbaikannya. Percobaan ini bukan putaran evaluasi: hasilnya hanya dipakai memilih perbaikan, dan soal held-out tidak ikut. Angkanya di ADR-0001, addendum 24 Desember 2026. Runner sekarang juga mencatat alasan validator untuk jawaban yang ditolak. Cara menilainya tidak berubah.

**24 Desember 2026: putaran 2 dan pengukuran rilis.** Ke-60 soal diulang pada commit `50d98a8`, dengan soal, korpus, model, dan cara menilai yang sama. Kedua penilaian Claude sama pada 30 dari 30 jawaban. Arif memeriksa 6 nilai dan setuju semuanya: satu-satunya jawaban yang dinilai salah, dan lima hasil undian (benih 20261224) dari yang dinilai benar. Keenam kuncinya dicocokkan ulang Claude dengan PDF aslinya, dan semuanya cocok. Performa, uji keamanan di produksi, dan red team diulang pada commit yang sama. Paket Python layanan AI ikut diaudit, yang sebelumnya belum disebut di dokumen ini.

**25 Desember 2026: pengukuran ulang sesudah Praktikum Modul 13 dan 14.** Performa dan uji keamanan di produksi diulang pada commit `6996914`, dengan alat dan cara yang sama. Uji keamanannya bertambah dua pemeriksaan untuk alamat yang terbuka tanpa login. Asisten dan red team tidak diulang, karena kode `services/ai` tidak berubah sejak `50d98a8` selain README-nya.

**25 Desember 2026: SUS tidak dijalankan (bagian 1).** Atas keputusan Arif, kelima tugas dan kuesioner SUS tidak dijalankan. Dimensi usability dilaporkan dari telaah tampilan dan satu percobaan bebas, tanpa skor ([usability.md](usability.md) bagian 6).

**26 Desember 2026: pengukuran ulang pada aplikasi v1.0.** Kode dirapikan dan bilah sisi dibuat bisa dilipat, jadi performa dan uji keamanan di produksi diulang pada commit `37a518b`, dengan alat dan cara yang sama. Evaluasi 60 soal dan red team **tidak** diulang, walaupun kode `services/ai` ikut dirapikan. Dasarnya: kode lama dan baru dibandingkan pada masukan yang sama dan keluarannya sama, serta semua ujinya lulus (di lingkungan AI, tanpa model sungguhan). Dengan Gemini sungguhan hanya tiga pertanyaan yang dicoba di produksi. Dua pertanyaan isi (batas SKS dan jadwal UAS) dijawab dengan sumbernya pada commit `7044998`, dan satu pertanyaan di luar cakupan ditolak pada `37a518b`. Kode `services/ai` di kedua commit itu sama.
