# KEPUTUSAN.md: keputusan kriptografi Kyrion

| | |
|---|---|
| Mata kuliah | Kriptografi (052357) |
| Produk | Kyrion (`apps/web`) |
| Pemilik | Arif Mufti Tharsa (105224041) |
| Milestone | Bagian 1 sampai 9: Tugas 2 (`krip-0.2`). Bagian 10: Tugas 3 (`krip-0.3`). Bagian 11 dan 12: Final Project (`v1.0`) |
| Fitur | F-31 (bagian 1 sampai 9), F-32 dan F-33 (bagian 10), F-44 (bagian 11), F-20 (bagian 12) |
| Tanggal | 1 November 2026, terakhir diperbarui 26 Desember 2026 |
| Commit Tugas 2 | `059d294` (modul), `f982f75` (integrasi), `c622805` (skrip dan dokumentasi) |
| Tabel semua mekanisme v1.0 | Bagian 12.1 |

## Ringkasan keputusan

| # | Keputusan | Pilihan |
|---|---|---|
| K-1 | Mekanisme integritas catatan versi | HMAC-SHA256 |
| K-2 | Data yang dilindungi | `id`, `regulation_id`, `version_number`, `effective_date`, `file_sha256`, `file_name`, `file_size` |
| K-3 | Data di luar perlindungan | `status`, `updated_at`, `change_summary`, tabel `changes` |
| K-4 | Kunci | Kunci induk 32 byte dari CSPRNG, kunci MAC diturunkan dengan HKDF-SHA256, disimpan di berkas di luar repository |
| K-5 | Waktu verifikasi | Saat unduh PDF, sebelum satu byte pun dikirim; gagal tertutup |
| K-6 | Hash kata sandi Admin | scrypt bawaan `node:crypto` (N=65536, r=8, p=2, salt acak). Dipensiunkan di K-11 |

K-7 sampai K-11 ada di bagian 10, K-12 di bagian 11, dan K-13 di bagian 12.

---

## 1. Kebutuhan perlindungan

### 1.1 Data dan tujuan keamanan

| Data | Tujuan keamanan | Ancaman |
|---|---|---|
| Berkas PDF versi (di `apps/web/storage/`) dan metadatanya (nomor versi, tanggal berlaku, hash, nama, ukuran) | Integritas dan autentisitas asal | Penyerang yang bisa menulis ke basis data mengganti PDF dan `file_sha256` sekaligus |
| Kata sandi akun Admin | Kerahasiaan verifikator | Basis data bocor, kata sandi ditebak secara offline |

### 1.2 Celah yang ditutup

Sebelum F-31, setiap berkas versi punya `file_sha256` (F-30, Tugas 1) yang dicocokkan ulang saat unduh. Hash polos itu tidak memakai rahasia, sehingga penyerang yang bisa menulis ke basis data dan ke folder penyimpanan cukup mengganti PDF-nya, menghitung SHA-256 PDF palsu, lalu menimpa `file_sha256`. Pemeriksaan lama akan lolos. F-31 menambahkan tag HMAC dengan kunci yang tidak ada di basis data.

### 1.3 Kenapa kerahasiaan bukan kebutuhan

Berkas regulasi memang dibuat untuk dibaca semua Sivitas dengan hak baca yang sama (PRD bagian 4.1), jadi tidak ada yang perlu dirahasiakan lewat enkripsi. Yang perlu dijaga adalah integritas (isi berkas dan metadatanya tidak diubah diam-diam) dan autentisitas asal (benar-benar berasal dari Kyrion) terhadap penyerang yang bisa menulis ke basis data.

---

## 2. Keputusan K-1: mekanisme integritas

### 2.1 Alternatif yang dibandingkan

| Kriteria | A. SHA-256 polos (keadaan sebelum F-31) | **B. HMAC-SHA256 (dipilih)** | C. AES-256-GCM | D. Tanda tangan Ed25519 |
|---|---|---|---|---|
| Menahan penyerang yang menulis ke basis data | Tidak | Ya | Ya | Ya |
| Kerahasiaan | Tidak | Tidak | Ya | Tidak |
| Butuh nonce unik | Tidak | Tidak | Ya | Tidak |
| Akibat kunci hilang | Tidak ada | Verifikasi gagal, PDF tetap bisa dibaca | PDF tidak bisa dibuka | Verifikasi gagal |
| Kelas mekanisme di RPS Tugas 2 | Tidak sesuai (hash tanpa kunci untuk integritas terhadap penyerang) | HMAC untuk integritas | AEAD | Kunci publik (Tugas 3 Bagian A) |

### 2.2 Alasan memilih HMAC

HMAC-SHA256 dipilih karena kebutuhannya integritas dan autentisitas tanpa kerahasiaan, dan HMAC memenuhinya tanpa nonce. Kalau kunci hilang, PDF tetap bisa dibaca.

- **A (hash polos)** tidak menahan penyerang yang bisa menulis hash, seperti dijelaskan di bagian 1.2.
- **C (AES-256-GCM)** tidak dipilih karena PDF tidak perlu dienkripsi. Nonce yang berulang pada GCM membocorkan kunci autentikasinya sehingga tag bisa dipalsukan, dan kunci yang hilang membuat semua PDF tidak bisa dibuka.
- **D (Ed25519)** tidak dipilih untuk Tugas 2 karena tanda tangan kunci publik baru diperlukan bila pihak lain harus memverifikasi sendiri, sedangkan di sini aplikasi yang sama yang membuat dan memeriksa tag. Mekanisme itu dipakai di Tugas 3 (F-32, tanda tangan saat pengesahan).

---

## 3. Keputusan K-2 dan K-3: data dalam tag dan di luar tag

### 3.1 Daftar

| Data | Dalam tag | Alasan |
|---|---|---|
| `id` | Ya | Mengikat tag ke baris tertentu |
| `regulation_id` | Ya | Mengikat tag ke regulasi tertentu |
| `version_number` | Ya | Isi yang terkunci setelah pengesahan |
| `effective_date` | Ya | Menentukan versi yang berlaku (F-03) |
| `file_sha256` | Ya | Jembatan ke F-30: hash isi PDF ikut dilindungi |
| `file_name`, `file_size` | Ya | Bagian dari catatan berkas |
| `status` | **Tidak** | Berubah wajar oleh sistem (Sah menjadi Digantikan, PRD bagian 5.1); bila ikut tag, tag harus dihitung ulang setiap transisi |
| `updated_at`, `change_summary`, tabel `changes` | Tidak | Bukan isi yang terkunci |

### 3.2 Alasan `id` dan `regulation_id` ikut tag

Supaya tag terikat ke baris dan regulasi tertentu. Penyerang yang menyalin isi beserta tagnya dari satu baris ke baris lain ditolak, karena pesan yang dihitung ulang memuat `id` baris tujuan sehingga berbeda dari pesan yang dulu ditandatangani.

### 3.3 Konsekuensi `status` di luar tag

Perubahan `status` langsung di basis data (misalnya Draf menjadi Sah) tidak terdeteksi di v0.2. Ini keterbatasan terpenting (lihat bagian 7). Penutupnya direncanakan: tanda tangan saat pengesahan (F-32), rantai versi (F-34), log audit (F-15), dan hak akses basis data seminimal mungkin (KKS).

---

## 4. Parameter dan format

### 4.1 Parameter

| Parameter | Nilai |
|---|---|
| Algoritma | HMAC-SHA256 (`node:crypto`) |
| Kunci induk | 32 byte dari CSPRNG (`randomBytes`) |
| Turunan kunci | HKDF-SHA256, salt kosong, `info` = `kyrion v0.2 version-mac`, keluaran 32 byte |
| Format tag | `v1$<hex64>` (panjang 67 karakter) |
| Perbandingan tag | `timingSafeEqual` (waktu konstan) |
| Nonce | Tidak ada |

### 4.2 Kanonikalisasi (bentuk byte yang ditandatangani)

Pesan yang di-HMAC bukan `JSON.stringify`, karena urutan kunci dan penulisan angka bisa berbeda untuk makna yang sama dan itu membuat tag tidak cocok. Bentuk yang dipakai:

| Aturan | Isi |
|---|---|
| Label | `kyrion:version:v1`, juga diberi awalan panjang |
| Setiap field | Awalan panjang 4 byte (big-endian), lalu isi dalam UTF-8 |
| Urutan field | Tetap, sesuai antarmuka `DataVersiTerlindung` |
| Teks | Dinormalisasi NFC; string dengan surrogate yatim ditolak |
| Tanggal | `YYYY-MM-DD` |
| Angka | Teks desimal |
| `file_sha256` | 64 karakter hex huruf kecil |

Awalan panjang membuat tiap field punya batas yang jelas, sehingga dua data berbeda tidak bisa menghasilkan byte yang sama (misalnya `"ab"` dan `"c"` tidak sama dengan `"a"` dan `"bc"`).

### 4.3 Kenapa tanpa nonce

HMAC tidak butuh nonce karena fungsinya deterministik dan keamanannya tidak bergantung pada keacakan masukan. Tujuannya verifikasi dengan menghitung ulang, jadi pesan yang sama harus menghasilkan tag yang sama. Nonce dibutuhkan pada enkripsi seperti GCM untuk mencegah pemakaian ulang aliran kunci. `id` tidak menggantikan nonce; fungsinya mengikat tag ke baris.

### 4.4 Kenapa HKDF

HKDF-SHA256 menurunkan kunci MAC dari kunci induk, sehingga satu kunci induk bisa dipakai untuk tujuan lain (misalnya kunci penandatanganan di Tugas 3) tanpa memakai byte kunci yang sama. Dua tahapnya:

```
Extract: PRK = HMAC-SHA256(salt, kunci_induk)       salt kosong dianggap 32 byte nol
Expand : OKM = HMAC-SHA256(PRK, info || 0x01)        untuk 32 byte cukup satu blok
```

Extract meratakan bahan kunci (di sini sudah acak penuh). Expand menghasilkan kunci dari `info`, dan `info` yang berbeda menghasilkan kunci yang tampak tidak berhubungan.

---

## 5. Alur kerja dan penanganan galat

### 5.1 Kapan tag dibuat dan diperiksa

| Kejadian | Perilaku |
|---|---|
| Membuat versi (`createVersion`) | `id` dibuat aplikasi dengan `randomUUID()`; tag dihitung bila ada berkas; tanpa berkas, tag `NULL` |
| Mengubah Draf (`updateDraftVersion`) | Dalam satu transaksi: baca baris, gabungkan dengan nilai baru, hitung ulang tag, tulis |
| Mengunduh PDF | Sebelum respons dibuat: format tag, lalu `verifyFingerprint` (F-30), lalu HMAC dengan `timingSafeEqual`; gagal tertutup |
| Data lama (tag kosong) | Ditolak sampai `backfill-integritas.ts` dijalankan |

### 5.2 Jenis galat

| Galat | Penyebab | Respons ke pengguna |
|---|---|---|
| `KunciTidakValid` | Kunci tidak ada, panjang salah, atau bukan hex | HTTP 500, pesan tetap |
| `IntegritasGagal` | Tag kosong, formatnya rusak, atau tidak cocok | HTTP 500, pesan tetap: "Berkas gagal diverifikasi: isinya tidak sama dengan yang tercatat." |

Log server hanya mencatat `file_key` dan nama galat, tanpa stack, tag, kunci, atau isi data.

### 5.3 Kenapa kunci salah tidak bisa dibedakan dari data diubah, dan kenapa pesannya tunggal

Saat verifikasi, sistem hanya membandingkan tag tersimpan dengan tag yang dihitung ulang. Keluaran HMAC bersifat pseudoacak, jadi perbedaan sekecil apa pun tampak sama dan tidak memberi petunjuk apakah penyebabnya data diubah atau kunci salah. Yang bisa dibedakan hanya kunci yang rusak atau hilang (format tidak valid, `KunciTidakValid`) dengan kunci valid yang tidak cocok (`IntegritasGagal`).

Dua mekanisme terpisah menjaga agar tidak ada petunjuk bagi penyerang:
- **Pesan tunggal:** penyerang tidak tahu bagian mana yang berubah.
- **`timingSafeEqual`:** tag tidak bisa ditebak lewat lama respons.

---

## 6. Keputusan K-4 dan K-6: pengelolaan kunci dan hash kata sandi

### 6.1 Pengelolaan kunci (K-4)

| Aspek | Keputusan |
|---|---|
| Pembangkitan | `randomBytes(32)` oleh skrip `prisma/buat-kunci.ts`, ditulis sebagai hex |
| Lokasi | `.kyrion/kyrion-master.key` di folder pengguna, **di luar repository** |
| Cara diacu | Variabel `KYRION_MASTER_KEY_FILE` di `.env.local` (diabaikan Git). `.env.local` hanya menyimpan **lokasinya**, bukan kuncinya |
| Anti-penimpaan | Dibuat dengan flag `wx`; skrip menolak bila berkas sudah ada dan menolak lokasi di dalam repository |
| Akses | Hanya akun pemilik, SYSTEM, dan Administrators (diperiksa dengan `icacls`) |
| Cadangan | Salinan di drive terpisah (D:) dengan akses dibatasi; hash identik dengan berkas asli |
| Kunci hilang | Semua unduhan versi berberkas gagal tertutup; data lama tidak bisa ditandatangani ulang tanpa kunci baru |
| Kunci bocor | Semua tag dianggap bisa dipalsukan. Kunci baru harus dibuat dan data dicek terhadap salinan tepercaya sebelum ditandatangani ulang |
| Rotasi | **Belum didukung di v0.2.** Di krip-0.3 juga tidak ada rotasi atau siklus hidup untuk kunci induk. Rancangan konsepnya (belum diterapkan): tag memuat pengenal kunci, penandatanganan memakai kunci baru, verifikasi menerima kunci lama atau baru, lalu tag lama diganti bertahap |
| Windows | Mode `0600` tidak berlaku seperti di POSIX; akses dibatasi dengan ACL (`icacls`). Uji izin POSIX tidak berjalan di Windows |

### 6.2 Hash kata sandi Admin (K-6)

| Parameter | Nilai |
|---|---|
| Algoritma | scrypt bawaan `node:crypto` |
| Parameter | N=65536 (2^16, 64 MiB), r=8, p=2 |
| Salt | Acak, per kata sandi |
| Format | `scrypt$N$r$p$salt$hash` |

Parameter ini adalah salah satu dari lima konfigurasi setara yang tercantum di OWASP Password Storage Cheat Sheet (pustaka [7] di RPS).

- **Kenapa scrypt dan bukan Argon2id:** OWASP menaruh Argon2id di urutan pertama dan scrypt di kedua. scrypt dipilih karena tersedia di `node:crypto` tanpa dependensi baru dan diterima RPS Tugas 2.
- **Kenapa lambat dan memakan memori:** supaya tebakan brute-force mahal. HKDF cepat karena kunci induknya sudah acak penuh, sedangkan kata sandi buatan manusia tidak.
- **Fungsi salt:** membuat kata sandi yang sama menghasilkan hash berbeda dan menggagalkan rainbow table.
- Di Kyrion, scrypt dipakai untuk menyimpan **verifikator** kata sandi Admin, bukan untuk menurunkan kunci.

---

## 7. Keterbatasan

Urut dari yang terpenting:

| # | Keterbatasan | Dampak | Arah perbaikan |
|---|---|---|---|
| 1 | `status` di luar tag | Penyerang basis data bisa mengubah Draf menjadi Sah dan memublikasikan draf | F-32, F-34, F-15, hak akses basis data minimal |
| 2 | Verifikasi hanya saat unduh | Nomor versi dan tanggal yang tampil di halaman tidak diverifikasi | Belum ditutup di krip-0.3: F-33 memeriksa tanda tangan pengesahan, bukan nilai yang tampil di halaman. |
| 3 | HMAC tidak melindungi dari pembaca kunci | Penyerang yang bisa membaca berkas kunci di server bisa membuat tag palsu | Pembatasan akses. Rotasi atau siklus hidup kunci induk tidak ada di krip-0.3 |
| 4 | Versi tanpa berkas tidak bertag | `version_number` dan `effective_date` versi tanpa PDF tidak terlindungi | Pengesahan mewajibkan berkas (v0.3) |
| 5 | Backfill mempercayai isi basis data saat dijalankan | Data yang sudah dirusak sebelum backfill bisa ikut ditandatangani bila hash polosnya cocok | Backfill memeriksa hash berkas dulu dan melewati yang tidak cocok; selebihnya dijalankan hanya pada data tepercaya |
| 6 | Kunci hilang | Semua unduhan versi berberkas gagal | Cadangan kunci |
| 7 | Rotasi kunci induk HMAC belum didukung | Kunci tidak bisa diganti tanpa menandatangani ulang | Belum dikerjakan di krip-0.3 |
| 8 | Uji izin POSIX tidak berjalan di Windows | Pemeriksaan mode berkas hanya teruji di non-Windows | Jalankan di WSL atau Docker |

---

## 8. Dampak ke mata kuliah lain

| Mata kuliah | Dampak |
|---|---|
| KKS | Kunci HMAC adalah aset baru: catat di inventaris aset dan register risiko. Pada container (Dockerfile dan `compose.yaml`), berkas kunci harus dimasukkan lewat volume atau secret, tidak ada di image atau repository |
| PAW | Unggah PDF (F-12) dan unduhan (F-05) kini bergantung pada kunci; kolom baru `integrity_tag` di tabel `versions` (sudah di ERD `docs/tugas-2/erd-v0.2.mmd`) |
| Kriptografi Tugas 3 | F-32 (tanda tangan saat pengesahan) dan F-33 (verifikasi dan siklus hidup kunci tanda tangan) melanjutkan keterbatasan nomor 1; F-34 (rantai versi) masih rencana untuk nomor itu. Di krip-0.3, nomor 2 belum ditutup dan nomor 7 (rotasi kunci induk HMAC) belum dikerjakan |

---

## 9. Bukti dan rujukan

| Bukti | Lokasi |
|---|---|
| Dokumentasi parameter, kunci, dan hasil uji manual M-01 sampai M-08 | `docs/kriptografi/integritas-versi.md` |
| Tabel skenario uji otomatis (U-01 sampai U-13) | `docs/kriptografi/tabel-skenario.md` |
| Keluaran uji otomatis (7 berkas, 112 lulus, 2 dilewati) | `docs/kriptografi/bukti/vitest.txt` |
| Bagian README dan tabel sambungan Tugas 1 ke Tugas 2 | `README.md`, bagian "Kriptografi: krip-0.2 (F-31)" |
| Catatan penggunaan AI | `AI_LOG.md` (penanda `[KRIP]`) |

### Pemetaan ke rubrik R2

| Kriteria | Dijawab di |
|---|---|
| K1 Pemilihan mekanisme | Bagian 1 dan 2 (kebutuhan, alternatif, alasan; kerahasiaan dijelaskan bukan kebutuhan) |
| K2 Implementasi dan parameter | Bagian 4 dan 5 (parameter, kanonikalisasi, tanpa nonce, HKDF) |
| K3 Masukan dan kunci | Bagian 4.2 (validasi), 5 (gagal tertutup), 6.1 (kunci) |
| K4 Skenario uji dan kondisi tidak sah | `tabel-skenario.md`, `vitest.txt`, hasil uji manual |
| K5 Dokumentasi, demonstrasi, AI_LOG | Dokumen ini, `integritas-versi.md`, `AI_LOG.md` |

### Rujukan

- RFC 2104 (HMAC), RFC 4231 (vektor uji HMAC-SHA256), RFC 5869 (HKDF).
- NIST SP 800-57 Bagian 1 (pemisahan kunci per tujuan).
- OWASP Password Storage Cheat Sheet (parameter scrypt).

---

## 10. Tugas 3 (krip-0.3): tanda tangan pengesahan dan siklus hidup kunci

Penomoran melanjutkan K-1 sampai K-6. ID kerja Tugas 3 dicantumkan dalam tanda kurung.

| # | ID kerja | Keputusan | Pilihan |
|---|---|---|---|
| K-7 | K-A1 | Algoritma tanda tangan pengesahan (F-32) | Ed25519 |
| K-8 | K-B1 | Penyimpanan kunci privat tanda tangan | Berkas PEM PKCS#8 di luar repository |
| K-9 | K-B2 | Kebijakan kunci dirotasi dan dicabut | Dicabut: tolak semua, gagal tertutup; dirotasi: verifikasi hanya untuk `approvedAt` sampai `dirotasiPada` |
| K-10 | K-B3 | Akar kepercayaan kunci publik | Keyring berkas JSON di luar basis data dan repository |
| K-11 | K-T3-5 | Hash kata sandi scrypt dipensiunkan | Dihapus dari cabang kerja |

### 10.1 Keputusan K-7 (K-A1): algoritma tanda tangan pengesahan (F-32)

**Alternatif.** Ed25519, ECDSA P-256, RSA-PSS 3072. Semuanya dari `node:crypto`, tanpa dependensi baru, dengan keamanan setara sekitar 128 bit.

| Kriteria | **Ed25519 (dipilih)** | ECDSA P-256 | RSA-PSS 3072 |
|---|---|---|---|
| Nonce | Deterministik (RFC 8032), tidak ada nonce yang bisa berulang | Butuh nonce acak k; k berulang membocorkan kunci privat | Memakai salt acak; tidak fatal bila buruk |
| Parameter yang bisa salah pilih | Hampir tidak ada | Kurva, hash, format DER atau P1363 | Hash, MGF1, panjang salt |
| Ukuran kunci publik / tanda tangan | 32 B / 64 B | 65 B / sekitar 72 B (DER) | 384 B / 384 B |
| Malleability | Tidak | Ada (s dan n-s sama-sama valid) | Tidak |
| Vektor uji resmi | RFC 8032 bagian 7.1 | NIST CAVP | NIST CAVP |

**Keputusan.** Ed25519. Alasan utama: menghilangkan kelas kesalahan kritis "nonce berulang" dan tidak ada parameter yang harus dipertahankan. Tidak ada algoritma buatan sendiri. Format kanonis adalah encoding yang dipakai ulang dari F-31 (awalan panjang 4 byte dan UTF-8 NFC), dengan pemisah domain `kyrion/pengesahan-versi/v1` yang berbeda dari HMAC F-31.

**Isi payload** (berurutan):

| # | Field | Keterangan |
|---|---|---|
| 1 | domain | `kyrion/pengesahan-versi/v1` |
| 2 | keluaran `kanonisasiVersi` utuh: label `kyrion:version:v1` lalu tujuh field terlindung F-31 | `id`, `regulationId`, `versionNumber`, `effectiveDate`, `fileSha256`, `fileName`, `fileSize` |
| 3 | literal | `SAH` |
| 4 | `approvedById` | |
| 5 | `approvedAt` | ISO 8601 UTC milidetik, dibuat di aplikasi dan disimpan dengan nilai yang sama |
| 6 | `signingKeyId` | Mencegah penukaran kunci |

**Peninjauan dan bukti K-7.**

- **Ditinjau ulang bila:** ada pihak luar yang memverifikasi dan hanya mendukung RSA atau ECDSA; atau `node:crypto` menghentikan Ed25519; atau ada standar yang mewajibkan algoritma lain.
- **Konsekuensi:** payload memakai domain `kyrion/pengesahan-versi/v1`. Kode saat ini hanya mendukung Ed25519 dan tidak punya pemilih versi domain atau algoritma. Bila algoritma diganti kelak, perlu domain v2, dan cara verifikasi lama harus dipertahankan agar tanda tangan lama tetap bisa diperiksa.
- **Bukti:** uji fungsi murni (jalur relatif ke `apps/web/lib/`, nomor baris pada commit `bc1d3d5`; hasil run di [krip-0.3-vitest.txt](docs/kriptografi/bukti/krip-0.3-vitest.txt)).
  - Vektor RFC 8032 bagian 7.1, hanya TEST 1: `crypto/tanda-tangan.test.ts` > `RFC 8032 TEST 1` > `tandatangani menghasilkan tanda tangan RFC` (:25), `verifikasi tanda tangan RFC lolos` (:29). A-01.
  - `crypto/tanda-tangan.test.ts` > `pasangan kunci dan tanda tangan` > `tanda tangan 64 byte dan lolos verifikasi` (:41), `pesan diubah 1 byte: false` (:46), `tanda tangan diubah 1 byte: false` (:52), `kunci publik lain: false` (:58), `dua kali tandatangani pesan sama: identik` (:73). T-01.
  - `crypto/payload-pengesahan.test.ts` > `bangunPayloadPengesahan` > `deterministik` (:20), `mengubah %s mengubah payload` (:37), `berbeda dari kanonisasiVersi dengan tujuh field sama (pemisah domain)` (:47). T-02.
  - Tidak ada uji otomatis yang memeriksa teks domain `kyrion/pengesahan-versi/v1` itu sendiri.

### 10.2 Keputusan K-8 (K-B1): penyimpanan kunci privat tanda tangan

| Alternatif | Akibat |
|---|---|
| (a) Berkas PEM PKCS#8 di luar repository, path lewat `KYRION_SIGNING_KEY_FILE` | Konsisten dengan kunci induk krip-0.2 (`KYRION_MASTER_KEY_FILE`) |
| (b) Variabel lingkungan berisi kunci base64 | Bocor lewat dump environment, log, dan `docker inspect` |
| (c) Diturunkan dengan HKDF dari kunci induk HMAC krip-0.2 | Melanggar pemisahan kunci per tujuan: bocornya satu berkas memberi kemampuan memalsukan HMAC dan tanda tangan sekaligus, dan rotasi keduanya terikat |

**Keputusan.** (a). Kunci privat tidak pernah disimpan di basis data. Berkas kunci ditulis dengan flag `wx` (tidak pernah menimpa).

**Peninjauan dan bukti K-8.**

- **Ditinjau ulang bila:** deployment ke VM atau Docker memakai secret manager; atau berkas kunci terbukti terbaca pihak lain; atau ada kebutuhan HSM.
- **Konsekuensi:** di Windows mode `0o600` tidak ditegakkan dan perlindungannya hanya ACL (bagian 10.6); di server, kunci masuk lewat volume atau secret, tidak ke image.
- **Bukti:** uji dengan berkas sementara nyata dan basis data tiruan (jalur relatif ke `apps/web/lib/`, baris pada commit `bc1d3d5`).
  - `crypto/operasi-kunci.test.ts` > `buatKunci` > `membuat berkas privat, entri keyring publik-saja, dan baris DB AKTIF` (:132), `menolak berkas --out yang sudah ada tanpa menimpanya` (:168), `menolak --out dan keyring di dalam repo, menerima folder bernama mirip di luar` (:177). T-09.
  - `crypto/penandatangan.test.ts` > `muatKunciPrivat` > `memuat PEM Ed25519 yang bisa menandatangani` (:37), `menolak PEM RSA` (:45). T-06.
  - Mode berkas belum terbukti pada run Windows: `menolak berkas yang bisa dibaca grup atau pengguna lain` (`crypto/penandatangan.test.ts:59`) dilewati (T-07), dan pemeriksaan `0o600` di `crypto/operasi-kunci.test.ts:138` hanya dijalankan di POSIX.
  - Tidak ada uji otomatis untuk ACL Windows, volume atau secret di server, dan isi image Docker.

### 10.3 Keputusan K-9 (K-B2): kebijakan kunci dirotasi dan dicabut

| Alternatif untuk kunci dicabut | Akibat |
|---|---|
| (a) Tolak semua tanda tangan oleh kunci itu | Gagal tertutup |
| (b) Terima dengan peringatan | Membuat bukti tidak bermakna setelah kompromi |

**Keputusan.** (a), gagal tertutup.

Aturan lain:
- Kunci dirotasi tetap memverifikasi tanda tangan dengan `approvedAt` <= `dirotasiPada`. Tanda tangan baru dengan kunci dirotasi ditolak.
- Tanda tangan dengan `approvedAt` sebelum `dibuatPada` kunci ditolak.
- Paling banyak satu kunci AKTIF (indeks unik parsial).

**Peninjauan dan bukti K-9.**

- **Ditinjau ulang bila:** pencabutan membuat terlalu banyak versi sah menjadi "tidak cocok" sehingga operasional tidak sanggup; atau tanda tangan ulang (belum dibuat, juga di v1.0) sudah ada.
- **Konsekuensi:** versi yang ditandatangani kunci dicabut menjadi "tidak cocok" dan belum bisa ditandatangani ulang (bagian 10.6).
- **Bukti:** (jalur relatif ke `apps/web/lib/`, baris pada commit `bc1d3d5`)
  - Fungsi murni: `crypto/keyring.test.ts` > `kunciBolehMemverifikasi` > `dirotasi: tepat di dirotasiPada boleh, 1 ms sesudahnya tidak` (:147), `dicabut selalu ditolak` (:155), `1 ms sebelum dibuatPada ditolak (aktif dan dirotasi); tepat di dibuatPada boleh` (:161). B-05, B-06, T-08.
  - Fungsi murni: `crypto/verifikasi-pengesahan.test.ts` > `positif` > `B-05 kunci DIROTASI tetap sah untuk approvedAt <= dirotasiPada` (:142); > `negatif: kunci` > `B-06 kunci dicabut` (:213), `approvedAt setelah kunci dirotasi` (:219), `approvedAt sebelum kunci dibuat` (:228). B-05, B-06, T-12.
  - Tanda tangan baru ditolak: `crypto/penandatangan.test.ts` > `siapkanPenandatangan` > `galat bila kunci ada tetapi dirotasi atau dicabut` (:83), berkas sementara; `data/pengesahan.test.ts` > `isiTransaksiSahkan` > `kunci DB tidak ada atau bukan AKTIF ditolak tanpa updateMany dan audit` (:113), transaksi tiruan. A-10.
  - Satu AKTIF di keyring: `crypto/keyring.test.ts` > `parseKeyring` > `menolak: %s`, kasus `dua aktif` (:59); > `siklus kunci` > `menolak: cabut dua kali, cabut id tak dikenal, putar tanpa aktif, tambah saat sudah ada aktif` (:106). T-08.
  - Indeks unik parsial di basis data: tidak ada uji otomatis; hanya probe manual P07 (M-01).
  - Tidak ada uji ujung ke ujung dengan basis data nyata. "Pengesahan baru memakai kunci baru" belum diuji (tabel skenario bagian 4).

### 10.4 Keputusan K-10 (K-B3): akar kepercayaan kunci publik

| Alternatif | Akibat |
|---|---|
| (a) Tabel `signing_keys` di basis data saja | Penyerang yang bisa menulis ke basis data cukup menyisipkan kunci publik miliknya lalu menandatangani versi palsu, sehingga tanda tangan tidak menambah apa pun dibanding HMAC |
| (b) Keyring berkas JSON berisi kunci publik saja, di luar basis data dan di luar repository (`KYRION_KEYRING_FILE`); baris `signing_keys` untuk kunci yang dirujuk versi harus sama dengan entri keyring | Verifikasi memakai kunci publik dari keyring |

**Keputusan.** (b). Saat verifikasi, baris `signing_keys` untuk kunci yang dirujuk versi harus sama dengan entri keyring dalam lima hal: kunci publik, status, `dibuatPada`, `dirotasiPada`, `dicabutPada` (stempel waktu sama sampai milidetik). Bila berbeda, hasilnya "kunci tidak sinkron" (gagal tertutup). Baris lain di tabel tidak dibandingkan.

**Operasi operator** (`prisma/kelola-kunci.ts` buat, putar, cabut):
1. Tulis kunci privat dulu.
2. Dalam satu transaksi basis data, ubah tabel.
3. Keyring ditulis TERAKHIR secara atomik (tmp lalu rename).

| Kegagalan | Perilaku |
|---|---|
| Sebelum keyring ditulis | Rollback dan hapus kunci privat yang dibuat proses itu |
| Setelah keyring ditulis | `KeadaanTidakPasti`; tidak ada perubahan atau penghapusan otomatis; operator memulihkan manual |

**Peninjauan dan bukti K-10.**

- **Ditinjau ulang bila:** aplikasi berjalan di lebih dari satu instance sehingga keyring harus dibagi; atau keyring terbukti berubah tanpa operator; atau registri pindah ke layanan lain.
- **Konsekuensi:** kegagalan setelah keyring ditulis menghasilkan `KeadaanTidakPasti` dan pemulihan manual; tidak ada pemulihan otomatis (bagian 10.4 dan 10.6).
- **Bukti:** (jalur relatif ke `apps/web/lib/`, baris pada commit `bc1d3d5`)
  - Fungsi murni: `crypto/verifikasi-pengesahan.test.ts` > `negatif: kunci` > `B-07 kunci ada di tabel tetapi tidak di keyring` (:235), `kunci ada di keyring tetapi tidak di tabel` (:239), `kunci publik tabel berbeda dari keyring` (:243), `status tabel berbeda dari keyring` (:249), `status tabel tidak dikenal` (:253), `rotatedAt tabel berbeda dari dirotasiPada keyring (1 ms)` (:257), `revokedAt tabel berbeda dari dicabutPada keyring (1 ms)` (:264), `createdAt tabel berbeda dari dibuatPada keyring -> kunci-tidak-sinkron` (:271). B-07, T-12.
  - Berkas sementara: `crypto/keyring.test.ts` > `berkas keyring` > `berkas tidak ada adalah galat, bukan keyring kosong` (:181), `berkas rusak adalah galat` (:185), `tulis lalu baca kembali sama, dan tidak meninggalkan berkas sementara` (:190), `menolak menulis keyring tidak valid dan tidak mengubah berkas lama` (:198). T-08.
  - Basis data tiruan: `crypto/operasi-kunci.test.ts` > `kegagalan di tengah` > `tulisKeyring gagal di dalam tx: DB rollback, privat baru dihapus, keyring lama utuh` (:312), `commit gagal setelah keyring ditulis: keyring tidak diubah, privat tidak dihapus, galat tidak pasti` (:341). T-09.
  - Tidak ada uji otomatis dengan basis data nyata, untuk pemulihan manual, atau bahwa baris lain di tabel tidak dibandingkan.

### 10.5 Keputusan K-11 (K-T3-5): hash kata sandi scrypt dipensiunkan

**Konteks.** `lib/crypto/password.ts` (hash scrypt kata sandi Admin) adalah bagian krip-0.2. Login Kyrion sekarang hanya OTP (Better Auth), dan tidak ada kode yang memanggil `password.ts`.

| Kriteria | (a) Pertahankan `password.ts` walau tidak dipakai | **(b) Hapus dari cabang kerja (dipilih)** |
|---|---|---|
| Permukaan kode kriptografi | Tetap ada tanpa fungsi | Berkurang |
| Keterlacakan bukti krip-0.2 | Utuh | Tetap utuh di tag `krip-0.2` |

**Keputusan.** (b), dihapus di commit `50a7c42` bersama pemeriksa berkas lama (`VerifyForm`, `VerifyResult`, `verify-form`). Alasan: kode kriptografi mati menambah permukaan tanpa fungsi (YAGNI). Bukti krip-0.2 tetap utuh di tag `krip-0.2`. Kolom `Account.password` (`String?`, skema inti Better Auth) tetap ada dan tidak dipakai; tidak ada migrasi.

### 10.6 Keterbatasan yang diketahui (Tugas 3)

- CHECK di basis data menjaga bentuk data, bukan transisi status; akar kepercayaannya keyring.
- Di Windows, mode berkas `0o600` tidak ditegakkan; folder kunci dilindungi dengan ACL (hanya akun pengguna). Di server, kunci masuk lewat volume atau secret, tidak pernah ke image Docker.
- Tanda tangan ulang setelah pencabutan kunci belum ada; versi yang ditandatangani kunci dicabut menjadi "tidak cocok". Rencananya di v1.0, tetapi di v1.0 juga tidak dibuat (`EVALUASI.md` bagian 8).
- Versi Sah dari seed tidak berberkas dan tidak bertanda tangan; seed tidak diubah. Pemeriksa melaporkannya "tidak bertanda tangan", tidak pernah "asli dan sah".
- Satu PDF yang sama bisa melekat pada beberapa versi; pemeriksa memberi satu hasil per versi kandidat tanpa agregasi.
- Versi Sah dengan tanggal berlaku di masa depan tetap dilabeli "asli dan sah".
- Tidak ada pemulihan otomatis setelah kegagalan sesudah keyring ditulis.

### 10.7 Pemetaan ke rubrik R3 (Tugas 3)

Bagian A = F-32 (tanda tangan pengesahan). Bagian B = F-33 (verifikasi berkas) dan pengelolaan kunci. Nomor skenario (A-xx, B-xx) ada di tabel-skenario-krip-0.3.md.

| Kriteria | Dijawab di |
|---|---|
| A1 Integrasi kunci publik ke alur utama | `docs/kriptografi/alur-tanda-tangan.md` bagian 1 dan 1.2 (pengesahan versi F-32, isi payload); bagian 10.1 dan 10.4 dokumen ini |
| A2 Peran kunci dan alur data | `docs/kriptografi/peran-kunci.md` (tabel peran kunci, pemisahan kunci per tujuan); `docs/kriptografi/alur-tanda-tangan.md` (alur data pengesahan dan verifikasi) |
| A3 Skenario uji alur utama | `docs/kriptografi/tabel-skenario-krip-0.3.md` bagian 1, skenario A-01 sampai A-10; `docs/kriptografi/bukti/krip-0.3-vitest.txt` |
| B1 Rancangan fitur berbasis kebutuhan | `docs/kriptografi/rancangan-fitur-f33.md` bagian 1 sampai 4 (masalah, pengguna, ancaman, cara kerja) |
| B2 Keputusan desain dan alternatif | Bagian 10.1 sampai 10.4 dokumen ini (alternatif, keputusan, pemicu peninjauan ulang, bukti); keterbatasan di 10.6 |
| B3 Implementasi fitur dan pengelolaan kunci | `docs/kriptografi/rancangan-fitur-f33.md` bagian 5 dan 6 (akar kepercayaan, kompromi kunci); `docs/kriptografi/alur-tanda-tangan.md` bagian 2 (F-33); operasi operator di bagian 10.4 dokumen ini |
| B4 Uji fitur | `docs/kriptografi/tabel-skenario-krip-0.3.md` bagian 1 (B-01 sampai B-09), bagian 2 (uji manual), bagian 4 (batas tingkat bukti); berkas di `docs/kriptografi/bukti/` |

Batas bukti: tidak ada uji ujung ke ujung 'cabut lalu verifikasi' dan 'pengesahan baru memakai kunci baru' (tabel-skenario-krip-0.3.md bagian 4; rancangan-fitur-f33.md bagian 6.4).

## 11. v1.0: verifikasi di indexer (Paket 4b)

Penomoran melanjutkan K-11. Bagian ini hanya memuat keputusan kriptografi yang timbul dari F-44 (indexing otomatis);
keputusan model dan embedding ada di [ADR-0002](docs/adr/0002-model-llm-gemini.md).

| # | Keputusan | Pilihan |
|---|---|---|
| K-12 | Kunci yang dipegang indexer untuk verifikasi sebelum indeks | Kunci induk HMAC sebagai berkas secret baca-saja, ditambah keyring; indexer memeriksa sidik (F-30), HMAC (F-31), dan Ed25519 (F-32) |

### 11.1 Keputusan K-12: indexer memegang kunci induk (baca-saja)

**Konteks.** F-44 butir 2 mensyaratkan sidik, tag integritas, dan tanda tangan diverifikasi sebelum versi diindeks.
Indexer (`services/ai/kyrion_indexer`) berjalan sebagai proses Python terpisah dengan peran DB `kyrion_indexer`.
Peran itu hanya bisa membaca kolom verifikasi `versions` dan tabel `signing_keys`; kunci induk HMAC dan keyring
adalah berkas di luar basis data, jadi indexer hanya bisa memeriksa tag integritas bila berkas itu diberikan kepadanya.

| Alternatif | Akibat |
|---|---|
| (a) Indexer memegang kunci induk sebagai secret baca-saja dan memeriksa ketiganya | Hasil sama dengan F-33: versi diindeks hanya bila dua kunci berbeda (kunci induk HMAC dan kunci publik Ed25519) sama-sama lolos |
| (b) Indexer hanya memeriksa sidik dan Ed25519 (tanpa kunci induk) | Tidak ada rahasia tambahan di indexer, tetapi kalimat F-44 butir 2 ("tag integritas") tidak terpenuhi, dan hasilnya bisa berbeda dari F-33 untuk versi yang tag HMAC-nya rusak tetapi tanda tangannya sah |
| (c) Verifikasi hanya di web app (saat pengesahan dan unduh); indexer memercayai isi antrean | Indexer tidak punya pertahanan sendiri bila antrean atau berkas storage diubah sesudah pengesahan; kegagalan verifikasi tidak tercatat di sisi indexer |

**Keputusan.** (a). Indexer memeriksa dengan urutan yang sama dengan `periksaKandidat` di `verifikasi-pengesahan.ts`
(integritas: sidik dan HMAC; kelengkapan tanda tangan; keyring dan `kunciSinkron`; `kunciBolehMemverifikasi`;
Ed25519), gagal tertutup di tiap langkah, dengan kode alasan yang sama dengan sisi TypeScript. Implementasi:
`services/ai/kyrion_indexer/verifikasi.py` dan `kanonis.py`. Kunci induk dibaca dari berkas yang lokasinya di
`KYRION_MASTER_KEY_FILE` (storage dan keyring dipasang baca-saja), isinya tidak pernah dicatat, dan `repr`
konfigurasi tidak memuatnya. Verifikasi gagal berarti pekerjaan `GAGAL` dan satu baris audit `GAGAL_VERIFIKASI`
(pelaku NULL; `keterangan` hanya kode alasan), tanpa percobaan ulang dan tanpa potongan.

**Peninjauan dan bukti K-12.**

- **Ditinjau ulang bila:** indexer dipindah ke host lain dari web app; atau F-34 dikerjakan; atau kunci induk dipindah
  ke secret manager.
- **Konsekuensi:**
  - Kunci induk ada di dua proses (web app dan indexer). Proses indexer mem-parse PDF dan memanggil API luar, jadi
    kompromi indexer membuka kunci induk HMAC. Kunci privat tanda tangan tidak ada di indexer, sehingga indexer
    tidak bisa membuat pengesahan, hanya memeriksanya.
  - Kanonikalisasi dan HKDF ada dua implementasi (TypeScript dan Python). Kesamaannya dijaga uji vektor lintas bahasa:
    `apps/web/lib/crypto/vektor-lintas-bahasa.test.ts` membangkitkan dan membandingkan
    `services/ai/tests/vektor/pengesahan-v1.json` (commit `42124b3`), dan `services/ai/tests/test_vektor_lintas_bahasa.py`
    memeriksa Python terhadap berkas yang sama. Kunci di vektor sintetis, bukan kunci asli.
  - Commit `ef3a244` menambah pemanggilan `enqueueIndeks` di `isiTransaksiSahkan` (`apps/web/lib/data/pengesahan.ts`;
    dua baris tambahan: satu impor, satu pemanggilan). Bukti uji kriptografi di `docs/kriptografi/bukti/` dibuat
    sebelum perubahan itu. Uji ulangnya untuk v1.0 ada di `EVALUASI.md` bagian 4.
- **Bukti:** `services/ai/tests/test_verifikasi.py`, `test_vektor_lintas_bahasa.py`, dan `test_pipeline.py`
  (kasus tolak dari vektor TypeScript, termasuk kunci tidak sinkron, kunci dicabut, dan berkas diubah satu bita; versi
  gagal verifikasi menghasilkan `GAGAL` dan audit dalam satu transaksi). Commit `eaa15a9` (verifikasi) dan `653697f` (pipeline).
  Uji integrasi dengan PostgreSQL nyata dijalankan Arif di basis sementara (angka di `AI_LOG.md`).

## 12. v1.0: ringkasan mekanisme dan penyimpanan kode masuk

### 12.1 Semua mekanisme di v1.0

| Jalur data | Mekanisme | Parameter | Standar | Pustaka | Keputusan |
|---|---|---|---|---|---|
| Berkas PDF versi (F-05, F-12, F-30) | SHA-256 | Keluaran 256 bit, ditulis hex | FIPS 180-4 | `node:crypto`; `hashlib` di pengindeks | F-30, `krip-0.1` |
| Catatan versi (F-31) | HMAC-SHA256 atas bentuk kanonis | Kunci 32 byte, tag 256 bit, format `v1$` + hex | RFC 2104, vektor RFC 4231 | `node:crypto`; `hmac` di pengindeks | K-1 sampai K-5 |
| Kunci HMAC catatan versi | HKDF-SHA256 | Salt kosong, `info` = `kyrion v0.2 version-mac`, keluaran 32 byte | RFC 5869 | `node:crypto`; di pengindeks ditulis di atas `hmac` menurut RFC 5869, dijaga vektor uji (KR-13) | K-4 |
| Pengesahan versi (F-13, F-32) | Ed25519 | Tanda tangan 64 byte, domain `kyrion/pengesahan-versi/v1` | RFC 8032 | `node:crypto`; `cryptography` di pengindeks | K-7, K-8 |
| Kunci publik penandatangan (F-33) | Keyring di luar basis data; ID kunci dari SHA-256 | 32 hex pertama (128 bit) dari SHA-256 atas SPKI DER | FIPS 180-4; siklus hidup kunci NIST SP 800-57 Bagian 1 | `node:crypto`; `cryptography` di pengindeks | K-9, K-10 |
| Verifikasi sebelum diindeks (F-44) | SHA-256, HMAC-SHA256, dan Ed25519 yang sama | Sama dengan di atas | Sama dengan di atas | `hashlib`, `hmac`, `cryptography` | K-12 |
| Potongan dokumen, `chunk_hash` (F-44) | SHA-256 tanpa kunci | Keluaran 256 bit, atas teks UTF-8 | FIPS 180-4 | `hashlib`; CHECK di PostgreSQL | Bagian 12.2 |
| Kode masuk (F-20) | HMAC-SHA256 | Kunci 32 byte, keluaran 256 bit | RFC 2104 | `node:crypto` | K-13 |
| Cookie sesi (F-20) | HMAC-SHA256 atas token sesi | Kunci `BETTER_AUTH_SECRET`, keluaran 256 bit | RFC 2104 | Better Auth | Bawaan pustaka |
| Email kode masuk ke Mailtrap (F-50) | HTTPS | Pengaturan TLS bawaan Node, pengalihan ditolak | RFC 8446 (TLS 1.3), RFC 5246 (TLS 1.2) | `fetch` bawaan Node | Tidak ada pilihan khusus |
| Peramban ke server (N-13) | HTTPS | TLS 1.2 dan 1.3, ECDHE dengan AES-GCM atau ChaCha20-Poly1305 | RFC 8446, RFC 5246 | Nginx | `deploy/nginx/kyrion.app.conf` |
| Cadangan harian: basis data, PDF, dan kunci | Enkripsi age ke penerima X25519, isinya ChaCha20-Poly1305 | Kunci publik penerima di `deploy/backup/age-recipient.txt`; kunci privatnya tidak disimpan di server | Spesifikasi age v1 (age-encryption.org/v1) | age | `deploy/backup/backup.sh` |

Di aplikasi, isi dokumen tidak dienkripsi karena umum bagi sivitas (bagian 1.3). Yang terenkripsi adalah salinannya di cadangan.

### 12.2 `chunk_hash`: SHA-256 tanpa kunci

- **Kapan dipakai:** pengindeks menghitungnya saat menyimpan potongan, dan asisten menghitung ulang setiap kali mengambil potongan. Yang tidak cocok dibuang. Basis data memeriksanya juga lewat CHECK.
- **Yang dideteksi:** isi potongan yang berubah atau rusak tanpa hash-nya ikut dihitung ulang.
- **Yang tidak dideteksi:** penyerang yang bisa menulis ke tabelnya, karena hash tanpa kunci bisa dihitung siapa saja. Yang membatasinya hak basis data: hanya peran `kyrion_indexer` dan pemilik basis data yang bisa menulis.
- **Kenapa tanpa kunci:** HMAC mengharuskan layanan asisten memegang kunci rahasia, padahal layanan itu memproses pertanyaan pengguna dan teks dari luar. Potongan juga bisa dibuat ulang dari PDF yang sudah diverifikasi.

### 12.3 Keputusan K-13: penyimpanan kode masuk

Mekanisme ini dibuat di PAW `v0.3` dan baru dicatat sebagai keputusan kriptografi di v1.0. Kodenya tidak diubah.

**Konteks.** Kode masuk 8 digit hanya punya 100 juta kemungkinan, berlaku 5 menit, dan paling banyak dicoba 3 kali. Yang dilindungi: orang yang bisa membaca basis data tidak boleh langsung mendapat kode yang masih berlaku.

| Alternatif | Akibat |
|---|---|
| (a) Kode disimpan apa adanya | Pembaca basis data langsung bisa masuk sebagai siapa pun yang sedang meminta kode |
| (b) SHA-256 tanpa kunci | 100 juta kemungkinan bisa dicoba semua dalam waktu singkat, jadi kodenya tetap ketemu |
| (c) scrypt dengan salt | Lebih lambat ditebak, tetapi ruang kodenya tetap kecil dan setiap login menjadi berat |
| **(d) HMAC-SHA256 dengan kunci di luar basis data (dipilih)** | Tanpa kuncinya, tebakan tidak bisa dicocokkan dari isi basis data saja |

**Keputusan.** (d). Kuncinya HMAC-SHA256 dari `BETTER_AUTH_SECRET` dengan label tetap `kyrion-otp-v1` (`apps/web/lib/auth/otp.ts`). Labelnya membuat kunci ini berbeda dari kunci lain yang berasal dari rahasia yang sama. Kode dibandingkan oleh Better Auth dengan perbandingan waktu konstan.

**Kenapa bukan HKDF seperti K-4.** Rahasianya disyaratkan minimal 32 karakter dan hanya satu kunci 32 byte yang diturunkan, jadi satu HMAC dengan label sudah memisahkan tujuannya. Kekurangannya, cara ini tidak seragam dengan F-31 dan bukan KDF yang dibakukan. Kode aplikasi sudah dibekukan, jadi penyeragaman ke HKDF dicatat sebagai arah perbaikan.

**Peninjauan dan bukti K-13.**

- **Ditinjau ulang bila:** kode masuk diganti kredensial yang berlaku lama, atau ada kunci lain yang diturunkan dari rahasia yang sama.
- **Konsekuensi:** orang yang memegang basis data dan `BETTER_AUTH_SECRET` sekaligus tetap bisa menebak kodenya. Mengganti rahasia itu membuat semua sesi dan kode yang sedang berlaku tidak bisa dipakai.
- **Batas:** panjang rahasianya diperiksa saat autentikasi disiapkan, tetapi keacakannya tidak.
- **Bukti:** `apps/web/lib/auth/otp.test.ts` (KR-12) menguji fungsinya, bukan isi basis data.

### 12.4 Rujukan tambahan

- FIPS 180-4 (SHA-256), RFC 8032 (Ed25519), RFC 8446 (TLS 1.3), RFC 5246 (TLS 1.2).
- NIST SP 800-57 Bagian 1 (siklus hidup dan pemisahan kunci).
