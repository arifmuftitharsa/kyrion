# Evaluasi kriptografi v1.0

Yang dievaluasi: sidik SHA-256, tag HMAC, tanda tangan Ed25519, pengelolaan kuncinya, penyimpanan kode masuk (OTP), dan HTTPS ke layanan email. Mekanisme dan alasannya ada di [KEPUTUSAN.md](KEPUTUSAN.md), kebutuhannya di [docs/keterlacakan.md](docs/keterlacakan.md).

## 1. Cara menjalankan

Dari klon bersih, tanpa basis data, kunci, atau `.env`:

```bash
cd apps/web
npm ci
npm run uji:kripto
```

Di Windows, tiga uji izin berkas dilewati karena mode berkas POSIX tidak berlaku di sana. Ketiganya berjalan di Linux.

## 2. Skenario

Jalur berkas di tabel relatif ke `apps/web/`.

| ID | Skenario | Jenis | Kritis | Kebutuhan | Yang diharapkan | Uji |
|---|---|---|---|---|---|---|
| KR-01 | Vektor resmi SHA-256, HMAC, dan Ed25519 | Positif | - | F-30, F-31, F-32 | Hasil sama dengan nilai di standar | `lib/crypto/fingerprint.test.ts`, `mac.test.ts` (RFC 4231), `tanda-tangan.test.ts` (RFC 8032) |
| KR-02 | Setiap bit PDF, tag, dan tanda tangan dibalik satu per satu | Negatif | Ya | F-05, F-30, F-31, F-32, F-33 | Data asli diterima, semua varian ditolak | `lib/crypto/sapuan-bit.test.ts`; `lib/data/verifikasi-berkas.test.ts`, B-03 |
| KR-03 | PDF dan sidiknya diganti bersamaan | Negatif | Ya | F-05, F-31 | Ditolak karena tag tidak cocok | `lib/crypto/verifikasi.test.ts`, "menolak bila PDF dan fileSha256 diganti bersamaan…" |
| KR-04 | Satu isian catatan versi diubah | Negatif | Ya | F-05, F-12, F-31 | Ditolak | `lib/crypto/verifikasi.test.ts`, "menolak bila field … diubah" |
| KR-05 | Versi disahkan | Positif | - | F-13, F-32 | Tanda tangan 64 byte yang sah | `lib/data/pengesahan.test.ts`, "64 byte dan terverifikasi…" |
| KR-06 | Kunci belum siap, tidak aktif, atau penandatanganan gagal | Negatif | Ya | F-13, F-32 | Pengesahan batal, status dan audit tidak ditulis | `lib/data/versions.test.ts`, "penandatangan tidak siap…"; `lib/data/pengesahan.test.ts`, "kunci DB tidak ada atau bukan AKTIF…" dan "kegagalan menandatangani…" |
| KR-07 | Status Draf diubah menjadi Sah langsung di basis data | Negatif | Ya | F-32, F-33 | Tidak cocok: tidak bertanda tangan | `lib/crypto/verifikasi-pengesahan.test.ts`, A-06 |
| KR-08 | Tanda tangan dipasang pada versi, pengesah, waktu, atau kunci yang lain | Negatif | Ya | F-32, F-33 | Tidak cocok: tanda tangan tidak valid | Berkas yang sama, A-07, A-08, A-09 |
| KR-09 | Kunci dirotasi, versi lamanya diperiksa | Positif | - | F-33 | Tetap asli dan sah | Berkas yang sama, B-05 |
| KR-10 | Kunci dicabut | Negatif | Ya | F-33 | Tidak cocok: kunci dicabut | Berkas yang sama, B-06 |
| KR-11 | Kunci publik palsu hanya ada di basis data | Negatif | Ya | F-33 | Tidak cocok: kunci tidak sinkron | Berkas yang sama, B-07 |
| KR-12 | Kode masuk diubah menjadi HMAC sebelum disimpan | Positif | - | F-20 | Kode asli tidak muncul di hasilnya, dan kunci lain memberi hasil lain | `lib/auth/otp.test.ts` |
| KR-13 | Keluaran TypeScript dibandingkan dengan berkas vektor yang juga diperiksa Python | Positif | - | F-44 | Sama persis | `lib/crypto/vektor-lintas-bahasa.test.ts` |
| KR-17 | Email kode masuk dikirim ke Mailtrap | Positif | - | F-50 | Alamatnya HTTPS, dan pengalihan ditolak | `lib/email/mailtrap.test.ts`, dua blok "permintaan" |
| KR-18 | Kunci HMAC salah | Negatif | - | F-05, F-31 | Ditolak | `lib/crypto/verifikasi.test.ts`, "menolak bila kunci valid tetapi berbeda" |
| KR-19 | Catatan versi atau sidik PDF diubah oleh penyerang yang memegang kunci HMAC | Negatif | Ya | F-32, F-33 | Ditolak oleh Ed25519 | `lib/crypto/verifikasi-pengesahan.test.ts`, A-05; `lib/data/pengesahan.test.ts`, "ubah fileSha256 membuat verifikasi gagal" |

Jumlahnya 16 skenario: 6 positif dan 10 negatif, dengan 9 uji kritis.

### Bukti tambahan di CI

Ketiganya butuh PostgreSQL, peramban, atau Python, jadi tidak ikut `uji:kripto` dan tidak dihitung dalam persentase.

| ID | Skenario | Jenis | Kebutuhan | Uji |
|---|---|---|---|---|
| KR-14 | Unduhan sama bita demi bita, dan ditolak bila isi di disk berubah | Positif dan negatif | F-05, F-30 | `e2e/penerbitan.spec.ts`, "unduhan sama persis…" |
| KR-15 | Versi yang gagal diverifikasi tidak diindeks dan tercatat di audit | Negatif | F-40, F-41, F-44 | `services/ai/tests/test_pipeline.py`, `test_gagal_verifikasi_sungguhan…` |
| KR-16 | Isi potongan diubah tanpa mengubah `chunk_hash` | Negatif | F-44 | `services/ai/tests/test_data.py`, `test_potongan_berhash_salah…` |

## 3. Uji kritis

Sebuah uji kritis bila kegagalannya membuat versi palsu dinyatakan sah, atau PDF maupun catatan yang berubah lolos pemeriksaan.

| ID | Alasan |
|---|---|
| KR-02 | Satu bit yang lolos berarti isi yang berbeda dianggap asli |
| KR-03 | Sidik baru cocok dengan PDF palsunya, jadi SHA-256 meloloskannya. Saat unduh hanya HMAC yang menolak. Di Verify file dan pengindeks, Ed25519 juga menolak karena payload-nya memuat `fileSha256` |
| KR-04 | PDF-nya bisa asli, tetapi tanggal berlaku atau nomor versinya palsu, sehingga aturan yang salah dianggap berlaku |
| KR-06 | Bila pengesahan tetap jalan, versi menjadi Sah tanpa tanda tangan yang bisa diperiksa |
| KR-07 | Tag HMAC sengaja tidak mencakup status (K-3), jadi hanya pemeriksaan tanda tangan yang mengetahuinya |
| KR-08 | Tanda tangannya asli. Yang mencegah pemakaian ulang hanya ikatannya ke isi, pengesah, waktu, dan ID kunci |
| KR-10 | Pemegang kunci curian bisa menandatangani versi apa pun, dan tanda tangannya tetap benar secara matematis. Hanya pencabutan yang menolaknya |
| KR-11 | Penyerang yang bisa menulis basis data dapat mendaftarkan kuncinya sendiri. Hanya keyring di luar basis data yang membedakannya |
| KR-19 | Kunci induk HMAC juga ada di pengindeks. Bila bocor, tag bisa dihitung ulang dan tinggal Ed25519 yang menolak |

KR-01 tidak kritis, walaupun vektor RFC 8032 (A-01) ditandai kritis di `krip-0.3`. Yang diujinya kecocokan dengan standar, bukan penolakan terhadap serangan.

| Uji kritis di `krip-0.3` | Di v1.0 |
|---|---|
| A-01 vektor RFC 8032 | KR-01, tidak lagi kritis |
| A-04 satu bita berkas diubah | KR-02 |
| A-05 tanggal berlaku diubah | KR-04, dan KR-19 bila tag-nya dihitung ulang |
| A-06 Draf diubah menjadi Sah | KR-07 |
| A-07 tanda tangan disalin | KR-08 |
| A-09 ID kunci diganti | KR-08 |
| A-10 kunci tidak siap | KR-06 |
| B-03 PDF diubah satu bita di Verify file | KR-02 |
| B-06 kunci dicabut | KR-10 |
| B-07 kunci publik palsu di tabel | KR-11 |

## 4. Hasil

Commit yang diuji: `12e816e`. Sesudah itu kode di `lib/crypto/` dirapikan tanpa perubahan perilaku yang disengaja ([PR #85](https://github.com/arifmuftitharsa/kyrion/pull/85) dan [#86](https://github.com/arifmuftitharsa/kyrion/pull/86)). Pemeriksaannya di commit `604784c`, dari klon bersih di Linux (lingkungan AI): `uji:kripto` lulus 312 dari 312, dan tetap 312 saat berkas uji dari sebelum perapian dijalankan terhadap kode yang baru.

| Ukuran | Hasil | Syarat |
|---|---|---|
| Skenario yang lulus | 16 dari 16 (100%) | Minimal 8 skenario, 80% lulus |
| Uji negatif yang lulus | 10 dari 10 | Minimal 3 |
| Uji kritis yang lulus | 9 dari 9 | Semuanya |

| Tempat | Yang dijalankan | Hasil |
|---|---|---|
| [CI, Linux](https://github.com/arifmuftitharsa/kyrion/actions/runs/51906705658) | Semua uji unit, integrasi, peramban, dan layanan AI | Job `web`, `integrasi`, dan `ai` lulus |
| [Klon bersih, Windows](docs/kriptografi/bukti/v1.0-uji-kripto.txt) | `npm run uji:kripto` di commit `ef841d8` | 22 berkas dan 309 uji lulus, 3 uji dilewati |

- **Per skenario:** KR-01 sampai KR-13 dan KR-17 sampai KR-19 semuanya lulus. Nama setiap ujinya ada di berkas klon bersih.
- **Bukti tambahan:** KR-14 lulus di job `integrasi`, KR-15 dan KR-16 di job `ai`.
- **Yang dilewati:** tiga uji izin berkas, dua di `lib/crypto/kunci.test.ts` dan satu di `lib/crypto/penandatangan.test.ts`. Ketiganya hanya dilewati di Windows dan dijalankan di CI Linux.
- Tidak ada skenario yang gagal.

## 5. Teknik tambahan: sapuan bit

Satu PDF sintetis 39 bita, tag-nya, dan tanda tangannya disapu bit demi bit (KR-02).

| Yang dibalik | Varian | Lewat pemeriksaan |
|---|---|---|
| PDF | 312 | Pemeriksaan unduhan |
| Tag HMAC | 256 | Pemeriksaan unduhan |
| Tanda tangan | 512 | Verify file |

- Data aslinya diperiksa lebih dulu dan harus diterima. Tanpa itu, pemeriksaan yang menolak semua masukan juga akan lulus.
- Yang dihitung sebagai penolakan berbeda per jalur. Verify file harus memberi alasan yang tepat, yaitu `tanda-tangan-tidak-valid`. Pemeriksaan unduhan membungkus semua galat menjadi `IntegritasGagal`, jadi penyebabnya tidak bisa dibedakan. Karena itu data asli diperiksa lebih dulu lewat jalur yang sama.
- **Batasnya:** hanya perubahan satu bit pada satu contoh data. Ini memeriksa cara Kyrion memakai algoritmanya, bukan membuktikan algoritmanya tahan pemalsuan.

## 6. Temuan, perbaikan, dan uji ulang

| ID | Temuan | Prioritas | Perbaikan | Uji ulang |
|---|---|---|---|---|
| KT-1 | OTP 6 digit mudah ditebak bila batas laju gagal ([A-8](docs/evaluasi/daftar-perbaikan.md)) | Tinggi: membuka akun, termasuk akun Admin | 8 digit ([PR #51](https://github.com/arifmuftitharsa/kyrion/pull/51)) | `lib/auth/index.test.ts` |
| KT-2 | Hasil Verify file tetap tampil sesudah berkas lain dipilih, sehingga bisa dikira hasil berkas baru ([C-10](docs/evaluasi/daftar-perbaikan.md)) | Tinggi: berkas palsu bisa dikira asli | Hasil hilang begitu berkas lain dipilih, dan berkas dikunci selama diperiksa ([PR #72](https://github.com/arifmuftitharsa/kyrion/pull/72)) | `e2e/admin-formulir.spec.ts`, "Verify file: hasil lama tidak tampil…" |
| KT-3 | Bukti otomatis `krip-0.3` hanya memakai basis data tiruan | Sedang: mekanismenya teruji, sambungannya belum | Unggah, pengesahan, unduhan, dan Verify file diuji di peramban dengan PostgreSQL dan berkas kunci sungguhan ([PR #66](https://github.com/arifmuftitharsa/kyrion/pull/66)) | `e2e/penerbitan.spec.ts` |

**Uji negatif sesudah perbaikan**
- KT-1: kode yang lebih panjang tidak menggantikan batas laju. Di staging, percobaan keempat tetap dijawab 429 walaupun alamat IP di headernya dipalsukan ([bukti](security/bukti/v1.0/30-a2-batas-laju.txt)).
- KT-2: berkas tidak bisa diganti selama pemeriksaan berjalan, jadi hasilnya tidak bisa tertukar di tengah jalan.
- KT-3: berkas yang diubah di disk ditolak saat diunduh (KR-14).

**Keputusan atas uji lama, dari `krip-0.3` sampai v1.0**

| Berkas | Perubahan | Keputusan |
|---|---|---|
| `lib/crypto/` | Isi uji lama tidak diubah, hanya format penulisannya. Dua berkas uji ditambahkan | Dipertahankan |
| `lib/data/pengesahan.test.ts` | Tiruannya ditambah antrean indeks, karena pengesahan sekarang juga mengisi antrean (F-44) | Tiga uji baru, termasuk satu uji negatif: pengesahan yang ditolak tidak masuk antrean. Satu uji lama diperketat: pembatalan juga tidak boleh membuat antrean |
| `lib/data/versions.test.ts` | Uji untuk F-12, F-13, dan F-44 ditambahkan | Uji lamanya tidak diubah |
| `lib/email/mailtrap.test.ts` | Uji lama dijalankan untuk layanan kirim sungguhan juga | Pemeriksaannya sama, cakupannya bertambah |

Regresinya seluruh `npm test`, uji integrasi, dan uji peramban di CI pada setiap pull request.

## 7. Titik lemah integrasi

| Titik | Yang bisa terjadi | Penanganan |
|---|---|---|
| Kunci induk HMAC dibaca dua proses, web dan pengindeks | Pengindeks yang dikuasai penyerang membuka kunci itu, dan tag bisa dihitung ulang | Kunci privat tanda tangan tidak ada di pengindeks, jadi pengesahan tetap tidak bisa dipalsukan (K-12). Dibuktikan KR-19 |
| Unduhan memeriksa sidik dan HMAC, tetapi tidak Ed25519 | Status yang diubah di basis data baru ketahuan di Verify file dan saat pengindeksan. Bila kunci HMAC bocor serta basis data dan berkasnya bisa ditulis, PDF palsu lolos saat diunduh | Diterima untuk v1.0 ([docs/keamanan.md](docs/keamanan.md) bagian 6 nomor 9). Verify file dan pengindeks tetap menolaknya |
| Potongan dokumen dijaga SHA-256 tanpa kunci (`chunk_hash`) | Orang yang bisa menulis ke tabelnya bisa menghitung ulang hash-nya | Yang bisa menulis hanya peran `kyrion_indexer` dan pemilik basis data |
| Teks dan gambar dokumen dikirim ke Gemini | Isinya keluar dari server dan terbaca penyedianya | Yang dilindungi keasliannya, bukan kerahasiaannya. Identitas pengguna tidak ikut ([docs/keamanan.md](docs/keamanan.md) bagian 4a) |
| Bentuk kanonis dan HKDF ditulis di TypeScript dan Python, dengan pustaka yang berbeda | Beda satu bita membuat hasil kedua sisi berbeda | Satu berkas vektor diperiksa kedua sisi (KR-13) |

## 8. Keterbatasan

| Keterbatasan | Jenis | Dampak | Kenapa belum ditangani | Arah perbaikan |
|---|---|---|---|---|
| Orang yang menguasai server bisa memakai semua kuncinya | Di luar model ancaman | Tag dan tanda tangan palsu bisa dibuat | Kuncinya harus terbaca aplikasi di server yang sama | Kunci di perangkat atau layanan terpisah |
| Ed25519 tidak tahan komputer kuantum | Di luar model ancaman | Tanda tangan bisa dipalsukan bila komputer seperti itu tersedia | Ancaman itu tidak dimasukkan ke v1.0 | Tanda tangan pascakuantum |
| Unduhan tidak memeriksa Ed25519 | Diketahui, belum ditangani | PDF palsu lolos saat diunduh bila kunci HMAC bocor serta basis data dan berkasnya bisa ditulis | Butuh tiga akses sekaligus, dan Verify file tetap menolaknya | Unduhan memakai pemeriksaan yang sama dengan Verify file |
| Nomor versi dan tanggal yang tampil di halaman tidak diverifikasi | Diketahui, belum ditangani | Nilai yang diubah di basis data tetap tampil sampai berkasnya diperiksa | Pemeriksaan dipasang di unduhan, Verify file, dan pengindeks | Verifikasi saat halaman dibaca |
| Keyring tidak ditandatangani | Diketahui, belum ditangani | Orang yang bisa menulis berkasnya dapat memasukkan kunci palsu | Dijaga izin berkas di server | Tanda tangan atas keyring |
| Kunci induk HMAC belum bisa dirotasi | Diketahui, belum ditangani | Bila bocor, tidak ada alat untuk menggantinya | Semua tag harus dihitung ulang dari data yang tepercaya | Kunci berversi dan perintah rotasi |
| Versi dari kunci yang dicabut tidak bisa ditandatangani ulang | Diketahui, belum ditangani | Semua versi dari kunci itu menjadi tidak cocok, termasuk yang asli | Pencabutan sengaja gagal tertutup (K-9), dan kode aplikasi sudah dibekukan | Perintah tanda tangan ulang yang tercatat di audit |
| Rantai hash antarversi dan log agen (F-34, F-36) tidak dibuat | Diketahui, belum ditangani | Versi yang dihapus langsung dari basis data tidak ketahuan dari pemeriksaan versi lain | Prioritas tambahan, bukan wajib | Rantai hash antarversi |
| Node di image rilis belum memuat perbaikan keamanan terbaru | Diketahui, belum ditangani | Kripto web memakai OpenSSL bawaan Node | Diterima untuk v1.0 ([security/asesmen-v1.0.md](security/asesmen-v1.0.md) bagian 7.4) | Image diperbarui paling lambat 24 Januari 2027 |
| "Cabut lalu periksa" dan "sahkan dengan kunci baru" belum diuji dari ujung ke ujung | Batas pengujian | Sambungan antara perintah kunci dan halaman hanya teruji per bagian | Mencabut kunci di produksi membuat semua versinya tidak sah | Uji di basis data lokal |
| KR-05 dan KR-06 memakai transaksi basis data tiruan | Batas pengujian | Pembatalan transaksi sungguhan tidak dibuktikan `uji:kripto` | Supaya bisa dijalankan tanpa basis data | Uji integrasi untuk jalur gagal |
| KR-12 menguji fungsinya, dan KR-17 memakai `fetch` tiruan | Batas pengujian | Isi basis data dan sambungan TLS ke Mailtrap tidak dibuktikan | Supaya bisa dijalankan tanpa basis data dan jaringan | Uji integrasi login dan pengiriman |
| KR-19 menggabungkan dua uji | Batas pengujian | Penggantian PDF dengan tag yang dihitung ulang tidak dijalankan utuh lewat Verify file | Kedua bagiannya sudah diuji terpisah | Satu uji utuh lewat Verify file |
