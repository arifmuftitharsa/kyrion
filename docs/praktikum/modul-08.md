# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

Nama/NIM : Arif Mufti Tharsa / 105224041
Repositori : github.com/arifmuftitharsa/kyrion, branch `praktikum/modul-08`

## 1. Daftar Endpoint

Produk Kyrion tidak memiliki entitas "Item"/"Ulasan" seperti contoh modul. Teknik
modul diterapkan ke fitur Kyrion terdekat: **Kategori** (F-10, PRD bagian 7.2)
dan daftar **Regulasi per kategori** (F-01, PRD bagian 7.1). `docs/kebutuhan.md`
belum ada di repository, sehingga kolom "Kebutuhan" merujuk langsung ke ID di
PRD-Kyrion.md bagian 7.

| Metode | Path | Kebutuhan | Kode status yang mungkin |
|---|---|---|---|
| GET | `/api/v1/categories` | F-10 | 200, 400, 401, 403, 500 |
| POST | `/api/v1/categories` | F-10 | 201, 400, 401, 403, 409, 422, 500 |
| GET | `/api/v1/categories/{id}` | F-10 | 200, 401, 403, 404, 500 |
| PATCH | `/api/v1/categories/{id}` | F-10 | 200, 400, 401, 403, 404, 409, 422, 500 |
| DELETE | `/api/v1/categories/{id}` | F-10 | 204, 401, 403, 404, 409, 500 |
| GET | `/api/v1/categories/{id}/regulations` | F-01 | 200, 400, 401, 404, 500 |

Catatan akses: lima operasi pertama memerlukan peran Admin (`jagaRoute("admin", ...)`),
sedangkan operasi terakhir memerlukan peran "masuk" (Admin atau Sivitas), karena
operasi itu membaca daftar regulasi (hak Sivitas per PRD bagian 4), bukan
mengelola kategori.

## 2. Implementasi Route Handler dan Validasi

**Struktur folder:**
- `app/api/v1/categories/route.ts` — GET, POST
- `app/api/v1/categories/[id]/route.ts` — GET, PATCH, DELETE
- `app/api/v1/categories/[id]/regulations/route.ts` — GET

**Helper Problem Details:** Kyrion sudah memiliki `lib/api/masalah.ts` sejak
Tugas 3 PAW (`buatMasalah`, dengan overload TypeScript per jenis galat). Modul 8
tidak membuat `lib/api/problem.ts` baru; sebagai gantinya, satu jenis galat baru
`"unprocessable-content"` (422) ditambahkan ke `masalah.ts`, mengikuti pola yang
sudah ada, supaya format galat tetap satu sumber di seluruh API. Validasi body
baru (`bacaJson`, `galatValidasi`) ditambahkan di `lib/api/validasi.ts`.

**Skema Zod** (`lib/skema.ts`):
- `skemaKategoriBaru` — `z.strictObject({ name })`, dipakai POST, menolak field
  tak dikenal (PRD N-04).
- `skemaKategoriUbah` — `z.strictObject` dengan `name` opsional, `.refine` yang
  mewajibkan minimal satu field terisi, dipakai PATCH.
- `skemaKueriKategori` — `page` (default 1), `limit` (default 10, maksimum 50),
  `z.strictObject`, menolak parameter tak dikenal dan duplikat.
- `skemaIdKategori` — validasi UUID untuk parameter path `{id}`.

**Aturan pemetaan kode status:**
- 400: body bukan JSON yang valid, atau parameter kueri gagal skema.
- 404: `id` tidak lolos validasi format (bukan UUID), atau formatnya benar
  tetapi kategori tidak ditemukan — keduanya dipetakan ke respons 404 yang sama.
- 409: nama yang menghasilkan slug sudah dipakai kategori lain (`POST`/`PATCH`),
  atau kategori yang dihapus masih memiliki regulasi (`DELETE`).
- 422: body berupa JSON valid tetapi gagal aturan skema (field tak dikenal,
  kosong, nama terlalu pendek, atau tidak ada field yang diubah).

## 3. Format Galat Problem Details

Contoh di bawah adalah **contoh sintetis dari spesifikasi OpenAPI**
(`docs/api/openapi.yaml`), bukan keluaran pengujian nyata.

**400:**

```yaml
type: /problems/validation-error
title: Masukan tidak valid
status: 400
detail: Body harus JSON yang valid.
instance: /api/v1/categories
errors:
  - field: body
    message: Body harus JSON yang valid.
```

**404:**

```yaml
type: /problems/not-found
title: Tidak ditemukan
status: 404
detail: Kategori tidak ditemukan.
instance: /api/v1/categories/00000000-0000-7000-8000-000000000009
```

**409:**

```yaml
type: /problems/state-conflict
title: Keadaan tidak mengizinkan
status: 409
detail: Kategori ini dipakai 2 regulasi dan tidak dapat dihapus. Hanya kategori tanpa regulasi yang dapat dihapus.
instance: /api/v1/categories/00000000-0000-7000-8000-0000000000c1
```

**422:**

```yaml
type: /problems/unprocessable-content
title: Isi tidak lolos validasi
status: 422
detail: Isi permintaan tidak lolos validasi.
instance: /api/v1/categories
errors:
  - field: name
    message: Nama kategori minimal 3 karakter
```

## 4. Spesifikasi OpenAPI

- Tautan: `docs/api/openapi.yaml` (commit `884bcc3`)
- Keluaran lint (`npx @redocly/cli@2.83.0 lint docs/api/openapi.yaml`):
  valid, 2 peringatan (`info-license`, `no-server-example.com`) — sama dengan
  sebelum Modul 8, tidak ada peringatan atau galat baru.

  ![Hasil lint Redocly](img/modul-08-02-lint-openapi.png)

- Selisih yang ditemukan dan keputusan:
  - `info.version` tetap `0.3.0`, tidak dinaikkan ke `0.4.0`, karena Kyrion tidak
    memiliki konvensi tag rilis `v0.4` (hanya `v0.1`–`v0.3`, lalu `v1.0`).
  - `GET /categories/{id}`, `POST`, `PATCH`, dan `DELETE /categories/{id}`
    mengabaikan parameter kueri alih-alih menolaknya (PRD N-04 belum tertutup
    penuh untuk operasi ini). Hal yang sama berlaku pada pengesahan versi,
    `GET /sessions`, dan `DELETE /sessions/{id}` — berdasarkan pembacaan kode,
    belum diuji. Untuk operasi kategori, perilaku ini didokumentasikan di
    `openapi.yaml`; daftar lengkapnya ada di `docs/api/catatan-desain.md`
    bagian 5 dan `docs/keamanan.md`. Tidak diperbaiki di sesi ini dan dicatat
    sebagai utang teknis di bagian 6.

## 5. Hasil Pengujian Manual

19 kasus diuji manual dengan `curl.exe` (PowerShell) pada 27 November 2026,
memakai cookie sesi nyata dari login manual (Admin dan Sivitas), terhadap
database pengembangan lokal. Tabel lengkap ada di
`docs/praktikum/bukti/modul-08-uji-manual.md` (commit `4e1d641`), yang memuat
tabel ringkasan — keluaran mentah `curl` tidak disimpan di repository.
Ringkasannya:

| No | Permintaan | Harapan | Aktual | Lulus/Gagal |
|---|---|---|---|---|
| 01 | GET /categories (Admin) | 200 | 200 | Lulus |
| 02 | GET /categories?limit=51 (Admin) | 400 | 400 | Lulus |
| 03 | GET /categories (anonim) | 401 | 401 | Lulus |
| 04 | GET /categories (Sivitas) | 403 | 403 | Lulus |
| 05 | POST /categories (Admin) | 201 | 201 | Lulus |
| 06 | POST /categories (nama sama) | 409 | 409 | Lulus |
| 07 | POST /categories (field asing) | 422 | 422 | Lulus |
| 08 | POST /categories (body rusak) | 400 | 400 | Lulus |
| 09 | POST /categories (tanpa Origin) | 403 | 403 | Lulus |
| 10 | GET /categories/{id} | 200 | 200 | Lulus |
| 11 | GET /categories/{id} (tidak ada) | 404 | 404 | Lulus |
| 12 | PATCH /categories/{id} (ganti nama) | 200 | 200 | Lulus |
| 13 | PATCH /categories/{id} ({}) | 422 | 422 | Lulus |
| 14 | PATCH /categories/{id} (tidak ada) | 404 | 404 | Lulus |
| 15 | GET /categories/{id}/regulations (Sivitas) | 200 | 200 | Lulus |
| 16 | GET /categories/{id}/regulations?x=1 | 400 | 400 | Lulus |
| 17 | DELETE /categories/{id} (berisi) | 409 | 409 | Lulus |
| 18 | DELETE /categories/{id} (kosong) | 204 | 204 | Lulus |
| 19 | GET /categories/{id} (sesudah hapus) | 404 | 404 | Lulus |

Tangkapan layar verifikasi tambahan (DELETE kategori yang masih punya
regulasi, dijalankan ulang 29 November 2026 untuk didokumentasikan secara
visual):

![Hasil curl DELETE kategori ditolak 409](img/modul-08-01-curl-delete.png)

**Persentase lulus: 19/19 (100%)**, melebihi target minimal 90%. Koleksi Bruno
(`docs/api/bruno/`, commit `4e1d641`) dibuat untuk 19 kasus yang sama, tetapi
formatnya **belum diverifikasi** dengan aplikasi Bruno sungguhan (belum
ter-install) — ditandai di `docs/api/bruno/README.md`. Verifikasi aktual
memakai `curl.exe`, bukan koleksi tersebut.

Cakupan yang belum diuji manual mencakup, antara lain, 500 pada semua operasi;
400 dan 409 pada `PATCH`; 404 pada `DELETE`; 401 dan 404 pada daftar regulasi
per kategori; sebab 422 lain; serta sebagian kombinasi peran dan Origin.
Rincian per operasi ada di `docs/api/catatan-desain.md` bagian 10 dan
`docs/keamanan.md`.

## 6. Keputusan Teknis dan Kendala

- **400 vs 422:** 400 dipakai saat bentuk permintaan rusak (JSON tidak valid,
  parameter kueri gagal parse). 422 dipakai saat JSON valid tetapi isinya
  melanggar aturan domain (field tak dikenal, nilai kosong, field hilang) —
  mengikuti konvensi yang dipakai di Kyrion untuk endpoint kategori. Jenis
  galat 422 baru ditambahkan khusus di Modul 8 ini.
- **409 pada DELETE:** kategori yang masih memiliki regulasi ditolak untuk
  dihapus (constraint `onDelete: Restrict` di skema Prisma, PRD bagian 11.1).
  Pesannya menyebut jumlah regulasi, dipakai ulang dari `pesanTolakHapusKategori`
  yang sudah ada di Server Action, supaya pesan konsisten antara UI dan API.
  Pra-cek dengan `findCategoryById` dijalankan dulu (juga menjawab 404 untuk ID
  yang sudah hilang) sebelum penghapusan sungguhan.
- **Batas maksimum paginasi:** `limit` bawaan 10 dan maksimum 50, ditetapkan di
  `skemaKueriKategori`; nilai di atas 50 ditolak dengan 400.
- **Perbedaan dari contoh modul:** modul memakai entitas baru Item/Ulasan;
  Kyrion sudah memiliki entitas Category dan Regulation sejak Tugas 2 (v0.2) dan
  Tugas 3 (v0.3). Modul 8 tidak membuat entitas baru, melainkan menambah lapisan
  Route Handler REST (CRUD kategori + daftar regulasi bersarang) di atas lapisan
  data yang sudah ada.
- **Akses GET /categories/{id}/regulations sengaja berbeda** dari lima operasi
  kategori lain: `"masuk"` (bukan `"admin"`), karena operasi ini memenuhi F-01
  (hak baca Sivitas), bukan F-10 (hak kelola Admin). Konsekuensi yang diketahui:
  Sivitas tidak dapat memperoleh `id` kategori dari endpoint API mana pun
  (daftar kategori khusus Admin, dan `GET /regulations` tidak memuat `id`
  kategori), sehingga dalam praktik mereka memakai `GET /regulations?category=
  {slug}` yang sudah ada.
- **Kendala — N-04 belum tertutup penuh:** `GET /categories/{id}`, `POST`,
  `PATCH`, dan `DELETE /categories/{id}` mengabaikan parameter kueri alih-alih
  menolaknya. Hal yang sama berlaku pada pengesahan versi, `GET /sessions`, dan
  `DELETE /sessions/{id}` — berdasarkan pembacaan kode, belum diuji. Di luar
  cakupan Bagian E Modul 8, dicatat sebagai utang teknis.
- **Kendala — konsistensi paginasi:** `getCategoryPage` menjalankan `findMany`
  dan `count` dalam `prisma.$transaction([...])`, tetapi PostgreSQL dengan
  isolasi Read Committed (bawaan) tidak menjamin kedua kueri melihat snapshot
  data yang identik bila ada penulisan bersamaan. Diterima sebagai keterbatasan
  (YAGNI untuk endpoint ini).

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude (percakapan chat, untuk perencanaan, peninjauan kode, dan
  pengambilan keputusan teknis) dan Claude Code (dijalankan di
  `C:\Projects\kyrion`, untuk menulis dan menguji kode).
- **Perintah utama:** serangkaian prompt bertahap dan tersendiri per commit
  (11 commit di branch `praktikum/modul-08`, ditambah satu commit untuk
  Dokumen Teknis ini (total 12 commit sampai `42f8f76`)), masing-masing dibatasi satu
  tugas, didahului investigasi kode yang sudah ada sebelum menulis kode baru.
- **Bagian yang digunakan:** `lib/api/masalah.ts` (jenis galat 422 baru),
  `lib/api/masalah.test.ts`,
  `lib/api/validasi.ts` (baru), `lib/api/daftar-regulasi.ts` (parameter
  `fallbackField` pada `susunGalatField`), `lib/skema.ts` (`skemaKategoriBaru`,
  `skemaKategoriUbah`, `skemaKueriKategori`), `lib/data/categories.ts`
  (`getCategoryPage`), `lib/skema.test.ts`, `lib/api/validasi.test.ts`,
  `lib/data/categories.test.ts`, `lib/akses/cakupan-guard.test.ts` (pendaftaran rute),
  `app/api/v1/categories/route.ts`, `app/api/v1/categories/[id]/route.ts`,
  `app/api/v1/categories/[id]/regulations/route.ts` beserta berkas tesnya,
  `docs/api/openapi.yaml`, `docs/api/catatan-desain.md`, `docs/keamanan.md`,
  `README.md`, `docs/api/bruno/`, `docs/praktikum/bukti/modul-08-uji-manual.md`,
  dan berkas ini sendiri.
- **Cara verifikasi:** commit kode (`0ff984e` sampai `86016b7`) diverifikasi
  dengan `npx tsc --noEmit`, `npm test` seluruh suite, dan `npm run lint`
  sebelum di-commit. Commit dokumentasi tidak melewati ketiganya; `openapi.yaml`
  (`884bcc3`) diperiksa terpisah dengan lint Redocly. Setiap diff ditinjau dalam
  percakapan chat sebelum commit disetujui. Ke-19 kasus uji manual di bagian 5
  dijalankan sendiri oleh Arif lewat `curl.exe` dengan sesi login sungguhan, dan
  hasilnya ditempel ke percakapan chat untuk diperiksa sebelum dicatat di sini.
