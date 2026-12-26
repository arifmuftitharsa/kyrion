# ADR-0002: Model LLM dan embedding (Gemini API free tier)

- Status: Diterima (sementara; diuji ulang pada set evaluasi v1.0)
- Tanggal: 2026-12-10
- Terkait: docs/kebutuhan.md: F-40 (Menjawab pertanyaan isi, versi, dan perubahan dengan sitasi), F-41 (Inferensi versi berlaku), F-42 (Menolak bila tidak ada konteks), F-45 (Pembatasan laju dan biaya), F-46 (Tanya balik untuk pertanyaan ambigu), N-05 (Rahasia), N-06 (Privasi; ke layanan model hanya dikirim pertanyaan dan potongan dokumen, tanpa identitas pengguna), N-11 (Ketersediaan; fitur inti tetap berjalan saat layanan asisten mati). Framework: [ADR-0001](0001-framework-agen-adk.md).

## Konteks

Asisten Kyrion memanggil model untuk memilih tool, menyusun jawaban terstruktur, dan (nanti) membuat embedding
potongan dokumen. Kyrion berjalan tanpa dana model berbayar dan tanpa GPU di VM deployment. Spike di
`services/ai/spike/` menguji dua model lewat Gemini API dengan kunci API AI Studio (free tier).

## Keputusan

- Model utama: `gemini-3.5-flash-lite`. Model cadangan: `gemini-3.1-flash-lite` (kuota terpisah per model).
- Layanan: Gemini API free tier (AI Studio). Embedding: `gemini-embedding-2` sebagai pilihan awal berdasarkan
  pertimbangan (satu vendor dengan model LLM), bukan hasil uji: belum diuji di spike.
- Batas free tier yang dipakai: 15 RPM, 250K TPM, 500 RPD per model, tercatat di halaman rate limit AI Studio
  proyek kyrion, 6 Des 2026. Batas embedding belum tercatat. Bukti uji: pesan 429 di
  `bukti-kriteria2-gemini-3.5-flash-lite-B-run1-429.txt` memuat `limit: 15` untuk `gemini-3.5-flash-lite`
  (metrik `generate_content_free_tier_requests`, per model per menit).
- Status diterima sementara: diuji ulang pada set evaluasi (60 soal) sebelum v1.0.

## Alternatif yang dipertimbangkan

| Alternatif | Alasan ditolak | Jenis |
|---|---|---|
| Model Flash non-Lite | Batas free tier di halaman rate limit AI Studio (6 Des 2026): 5 RPM dan 20 RPD. Terlalu kecil untuk beberapa permintaan model per pertanyaan (belum diukur). Tidak diuji di spike. | Pertimbangan |
| Gemma 4 | Batas 16K TPM menurut halaman rate limit yang sama; tidak diuji di spike. | Pertimbangan |
| Live API | Antarmuka berbeda (bidirectional streaming) dari alur tanya-jawab per giliran yang diuji. | Pertimbangan |
| LLM lokal | Tidak tersedia di VM tanpa GPU. | Pertimbangan |

Kedua model terpilih memang diuji di kriteria 1; hanya model utama yang diuji di kriteria 2.

## Konsekuensi

Positif:
- Tanpa biaya; dua model dengan kuota terpisah memberi cadangan.
- Tool calling native Gemini berjalan di ADK tanpa LiteLlm (kriteria 1).

Negatif dan batasan:
- **Privasi:** free tier memakai konten untuk perbaikan produk Google. Korpus hanya dokumen publik atau sintetis,
  dan antarmuka `/tanya` wajib menampilkan peringatan agar pengguna tidak memasukkan data pribadi. Ke layanan
  model hanya dikirim pertanyaan dan potongan dokumen, tanpa identitas pengguna (N-06).
- **Kuota:** satu pertanyaan memakai beberapa permintaan model. Pada run2 mode A jumlah panggilan tool per
  pertanyaan adalah 4, 4, 1, dan 5 (termasuk `set_model_response`); jumlah permintaan model per pertanyaan belum
  diukur langsung. Perlu jeda antarpermintaan dan antrean. Run1 mode B menunjukkan 4 dari 4 pertanyaan gagal
  429 saat dijalankan berurutan tanpa jeda; run2 memakai jeda 20 detik (`KYRION_JEDA_DETIK`) dan satu
  pengulangan setelah `retryDelay`.
- **429 ke pengguna:** bila masih gagal setelah satu pengulangan, antarmuka menampilkan
  "asisten sedang tidak tersedia" (di spike: "Asisten sedang tidak tersedia (batas kuota).").
  Fitur inti tetap berjalan (N-11).
- Batas 500 RPD per model membatasi ukuran satu putaran evaluasi 60 soal; jumlah permintaan per soal perlu
  diukur sebelum menjadwalkan putaran penuh.

Dampak ke mata kuliah lain:
- **KKS:** pengiriman konten ke layanan pihak ketiga (free tier memakai konten untuk perbaikan produk) masuk
  inventaris aset dan penilaian risiko; korpus dibatasi dokumen publik atau sintetis.
- **Kriptografi:** tidak ada dampak langsung; kunci API model termasuk rahasia dan mengikuti aturan N-05.

## Bukti

Berkas di [`services/ai/spike/` pada commit `0b646b5`](https://github.com/arifmuftitharsa/kyrion/tree/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/services/ai/spike); commit pada branch `spike/adk`. Folder itu dihapus dari `main` pada 26 Desember 2026 karena hanya berisi kode percobaan.

| Bukti | Berkas | Commit |
|---|---|---|
| Kriteria 1: kedua model memanggil `kyrion_get_effective_version` lalu `kyrion_search_chunks` dengan `version_id` benar (`peraturan-akademik-2025`) pada pertanyaan 1; pada pertanyaan 2 keduanya menjawab versi `peraturan-akademik-2024` dari tool versi dengan `as_of` 2025-01-01; pertanyaan 3 (di luar cakupan) dijawab penolakan | `bukti-gemini-3.5-flash-lite.txt`, `bukti-gemini-3.1-flash-lite.txt` | `de4c27a`, UTF-8 di `8f8894a` |
| Kriteria 2 run1: mode B terkena 429 (limit 15 per menit) pada 4 dari 4 pertanyaan | `bukti-kriteria2-gemini-3.5-flash-lite-B-run1-429.txt` | diganti nama di `cf34564` |
| Kriteria 2 run2: jeda 20 detik, router versi, mode A lulus validator 4 dari 4 | `bukti-kriteria2-gemini-3.5-flash-lite-A.txt` | `cf34564` (kode), `c49ee15` (bukti) |

Catatan dari bukti kriteria 1: pada pertanyaan 3 model `gemini-3.1-flash-lite` memanggil tool versi dengan slug
tebakan (`undang-undang-dasar-negara-republik-indonesia-tahun-1945`) sebelum menolak, sedangkan
`gemini-3.5-flash-lite` menolak tanpa memanggil tool. Pada pertanyaan 1 `gemini-3.5-flash-lite` menulis
"6 Desember 2025" padahal tanggal acuan adalah 2026-12-06; angka SKS dan pasalnya benar.

## Ditunda / pertanyaan terbuka

- Batas kuota embedding `gemini-embedding-2` belum tercatat.
- Dimensi vektor dan kualitas retrieval `gemini-embedding-2` untuk teks bahasa Indonesia; diuji di paket indexer.
- `gemini-3.1-flash-lite` belum diuji untuk kriteria 2 (jawaban terstruktur dan validator).
- Angka 250K TPM dan 500 RPD, serta batas model alternatif, berasal dari halaman rate limit AI Studio dan belum
  dibuktikan oleh uji di spike (bukti uji hanya memuat batas 15 per menit).
- Jumlah permintaan model per pertanyaan perlu diukur di runner evaluasi.
- Evaluasi ulang model pada set evaluasi 60 soal (F-40 sampai F-42, F-46); ganti atau naikkan tier bila target
  tidak tercapai atau bila kuota terlalu sempit.

## Addendum 2026-12-11: paket indexer (F-44)

Tambahan dari implementasi `services/ai/kyrion_indexer`. Keputusan di atas tidak diubah; butir (g) menyimpang dari
kalimat "Korpus hanya dokumen publik atau sintetis" di bagian Konsekuensi dan dicatat di sini.

- **(a) Awalan teks embedding.** `gemini-embedding-2` tidak memakai `task_type`; tugas diberikan lewat teks. Potongan
  dokumen dikirim sebagai `title: {heading atau none} | text: {isi}`. Kueri dari agen wajib memakai
  `task: search result | query: {isi}` (fungsi untuk keduanya ada di `services/ai/kyrion_indexer/embedding.py`).
  Paket agen harus memakai awalan kueri yang sama, kalau tidak vektor kueri dan dokumen tidak sebanding.
  Dimensi vektor 768 (`output_dimensionality`).
- **(b) Jebakan resmi: satu Content per potongan.** Untuk `gemini-embedding-2`, beberapa input dalam satu `contents`
  digabung menjadi **satu** vektor. Indexer membungkus tiap potongan dalam `types.Content` sendiri dan menolak hasil
  bila jumlah vektor tidak sama dengan jumlah potongan.
- **(c) Batas laju free tier embedding belum diverifikasi [CEK].** Angka tidak ada di dokumentasi resmi yang dibaca;
  Arif mengeceknya di AI Studio untuk proyek kyrion. Nilai bawaan `KYRION_EMBED_RPM` (10) dan `KYRION_EMBED_BATCH` (16)
  adalah tebakan konservatif, bukan angka resmi; batas jumlah Content per panggilan juga belum diketahui [CEK].
- **(d) Sitasi memakai nomor halaman fisik PDF.** `page_start` dan `page_end` di `document_chunks` adalah indeks
  halaman fisik mulai dari 1. Untuk dua peraturan akademik yang diukur, nomor di footer "Halaman X dari Y" sama dengan
  halaman fisik; footer itu dibuang sebelum pemotongan.
- **(e) Tabel berbentuk gambar tidak diindeks.** Tidak ada OCR. Indexer hanya mencatat log `halaman_minim_teks`
  (nomor halaman) untuk halaman hampir tanpa teks; pekerjaan tidak digagalkan. Jumlah halaman bergambar belum diukur [CEK].
- **(f) Lisensi pustaka PDF.** `pdfplumber` (MIT) dipilih dibanding PyMuPDF (AGPL atau lisensi komersial). Teks yang
  dihasilkan setara pada dokumen yang diukur, jadi tidak ada alasan menanggung AGPL. Lisensi pustaka turunannya
  (pdfminer.six, pypdfium2, Pillow) belum diperiksa satu per satu [CEK].
- **(g) Risiko privasi diterima.** Arif menerima mengirim korpus kampus (5 dokumen umum sivitas, tanpa data pribadi,
  tidak dapat ditemukan publik) ke Gemini free tier, yang memakai konten untuk perbaikan produk. Dokumen itu tidak
  disalin ke repository dan tidak dipakai sebagai fixture; semua uji otomatis memakai PDF sintetis dan klien embedding
  tiruan. Yang dikirim ke Gemini hanya awalan judul dan isi potongan, tanpa identitas pengguna (N-06).

## Addendum 2026-12-17: riwayat singkat ke model (N-06)

- Kalimat "Ke layanan model hanya dikirim pertanyaan dan potongan dokumen" diperluas: juga riwayat singkat percakapan
  milik pengguna itu sendiri, tanpa identitas. Alasan: tanya balik (F-46) tidak bisa dipahami tanpa pesan sebelumnya.
- Peringatan di `/tanya` agar pengguna tidak mengetik data pribadi tetap wajib (ketentuan layanan Gemini tidak
  berbayar).
- Galat 429: model utama tidak diulang; satu percobaan dengan model cadangan, lalu `kuota_habis` bila masih 429. Alasan: batas RPM berjendela per menit, sehingga pengulangan langsung dengan model yang sama hampir pasti gagal dan menghabiskan kuota. 5xx termasuk 529: `layanan_sibuk` (`docs/arsitektur.md`).

## Addendum 2026-12-23: gambar isi disalin menjadi teks (mengganti butir (e))

Temuan produksi: "Berapa beban SKS maksimal per semester?" dijawab tanpa angka karena tabel Pasal 24 berupa gambar.
Butir (e) addendum 2026-12-11 tidak berlaku lagi.

- **(a)** Gambar dengan lebar di atas 100 poin dan tinggi di atas 30 poin [ASUMSI] dirender (200 dpi [ASUMSI], `pypdfium2`
  dan Pillow yang sudah terkunci) lalu disalin oleh `gemini-3.5-flash-lite` (bawaan `KYRION_SALIN_MODEL`, pilihan Arif).
  Salinan disisipkan di posisi vertikal gambar, diawali "[Salinan otomatis dari gambar di halaman N]".
  Rumus ditulis satu baris tanpa LaTeX, sel kosong dibiarkan kosong.
  Dua jenis gambar hiasan disaring sebelum dikirim: objek gambar yang sama dipakai di 3 halaman atau lebih (kop, pita
  footer) [ASUMSI], dan gambar dengan lebih dari 150 huruf di dalam kotaknya (latar surat) [ASUMSI].
- **(b)** Galat permanen atau respons tidak utuh: ditulis "[Gambar di halaman N belum dapat dibaca]", pekerjaan lanjut.
  429, 5xx, dan galat transport: pekerjaan kembali ke antrean seperti embedding. 401, 403, dan 404 (nama model salah):
  proses berhenti.
- **(c)** Konsekuensi privasi: gambar (bisa memuat tanda tangan, cap, atau nama) kini dikirim ke free tier, di luar teks
  yang diterima di butir (g).
- **(d)** Kuota: 1 panggilan per gambar isi, diulang penuh pada setiap percobaan ulang pekerjaan. Model ini juga model
  utama asisten, jadi kuotanya dipakai bersama.
- **(e)** Diuji di produksi 23 Desember 2026, dengan instruksi penyalin lama dan baru: 10 dari 10 gambar di dua
  Peraturan Akademik tersalin tanpa galat. Salinannya dibandingkan dengan foto layar halaman PDF dari Arif, dengan
  bantuan AI: 10 dari 10 sama, termasuk kalimat yang memang janggal di dokumen aslinya (keterangan T pada rumus IPK).
- **(f)** Mengganti kalimat 5xx pada addendum 2026-12-17: 5xx pada model utama kini juga mencoba model cadangan satu
  kali, sama seperti 429. Bila cadangan juga gagal, galat akhir mengikuti percobaan cadangan itu (429 `kuota_habis`, 5xx
  `layanan_sibuk`). Alasan: di produksi 23 Desember 2026, 1 dari 20 panggilan percobaan gagal karena 5xx, dan asisten
  langsung menyerah.

## Addendum 2026-12-23 (kedua): izin memakai dokumen dan isi korpus produksi (melengkapi butir (g))

- **Izin.** Dosen pengampu PAW memberikan dokumennya dan mengizinkan pemakaian untuk project ini, dengan syarat
  dokumen tidak diunggah ke repository publik (keterangan pemilik produk, 23 Desember 2026; tanpa berkas bukti).
- **Penjagaan.** PDF hanya ada di server produksi serta laptop dan Google Drive Arif. `.gitignore` menolak semua
  `*.pdf`, folder `docs/evaluasi/bukti/` (bukti mentah evaluasi), dan berkas soal evaluasi beserta kuncinya.
- **Risiko.** Izin itu tidak mengubah butir (g): isi potongan dan gambar dari semua dokumen di bawah dikirim ke Gemini
  free tier, dan risikonya diterima Arif.

Korpus produksi per 23 Desember 2026, semuanya `SAH` dan terindeks:

| Regulasi | Versi (mulai berlaku) | Potongan |
|---|---|---|
| Peraturan Akademik | 2022 (26 Oktober 2022); 2025 (15 September 2025) | 44; 44 |
| Kalender Akademik | 2026/2027 (26 April 2026); 2026/2027 Perubahan (21 September 2026) | 13; 18 |
| Beasiswa KIP Kuliah Angkatan 2026 | 2026 (10 September 2026) | 7 |
| Beasiswa KIP Kuliah Skema Usulan Masyarakat Angkatan 2026 | 2026 (10 September 2026) | 7 |
| Beasiswa Kepulauan Seribu Angkatan 2026 | 2026 (14 September 2026) | 6 |
