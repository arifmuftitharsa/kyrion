# Dokumen Teknis Modul 12 — Pengujian Otomatis

Nama/NIM   : Arif Mufti Tharsa / 105224041
Repositori : github.com/arifmuftitharsa/kyrion, branch `praktikum/modul-12`

## 1. Strategi Pengujian

| Fitur | Unit | Integrasi | E2E | Skenario negatif |
|---|---|---|---|---|
| F-03 versi berlaku | `findEffectiveVersion` dengan `testdata/versi-berlaku.json` | SQL `versi_berlaku_pada` dengan rollback | Sivitas melihat versi 2 berlaku, bukan versi 3 yang mendatang | Unit dan integrasi: tanggal sebelum versi pertama, Draf/Dibatalkan diabaikan |
| F-13 pengesahan | Handler approval dengan mock (200/401/403/404/409/503) | Belum ada | Sebagian: Sivitas 403, kontrol positif admin | 401, 403, 404, 409, 503 |
| F-22 kepemilikan | Pencabutan sesi berdasarkan id dan pemilik | Percakapan di PostgreSQL | Sivitas A mencabut sesi Sivitas B | Objek milik orang lain ditolak |

Alasan pemilihan lapisan:

- **F-03**: aturannya ada di dua tempat, TypeScript dan SQL. Satu berkas kasus yang sama dijalankan di unit (cepat) dan integrasi (SQL asli), lalu satu E2E membuktikan halaman menampilkan versi yang benar.
- **F-13**: percabangan status paling banyak, sehingga paling murah diuji di handler dengan mock. E2E hanya membuktikan penolakan peran di server sungguhan. Pengesahan sukses tidak diuji E2E karena kunci penandatangan sengaja dikosongkan di lingkungan uji.
- **F-22**: filter kepemilikan ada di kueri, sehingga harus diuji ke PostgreSQL. E2E membuktikan penolakannya lewat HTTP.

Uji pendukung:

- Matriks akses (`lib/akses/keputusan.test.ts`) dan Server Action dengan `vi.mock` (`app/admin/aksi-admin.test.ts`, `app/tanya/actions.test.ts`) sudah ada sebelum modul ini dan dipakai sebagai bukti.
- Uji tabel `skemaRegulasi` ditambahkan di modul ini (11 kasus): 4 diterima (nama 5 dan 120 karakter, deskripsi 300 karakter, deskripsi kosong menjadi `null`), 6 ditolak pada field yang tepat (nama 4 dan 121 karakter, nama hanya spasi, nama hilang, `categoryId` bukan UUID, deskripsi 301 karakter), dan 1 field tambahan `pemilikId`. Berbeda dari contoh modul, field tambahan itu **dibuang**, bukan ditolak, karena skema memakai `z.object`, bukan `z.strictObject`. Skema aplikasi tidak diubah.

## 2. Konfigurasi dan Data Uji

**Project Vitest**

- `unit`: uji di `lib`, `app`, `components`, dan `proxy.test.ts`, tanpa basis data.
- `integrasi`: `lib/**/*.integration.test.ts`, `lib/domain/versi-berlaku.kasus.test.ts`, dan `tests/integrasi/**`, dengan berkas setup.
- `fileParallelism: false` karena semua berkas integrasi memakai satu basis data; jalan paralel dapat saling mengubah data.
- Skrip `test` hanya menjalankan project unit (modul menulis `vitest`). Alasannya, `ci.yml` memanggil `npm test` dan belum menyediakan basis data uji.

**Basis data uji, penjaga, fixture, seed**

- Basis data `kyrion_uji` terpisah dari basis data pengembangan; variabelnya di `.env.test` (tidak di-commit), contohnya di `.env.test.example`.
- `tests/setup-integrasi.ts` menghentikan uji bila nama database pada `DATABASE_URL`, `KYRION_UJI_DB_URL`, atau `KYRION_TEST_DATABASE_URL` bukan persis `kyrion_uji`.
- `scripts/cek-db-uji.mjs` menjaga `db:uji` sebelum `migrate reset`: menolak bila `.env.test` tidak ada atau targetnya bukan `kyrion_uji`. Ini penting karena `dotenv-cli` diam bila berkas tidak ada dan tidak menimpa variabel shell tanpa `-o`.
- `tests/fixture.ts` dan `prisma/seed-uji.ts`: 3 akun sintetis (`uji-e2e-admin`, `uji-e2e-sivitas-a`, `uji-e2e-sivitas-b`), 1 regulasi, 3 versi (2024, 2025, 2099). Domainnya `student.universitaspertamina.ac.id`, bukan `uji.local` seperti modul, karena endpoint login menolak domain di luar kampus. Tidak ada email yang dikirim.

**playwright.config.ts**

- `setup project`: login sekali per akun. Kyrion memakai OTP tanpa kata sandi, sehingga hash OTP uji ditulis ke `kyrion_uji`, lalu login lewat endpoint asli `/api/auth/sign-in/email-otp`. Kode aplikasi tidak diubah, dan `SANDI_UJI` tidak diperlukan.
- Percobaan ulang login dimatikan karena batasnya 3 login per 60 detik; trace dimatikan pada setup karena merekam OTP dan cookie.
- `storageState`: cookie tiap akun disimpan di `playwright/.auth/` (di-gitignore).
- `webServer`: `next build` lalu `next start` di port 3100, batas 180 detik. `reuseExistingServer: false` (modul: `!process.env.CI`) agar server lain yang memakai database pengembangan tidak pernah terpakai.
- Semua variabel di `.env.test.example` wajib terdefinisi di `.env.test`, karena `next start` mengisi variabel yang belum ada dari `.env.local`.

## 3. Hasil Vitest

`npm run test:unit`

```text
 Test Files  90 passed (90)
      Tests  1216 passed | 11 skipped (1227)
   Start at  12:51:41
```

Dari 11 yang dilewati, 8 adalah sisi SQL `versi-berlaku` (dijalankan di project integrasi), 2 di `kunci.test.ts`, dan 1 di `penandatangan.test.ts`.

`npm run test:integrasi`

```text
 ✓  integrasi  lib/data/percakapan.integration.test.ts (11 tests)
 ✓  integrasi  lib/domain/versi-berlaku.kasus.test.ts (17 tests)
 ✓  integrasi  lib/data/percobaan-tanya.integration.test.ts (2 tests)
 Test Files  3 passed (3)
      Tests  30 passed (30)
```

**Bukti uji berubah merah (unit).** Batas nama di `lib/skema.ts` diubah 120 menjadi 200, dan syarat `&& syarat === "masuk"` di `lib/akses/keputusan.ts` dihapus:

```text
 Test Files  8 failed | 82 passed (90)
      Tests  28 failed | 1188 passed | 11 skipped (1227)
```

Yang gagal antara lain `menolak name 121 karakter`, `SIVITAS, syarat admin`, dan 17 kasus `SIVITAS` pada `aksi-admin.test.ts`. Setelah `git restore`: 90 berkas, 1216 lulus.

**Bukti uji berubah merah (integrasi).** Filter `ownerId: userId` di `lib/data/percakapan.ts` dihapus:

```text
 × bukan pemilik: tidak menulis, riwayat kosong
 × daftarPesan: semua pesan urut untuk pemilik; kosong bagi orang lain dan setelah dihapus
 Test Files  1 failed | 2 passed (3)
      Tests  2 failed | 28 passed (30)
```

Setelah dikembalikan: 30 lulus.

## 4. Hasil Playwright

`npm run e2e` (dari `CI=1 npm run uji:semua`)

```text
Running 9 tests using 1 worker
  ✓ [setup] login uji-e2e-admin
  ✓ [setup] login uji-e2e-sivitas-a
  ✓ [setup] login uji-e2e-sivitas-b
  ✓ tanpa login › GET /api/v1/regulations dijawab 401 tanpa data
  ✓ tanpa login › halaman admin dialihkan 307 ke /masuk tanpa isi halaman
  ✓ endpoint pengesahan › Sivitas dijawab 403 karena peran
  ✓ endpoint pengesahan › kontrol positif: admin melewati pemeriksaan peran
  ✓ Sivitas A tidak bisa mencabut sesi Sivitas B
  ✓ Sivitas melihat versi 2 sebagai versi berlaku, bukan versi 3 yang mendatang
  9 passed (14.4s)
```

![Laporan HTML Playwright: 9 uji lulus](img/modul-12-laporan-playwright.png)

| Permintaan | Akun | Status diharapkan | Status aktual |
|---|---|---|---|
| `GET /api/v1/regulations` | tanpa login | 401 | 401 |
| `GET /admin/regulasi` | tanpa login | 307 ke `/masuk` | 307 ke `/masuk` |
| `POST /api/v1/regulations/regulasi-uji/versions/{id}/approval` | Sivitas A | 403 | 403 |
| Permintaan yang sama (kontrol positif) | admin | 404, versi tidak ada | 404 |
| `DELETE /api/v1/sessions/{id sesi B}` | Sivitas A | 404 | 404, sesi B tetap ada |

Alasan status: 401 berarti belum ada kredensial; halaman dialihkan agar pengguna bisa masuk; 403 berarti dikenali tetapi perannya tidak cukup; 404 untuk objek milik orang lain agar keberadaannya tidak terungkap. Uji 403 juga mencocokkan pesan, karena penolakan `Origin` sama-sama 403. Kontrol positif membuktikan 403 itu bukan karena endpoint rusak.

Keterbatasan: uji negatif E2E belum dibuktikan berubah merah dengan merusak kontrol. Bukti merah dilakukan pada lapisan unit dan integrasi.

## 5. Cakupan Kode dan Audit Dependensi

`npm run test:cakupan`: 93 berkas, 1246 lulus, 11 dilewati. Cakupan hanya dari Vitest, tidak termasuk E2E.

| Metrik | Hasil | Ambang |
|---|---|---|
| Statements | 69,44% | tidak ditetapkan |
| Branches | 61,02% | 60% |
| Functions | 80,21% | tidak ditetapkan |
| Lines | 71,31% | 70% |

Ambang terpenuhi tetapi tipis. `lib/akses` dan `lib/api` 100%, `lib/domain` 100% baris, `lib/crypto` 96,02% baris.

Belum tercakup:

| Berkas | Baris | Analisis |
|---|---|---|
| `app/admin/regulasi/[slug]/versi/actions.ts` | 16,26% | Penolakan peran diuji; jalur sukses dan galat tulis versi sebagian besar belum |
| `lib/data/versions.ts` | 10% | Kueri dan tulis versi belum diuji ke basis data |
| `app/admin/kategori/actions.ts`, `app/admin/regulasi/actions.ts` | sekitar 35% | Sama seperti di atas |
| `lib/data/changes.ts`, `lib/penyimpanan.ts`, `lib/integritas-versi.ts` | 0% | Belum disentuh uji |

Celah ini sejalan dengan tabel strategi (integrasi F-13 belum ada) dan menjadi prioritas uji berikutnya.

`npm audit --omit=dev --audit-level=high` (`docs/bukti/audit-modul-12.txt`): 4 high, kode keluar 1.

```text
effect  <=3.22.0
Severity: high
Effect: ReDoS in Schema.TemplateLiteral compiled regex - https://github.com/advisories/GHSA-7589-6fvf-x4pw
  @prisma/config  >=6.13.0-dev.1
    prisma  >=6.13.0-dev.1
mysql2  <=3.24.6
Severity: high
mysql2: SQL injection under the server's NO_BACKSLASH_ESCAPES SQL mode - https://github.com/advisories/GHSA-f763-mv98-7rv9
fix available via `npm audit fix --force`
Will install prisma@6.19.3, which is a breaking change
4 high severity vulnerabilities
```

Tindak lanjut: ditunda dan dijelaskan di `docs/keamanan.md`. Keduanya dependensi transitif (`npm ls`: `mysql2` lewat `prisma` dan `better-auth`, `effect` lewat `prisma`), `git grep` tidak menemukan impornya di kode aplikasi, dan Kyrion memakai PostgreSQL. Perbaikan yang ditawarkan menurunkan Prisma ke versi 6, padahal proyek memakai Prisma 7. Apakah paket itu dimuat di jalur request belum diverifikasi, dan belum diuji dinamis.

`.github/dependabot.yml` (`directory` disesuaikan karena `package.json` ada di `apps/web`):

```yaml
version: 2
updates:
  - package-ecosystem: npm
    directory: "/apps/web"
    schedule:
      interval: weekly
    open-pull-requests-limit: 5
```

## 6. Kendala dan Penyelesaian

| Kendala | Penyelesaian |
|---|---|
| Uji halaman gagal: `browserType.launch: Executable doesn't exist` | `npx playwright install chromium`, lalu 9 uji lulus |
| Playwright tidak bisa memuat Prisma client hasil generate (`Cannot use 'import.meta' outside a module`) | Penulisan OTP dipindah ke skrip kecil yang dijalankan lewat `tsx` |
| Endpoint login menolak `uji.local` | Akun sintetis memakai domain kampus |
| Email konsol ditolak di server produksi | OTP ditulis langsung ke basis data uji, tanpa mengirim email |
| `next start` memuat `.env.local` untuk variabel yang belum ada, termasuk folder penyimpanan pengembangan | Semua variabel didefinisikan di `.env.test`, dan konfigurasi menolak bila ada yang kurang |
| `createdb` menyatakan `kyrion_uji` sudah ada | Dicek kosong sebelum dipakai |
| Galat `UNKNOWN` saat menulis `package.json` (penyebab tidak dipastikan) | Diulang dengan alat edit, berhasil |
| Lint memberi 1 warning dari `coverage/block-navigation.js` | Berkas hasil laporan, 0 error, tidak diubah |

## 7. Catatan Pemanfaatan AI

**Alat:** Claude (percakapan) dan Claude Code.

**Perintah utama:** menganalisis Modul 12 dan memecahnya menjadi butir; memisahkan project Vitest dan menambah uji `skemaRegulasi`; membuat penjaga database uji, fixture, dan seed; memasang dan mengonfigurasi Playwright, auth setup, serta spec akses tidak sah; menambah Dependabot dan catatan audit; menyusun draf dokumen ini.

**Bagian yang digunakan:** konfigurasi uji, berkas uji baru, skrip pendukung, `docs/keamanan.md`, `.github/dependabot.yml`, dan draf Dokumen Teknis.

**Cara memverifikasi:** tugas implementasi umumnya diawali rencana yang disetujui sebelum dijalankan. Perintah uji, E2E, audit, dan seluruh commit dijalankan sendiri di komputer Arif. Uji diperiksa dengan merusak kontrol secara sengaja (bagian 3) dan kontrol positif pada E2E (bagian 4). Semua keluaran di dokumen ini berasal dari jalannya perintah tersebut.
