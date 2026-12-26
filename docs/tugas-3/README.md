# Tugas 3: API, autentikasi OTP, dan keamanan (v0.3)

Yang dibangun dan hasil uji pada tag [`v0.3`](https://github.com/arifmuftitharsa/kyrion/tree/v0.3). Keadaan sekarang ada di [README](../../README.id.md).

**Yang dibangun**

- **API v1** dengan kontrak OpenAPI di [docs/api/openapi.yaml](../api/openapi.yaml) (catatan desain: [docs/api/catatan-desain.md](../api/catatan-desain.md)): daftar regulasi, detail, versi berlaku pada tanggal tertentu, pengesahan versi (Admin), daftar sesi, pencabutan sesi milik sendiri, serta enam operasi kategori: daftar berpaginasi dan tambah (`GET`, `POST /categories`, khusus Admin); detail, ganti nama, dan hapus (`GET`, `PATCH`, `DELETE /categories/{id}`, khusus Admin); dan daftar regulasi per kategori (`GET /categories/{id}/regulations`, untuk pengguna yang sudah masuk). Galat memakai `application/problem+json`.
- **Autentikasi OTP email akun kampus** (Better Auth), peran Sivitas dan Admin, dan sesi di basis data dengan kepemilikan sesi: pengguna hanya dapat melihat dan mencabut sesinya sendiri.
- **Keamanan OWASP Top 10:2025**: kontrol akses di server pada halaman, Server Action, dan Route Handler; pemeriksaan Origin; allowlist endpoint auth; log audit. Kategori, kontrol, bukti, dan risiko sisa ada di [docs/keamanan.md](../keamanan.md).

**Pengujian.** `npm test` dari `apps/web` pada 15 November 2026, tanggal menurut commit `760ec79` karena berkas keluarannya hanya mencatat jam mulai (keluaran lengkap: [security/bukti/vitest-akses-v0.3.txt](../../security/bukti/vitest-akses-v0.3.txt)): 63 berkas uji lulus (63), 892 uji lulus, 3 dilewati (total 895), Vitest 5.0.4. Tiga uji yang dilewati adalah uji izin berkas POSIX (`it.skipIf(!POSIX)` di `lib/crypto/kunci.test.ts` dan `lib/crypto/penandatangan.test.ts`) yang tidak berjalan di Windows. `npm test` diulang Arif pada 26 November 2026, mulai 14:39:14 (keluaran lengkap: [security/bukti/vitest-penuh-2026-11-26.txt](../../security/bukti/vitest-penuh-2026-11-26.txt)): 64 berkas uji lulus (64), 893 uji lulus, 3 dilewati (total 896).

**Dokumen dan bukti:** [docs/keamanan.md](../keamanan.md), [security/access-tests-v0.3.md](../../security/access-tests-v0.3.md), dan berkas bukti di [security/bukti/](../../security/bukti/).

**Menjalankan bukti dinamis.** Skrip [security/uji-akses-v0.3.ps1](../../security/uji-akses-v0.3.ps1) memakai Windows PowerShell 5.1 dan `curl.exe` terhadap dev server (bawaan `http://localhost:3000`). Satu tahap per eksekusi, dipilih dengan `-Peran`: `anonim`, `sivitas`, `admin`, `503`, atau `pemilik`. ID uji diberikan lewat `-Slug`, `-VersiSah`, `-VersiDraf`, dan `-VersiLain` (versi milik regulasi lain); parameter yang dibutuhkan tiap tahap ada di komentar kepala skrip.

- Cookie sesi didapat dari login manual di peramban, lalu ditaruh di variabel lingkungan sesi PowerShell: `KY_COOKIE_SIVITAS`, `KY_COOKIE_SIVITAS2` (login kedua akun Sivitas yang sama), dan `KY_COOKIE_ADMIN`. Jangan menyimpan atau menempel nilainya ke berkas, riwayat, atau chat; skrip hanya mencetak "ada" atau "tidak ada" dan berhenti dengan pesan yang hanya menyebut nama variabel bila formatnya tidak valid.
- Tahap `503` dan `pemilik` bersifat merusak dan wajib `-Konfirmasi`. Tahap `503` memanggil pengesahan sungguhan: bila kunci penandatangan masih aktif, versi Draf akan disahkan. Versi yang disahkan tidak dapat dikembalikan lewat aplikasi (pengesahan tidak dapat dibatalkan; Batalkan hanya untuk Draf), jadi gunakan hanya pada versi uji yang boleh hilang. Tahap `pemilik` mencabut satu sesi, sehingga `KY_COOKIE_SIVITAS2` tidak berlaku lagi.
- Berkas bukti `security/bukti/akses-v0.3-<peran>.txt` ditimpa pada setiap run.
