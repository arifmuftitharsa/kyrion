# Riwayat Kriptografi per tag

Rancangan dan hasil uji saat tiap tag dikumpulkan, dari `krip-0.1` sampai `krip-0.3`. Keadaan v1.0 ada di [README](README.md).

## krip-0.1: sidik berkas (F-30)

Komponen yang dikerjakan: sidik data berkas versi regulasi (fitur F-30), berupa SHA-256 di `apps/web/lib/crypto/fingerprint.ts`.

### Kebutuhan keamanan data

| Data | Tujuan keamanan | Prioritas | Kebutuhan yang dapat diuji | Ditangani di |
| --- | --- | --- | --- | --- |
| Berkas versi regulasi | Integritas (deteksi perubahan) | Tinggi (bila isinya berubah diam-diam, pengguna mengikuti aturan yang salah) | `verifyFingerprint` mengembalikan `false` jika data berubah satu byte atau format sidik tidak valid, dan melempar `InputTooLargeError` jika input melebihi 10 MB. | T1 |
| Metadata status versi | Integritas dan autentisitas | Sedang (bila statusnya tertukar, regulasi usang bisa dikira masih berlaku) | Sistem menolak pembaruan metadata jika verifikasi HMAC atas metadata gagal. | T2 (rencana) |
| Kredensial admin | Kerahasiaan dan autentisitas | Tinggi (bila bocor, orang luar bisa mengubah isi aturan) | Sistem menolak sesi masuk dan mengembalikan status 401 bila kombinasi identitas dan hash kata sandi (scrypt + salt acak) tidak cocok. | T2/T3 (rencana) |
| Log audit | Integritas | Sedang (bila riwayat bisa diubah, jejak manipulasi hilang) | Verifikasi rantai hash gagal bila satu entri diubah atau dihapus. | T2/T3 (rencana) |

Hash tanpa kunci (seperti SHA-256) hanya bisa mendeteksi apakah data pernah berubah, tetapi tidak bisa membuktikan siapa yang mengubahnya, karena siapa pun bisa menghitung ulang hash baru. Pembuktian asal-usul dan keaslian pembuat data (autentisitas) baru terjamin ketika ditambahkan kunci rahasia, misalnya lewat HMAC atau tanda tangan digital.

Batas Tugas 1: yang dikerjakan baru fungsi sidik dan verifikasinya beserta tes. Penyimpanan sidik di database dan pemanggilan dari alur unggah berkas dikerjakan di tugas berikutnya.

### Rancangan komponen sidik berkas

- Masukan, proses, keluaran: bytes berkas (`Uint8Array`, maksimum 10 MB) -> SHA-256 -> string hex huruf kecil sepanjang 64 karakter. `verifyFingerprint` menerima bytes dan sidik yang diharapkan, lalu mengembalikan `true` hanya jika keduanya sama persis.
- Hex adalah encoding, bukan enkripsi: hex hanya cara menulis byte sebagai teks, dan siapa pun bisa membalikkannya tanpa kunci. Keamanan sidik berasal dari sifat SHA-256 yang satu arah dan tahan tabrakan, bukan dari kerahasiaan hex.
- Alasan memakai `node:crypto`: pustaka bawaan Node.js yang terpelihara dan memakai OpenSSL di belakangnya, sehingga tidak perlu dependensi tambahan dan tidak ada algoritma buatan sendiri.
- Perbandingan memakai `timingSafeEqual` (waktu konstan) dan format sidik divalidasi lebih dulu, sehingga input salah format gagal tertutup (`false`) dan tidak memicu galat tak terduga.
- Sumber keacakan: SHA-256 tidak membutuhkan kunci, jadi Tugas 1 tidak memakai nilai acak. Nilai rahasia di tugas berikutnya (kunci HMAC, nonce) akan dibangkitkan dengan CSPRNG (`crypto.randomBytes`), bukan `Math.random`.
- Sandi klasik hanya bahan belajar dan tidak dipakai untuk melindungi data produk.

### Cara menjalankan tes

Dari klon bersih, jalankan di folder `apps/web` (bukan di root repo):

```bash
cd apps/web
npm install
npm test
```

Cuplikan keluaran (11 tes lulus):

```
 RUN  v5.0.4 C:/Projects/kyrion/apps/web

 ✓ lib/crypto/fingerprint.test.ts (11 tests) 10ms
   ✓ fingerprint (4)
     ✓ menghasilkan SHA-256 sesuai vektor uji resmi FIPS 180-2 untuk "abc" 1ms
     ✓ menghasilkan SHA-256 yang benar untuk input kosong 0ms
     ✓ menerima input tepat sebesar MAX_INPUT_BYTES 7ms
     ✓ melempar InputTooLargeError untuk input sebesar MAX_INPUT_BYTES + 1 0ms
   ✓ verifyFingerprint (7)
     ✓ mengembalikan true untuk data asli dan false bila satu byte diubah 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: string bukan hex (64 karakter z) 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex 63 karakter 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex 65 karakter 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex huruf besar dari hash yang benar 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: string kosong 0ms
     ✓ melempar InputTooLargeError (bukan mengembalikan false) untuk data di atas MAX_INPUT_BYTES 0ms

 Test Files  1 passed (1)
      Tests  11 passed (11)
```

### Status per v0.2

Bagian Kriptografi di atas dibekukan sebagai v0.1. Per v0.2, kata sandi akun Admin disimpan sebagai hash scrypt dengan salt acak (`lib/crypto/password.ts`), dan sidik SHA-256 (`fingerprint`) dipakai saat unggah berkas versi (dicatat di `file_sha256`) dan saat unduh (dicocokkan ulang sebelum dikirim).

Jumlah uji otomatis:

- Pada tag v0.2: 106 uji Vitest di 12 berkas (rincian di [Tugas 2](../tugas-2/README.md), bagian 6).
- Setelah krip-0.2: 17 berkas uji, 192 lulus, 2 dilewati (194), keluaran `npm test` dari `apps/web` pada 1 November 2026. Dua uji yang dilewati adalah uji izin POSIX yang tidak berjalan di Windows.

## krip-0.2: integritas catatan versi (F-31)

Komponen yang dikerjakan: integritas catatan versi (fitur F-31), berupa tag HMAC-SHA256 di kolom `versions.integrity_tag`, kode di `apps/web/lib/crypto/` (`kanonis.ts`, `mac.ts`, `kunci.ts`, `verifikasi.ts`, `data-terlindung.ts`).

### Ringkasan

F-31 menutup celah pada F-30: hash polos `file_sha256` tidak melindungi dari penyerang yang bisa menulis ke basis data dan ke `storage/`, karena PDF dan hash-nya bisa diganti bersamaan. Tag HMAC-SHA256 atas tujuh field versi (id, regulation_id, version_number, effective_date, file_sha256, file_name, file_size) dihitung dengan kunci yang disimpan di luar basis data dan di luar repository. Saat unduh PDF, hash berkas dihitung ulang dan tag diperiksa sebelum satu byte pun dikirim; galat apa pun berarti berkas tidak dikirim (gagal tertutup).

### Cara menjalankan uji

Dari folder `apps/web`:

```bash
npx vitest run lib/crypto
npm test
```

### Sambungan Tugas 1 ke Tugas 2

| Komponen Tugas 1 (fingerprint F-30) | Komponen Tugas 2 (HMAC F-31) | Titik sambungan | Uji yang melintasi sambungan |
|---|---|---|---|
| Hash saat unggah: `fingerprint` | `file_sha256` menjadi salah satu field yang ditandatangani | `app/admin/regulasi/[slug]/versi/actions.ts` (`bacaUnggahan`) lalu `lib/data/versions.ts` (`createVersion`, `updateDraftVersion`) dan `lib/crypto/data-terlindung.ts` (`dataTerlindungDariBaris`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > meloloskan data, berkas, dan tag asli`; `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila field fileSha256 diubah` |
| Cek hash saat unduh: `verifyFingerprint` | Pemeriksaan tag, dijalankan setelah hash cocok | `lib/crypto/verifikasi.ts` (`periksaIntegritasVersi`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila hanya byte PDF yang diganti (langkah verifyFingerprint)`; `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila PDF dan fileSha256 diganti bersamaan dengan tag lama` |
| Batas ukuran: `MAX_INPUT_BYTES`, `InputTooLargeError` | Galat itu dibungkus menjadi `IntegritasGagal` | `lib/crypto/verifikasi.ts` (`periksaIntegritasVersi`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > membungkus galat internal: berkas melebihi batas (InputTooLargeError)` |
| Respons unduhan PDF | Verifikasi tag sebelum `Response` dibuat | `lib/unduhan-pdf.ts` (`responsPdf`) lalu `lib/integritas-versi.ts` (`periksaBerkasVersi`) | `e2e/penerbitan.spec.ts > unduhan sama persis dengan berkas yang disahkan, dan ditolak bila isi di disk berubah (F-05, F-30)`; hasil uji manual ada di [docs/kriptografi/integritas-versi.md](integritas-versi.md) |

### Dokumen terkait

- [docs/kriptografi/integritas-versi.md](integritas-versi.md): tujuan, format kanonis dan tag, penanganan kunci, galat, dan keterbatasan.
- [docs/kriptografi/tabel-skenario.md](tabel-skenario.md): tabel skenario uji beserta hasilnya dari `vitest.txt`.
- [KEPUTUSAN.md](../../KEPUTUSAN.md): keputusan rancangan Tugas 2.

Keterbatasan Windows: bit izin POSIX tidak berlaku di Windows, sehingga pemeriksaan izin berkas kunci dilewati dan pembatasan akses bergantung pada ACL folder.

## krip-0.3: tanda tangan pengesahan dan pemeriksaan berkas (F-32, F-33)

### Ringkasan

- **F-32**: tanda tangan digital Ed25519 (`node:crypto`) dibuat saat pengesahan versi.
- **F-33**: halaman `/admin/verifikasi` (hanya Admin) untuk memeriksa berkas PDF terhadap versi yang tercatat.
- **Siklus hidup kunci** (buat, putar, cabut) dijalankan lewat skrip operator.

### Cara menjalankan uji

Dari folder `apps/web`:

```bash
npx vitest run lib/crypto lib/data app/admin/verifikasi
npm test
```

Perintah `npx vitest run lib/crypto lib/data app/admin/verifikasi` di atas ikut menjalankan uji akses PAW (`regulations` dan `users`), sehingga angkanya berbeda dari berkas bukti.

Perintah yang menghasilkan `krip-0.3-vitest.txt`:

```bash
npx vitest run lib/crypto app/admin/verifikasi lib/data/audit.test.ts lib/data/penandatangan-env.test.ts lib/data/pengesahan.test.ts lib/data/sesi.test.ts lib/data/versi-tulis.test.ts lib/data/versions.test.ts lib/data/verifikasi-berkas.test.ts --reporter=verbose
```

Hasil, hanya dari berkas bukti yang dijalankan Arif (`krip-0.3-vitest.txt` pada 26 November 2026; `krip-0.3-pemeriksaan.txt` pada 15 November 2026):

- [krip-0.3-vitest.txt](bukti/krip-0.3-vitest.txt): 20 berkas, 271 lulus, 3 dilewati (274).
- [krip-0.3-pemeriksaan.txt](bukti/krip-0.3-pemeriksaan.txt): `tsc` dan lint keluar 0; `npm test` 56 berkas, 679 lulus, 3 dilewati (682).

Tiga uji yang dilewati: dua di `kunci.test.ts` dan satu di `penandatangan.test.ts`. Ketiganya uji izin POSIX yang tidak berjalan di Windows.

### Fitur dan bukti

| Fitur | Berkas kode utama | Dokumen | Bukti |
|---|---|---|---|
| F-32 tanda tangan pengesahan | `lib/crypto/tanda-tangan.ts`, `lib/crypto/payload-pengesahan.ts`, `lib/crypto/penandatangan.ts`, `lib/data/pengesahan.ts` | [alur-tanda-tangan.md](alur-tanda-tangan.md), [tabel-skenario-krip-0.3.md](tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](bukti/krip-0.3-vitest.txt) |
| F-33 halaman `/admin/verifikasi` | `lib/crypto/verifikasi-pengesahan.ts`, `lib/data/verifikasi-berkas.ts`, `app/admin/verifikasi/`, `components/FormPeriksaBerkas.tsx` | [alur-tanda-tangan.md](alur-tanda-tangan.md), [tabel-skenario-krip-0.3.md](tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](bukti/krip-0.3-vitest.txt); tangkapan layar `krip-0.3-k6-*.png` di [docs/kriptografi/bukti](bukti) |
| Siklus hidup kunci | `prisma/kelola-kunci.ts`, `lib/crypto/operasi-kunci.ts`, `lib/crypto/keyring.ts` | [peran-kunci.md](peran-kunci.md), [tabel-skenario-krip-0.3.md](tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](bukti/krip-0.3-vitest.txt); `krip-0.3-k3-probe.txt` dan `krip-0.3-k4-keyring.json` di [docs/kriptografi/bukti](bukti) |

### Dokumen terkait

- [KEPUTUSAN.md](../../KEPUTUSAN.md), bagian 10: keputusan rancangan Tugas 3.
- [docs/kriptografi/peran-kunci.md](peran-kunci.md)
- [docs/kriptografi/alur-tanda-tangan.md](alur-tanda-tangan.md)
- [docs/kriptografi/tabel-skenario-krip-0.3.md](tabel-skenario-krip-0.3.md)
- [docs/kriptografi/bukti](bukti): berkas bukti keluaran perintah dan tangkapan layar.

### Keterbatasan

Ringkasan; daftar lengkap di [KEPUTUSAN.md](../../KEPUTUSAN.md), bagian 10.6:

- Mode berkas `0o600` tidak ditegakkan di Windows; folder kunci dilindungi dengan ACL.
- Tanda tangan ulang setelah pencabutan kunci belum ada, juga di v1.0.
- Versi Sah dari seed tidak berberkas dan tidak bertanda tangan.
- Tidak ada pemulihan otomatis setelah kegagalan sesudah keyring ditulis.

### Penggunaan AI

Kode krip-0.3 ditulis oleh Claude Code berdasarkan rencana yang saya telaah terlebih dahulu. Saya menjalankan `tsc`, lint, uji otomatis, dan uji manual sendiri; bukti hanya berasal dari perintah yang saya jalankan. Rinciannya ada di [AI_LOG.md versi lengkap](https://github.com/arifmuftitharsa/kyrion/blob/4db30c0/AI_LOG.md), entri [KRIP] K1 sampai K7.
