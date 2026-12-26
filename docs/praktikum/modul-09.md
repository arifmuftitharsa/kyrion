# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

Nama/NIM : Arif Mufti Tharsa / 105224041
Repositori : https://github.com/arifmuftitharsa/kyrion (aplikasi di `apps/web`)
Branch : `praktikum/modul-09`
Nomor baris : merujuk kode pada commit `7c753ce`

## 0. Pemetaan Modul ke Kyrion

Contoh modul memakai layanan cuaca dan entitas Item. Kyrion tidak memiliki keduanya di PRD, sehingga teknik modul diterapkan ke fitur Kyrion terdekat. Fitur yang tidak ada di PRD tidak dibangun hanya untuk modul ini.

| Butir modul | Penerapan di Kyrion | Status |
|---|---|---|
| Layanan cuaca, `GET /api/v1/cuaca`, `KartuCuaca` | Teknik layanan eksternal diterapkan ke adapter Mailtrap (`lib/email/mailtrap.ts`), satu-satunya layanan eksternal Kyrion. Endpoint cuaca tidak dibangun. | Disesuaikan |
| Cache Components (`"use cache"`) | `unstable_cache` dengan tag untuk opsi kategori. Cache Components diuji lewat spike, diukur, lalu ditolak (bagian 2 dan 5). | Disesuaikan |
| `loading.tsx` dan kondisi sebagian pada `/katalog` | Kyrion tidak memiliki halaman `/katalog` dan tidak memiliki `loading.tsx`. Kondisi galat dibuktikan pada `app/error.tsx`. Kondisi sebagian tidak berlaku (bagian 3). | Sebagian |
| Item/endpoint Modul 8 | Enam operasi kategori Modul 8 (`/api/v1/categories`) | Sesuai |
| Basis data uji `produk_test` | Uji handler memakai mock `@/lib/data/*` dan Prisma, tanpa basis data nyata (bagian 5) | Disesuaikan |
| Postman | Koleksi Bruno di `docs/api/bruno` | Disesuaikan |

## 1. Layanan Eksternal

**Layanan.** Mailtrap Email Sandbox API dipakai untuk mengirim kode OTP login (Better Auth, kode berlaku 5 menit). URL dokumentasi: https://docs.mailtrap.io/developers/email-sandbox/send-test-emails/send-email-including-templates. Berbeda dengan modul, layanan ini dipakai untuk mengirim data, bukan mengambil data. Ketentuan pemakaian: token API per sandbox, dengan batas kuota dan laju dari penyedia (status 401 dan 429 ditangani, lihat tabel).

**Environment variable** (nama saja, nilai tidak ada di repositori). `apps/web/.env.example` memuat `EMAIL_ADAPTER` (baris 22), `EMAIL_FROM` (24), `MAILTRAP_API_TOKEN` (26), dan `MAILTRAP_SANDBOX_ID` (28). `.gitignore` baris 10 sampai 12 mengabaikan `.env` dan `.env.*` tetapi mengecualikan `!.env.example`. Nilai asli hanya di `.env.local`, yang tidak ikut di-commit. Adapter dipilih lewat `EMAIL_ADAPTER` (`memori`, `konsol`, atau `mailtrap`). Adapter `konsol` dan `memori` hanya diizinkan saat `NODE_ENV` adalah `development` atau `test`; di produksi wajib `mailtrap`.

**Batas waktu, validasi, dan fallback** (semua di `lib/email/mailtrap.ts`):

- Batas waktu: bawaan 5000 ms (`BATAS_WAKTU_BAWAAN_MS`, baris 5), dipasang dengan `AbortSignal.timeout` pada tiap panggilan (baris 29 dan 33). Modul memberi contoh 3 detik; Kyrion memakai 5 detik.
- `redirect: "error"` (baris 51-52) agar header `Api-Token` tidak ikut terkirim ke host lain.
- `sandboxId` divalidasi bilangan bulat positif yang aman (baris 25-27).
- Pemeriksaan status ditulis manual (baris 58-61): 401 menjadi `TOKEN_DITOLAK`, 429 menjadi `KUOTA_ATAU_LAJU`, status di luar 2xx menjadi `STATUS_GAGAL`.
- Respons divalidasi dengan Zod (`skemaSukses`: `success: true` dan `message_ids` minimal satu) dan menuntut status tepat 200. Bila tidak sesuai, alasannya `RESPONS_TIDAK_SESUAI` (baris 15-18, 70-72).
- Kegagalan `fetch` menjadi `WAKTU_HABIS` bila `signal.aborted`, selain itu `JARINGAN` (baris 54-56, 63-69).
- Galat tidak membawa token, isi respons, atau data pesan (komentar baris 20-23).
- `import "server-only"` ada di `lib/email/index.ts` baris 1, bukan di `mailtrap.ts`.

**Perbedaan dengan pola modul.** Modul meminta fungsi yang mengembalikan `null` dan endpoint yang membalas 503. Di Kyrion adapter melempar `GalatPengirimEmail` dengan `alasan` (`lib/email/pengirim.ts:16-33`), dan pemanggilnya sengaja tidak menunggu hasil. `sendVerificationOTP` (`lib/auth/index.ts:77-80`) memanggil `kirimOtpTanpaMenunggu`, yang menangkap penolakan promise dengan `.catch(catatGalatKirim)` dan lemparan sinkron dengan `try/catch` (baris 35-47). Alasannya tertulis di komentar baris 76: menghindari timing attack. Akibatnya klien selalu menerima jawaban seperti pengiriman berhasil, tidak ada status 503 yang bisa diperlihatkan, dan tidak ada percobaan ulang. Ini simpulan dari pembacaan kode, bukan hasil uji runtime.

**Tabel kegagalan (Tabel 1 modul) dan ujinya** (`lib/email/mailtrap.test.ts`):

| Kegagalan | Alasan di kode | Uji |
|---|---|---|
| Layanan tidak menjawab (timeout) | `WAKTU_HABIS` | baris 86: fetch tiruan menolak saat sinyal dibatalkan |
| Status 401, 429, 4xx/5xx lain | `TOKEN_DITOLAK`, `KUOTA_ATAU_LAJU`, `STATUS_GAGAL` | baris 64-74: `it.each` untuk 401, 429, 500, 400 |
| Format respons berubah | `RESPONS_TIDAK_SESUAI` | baris 75-85: `success false`, `message_ids` kosong, `message_ids` bukan string, JSON rusak, 2xx bukan 200 |
| Jaringan atau DNS gagal | `JARINGAN` | baris 97: fetch melempar galat lain |
| Tidak membocorkan rahasia | tidak ada token, penerima, subjek, teks, atau isi respons di galat dan konsol | baris 104 |

**Bukti kegagalan dari server (pengganti curl 200/503).** Kyrion tidak memiliki endpoint yang membalas 503 untuk layanan ini, sehingga bukti kegagalan berupa log server dan uji. Saat `next start` dijalankan dengan `EMAIL_ADAPTER=konsol`, penjaga konfigurasi melempar `GalatKonfigurasiEmail` dan alur OTP mencatatnya tanpa menghentikan server. Cuplikan `start-cache.log` yang dibuat dari perintah yang dijalankan sendiri:

```
10: Pengiriman OTP gagal: { nama: 'GalatKonfigurasiEmail' }
11: Pengiriman OTP gagal: { nama: 'GalatKonfigurasiEmail' }
```

Catatan kejujuran: ini kegagalan konfigurasi (penjaga yang disengaja), bukan kegagalan jaringan. Skenario timeout, 5xx, format berubah, dan jaringan putus hanya dibuktikan lewat uji dengan `fetch` tiruan, tidak disimulasikan pada server yang berjalan. Setelah `EMAIL_ADAPTER=mailtrap`, kode OTP muncul di inbox sandbox Mailtrap.

## 2. Strategi Cache

**`next.config.ts`.** `cacheComponents` dan `partialPrefetching` tidak aktif di branch ini. Berkas hanya memuat `poweredByHeader: false`, `headers()` keamanan, aturan CSS Turbopack, dan batas 11 MB untuk Server Actions. Spike Cache Components disimpan di `stash@{0}` (`spike-cache-components`) sebagai bukti dan tidak dikomit.

**Hasil spike (alasan Cache Components tidak dipakai).** Dengan `cacheComponents: true`, `partialPrefetching: true`, dan `export const instant = false` di root layout, build berhasil. Namun status HTTP tiga rute untuk pengguna Sivitas berubah dari 404 menjadi 200, karena `notFound()` berjalan setelah streaming dimulai. Pengukuran lewat `fetch` di console peramban pada server produksi (`next start`):

| Rute (pengguna Sivitas) | Baseline (tanpa spike) | Dengan spike |
|---|---|---|
| `/admin/kategori` | 404 | 200 |
| `/admin/regulasi/x/ubah` | 404 | 200 |
| `/regulasi/tidak-ada` | 404 | 200 |

Perubahan status ini melemahkan perilaku akses yang sudah diuji di Kyrion, sehingga spike ditolak. Log build (`build-spike-1..5.log`, `build-baseline.log`) disimpan di komputer penulis dan tidak ikut dikumpulkan.

**Yang dipakai: `unstable_cache`.** Tanpa `cacheComponents`, direktif `"use cache"` tidak tersedia, sehingga data bersama di-cache dengan `unstable_cache` (`lib/data/categories.ts`, fungsi `bacaOpsiKategori`) dan dibatalkan dengan `revalidateTag` (`lib/cache/kategori.ts`).

```mermaid
flowchart LR
  A[Halaman admin atau formulir regulasi] --> B[getCategoryOptions]
  B --> C{Entri cache tag kategori?}
  C -- ada --> D[Kembalikan dari cache]
  C -- tidak ada atau kedaluwarsa --> E[Query Prisma, log cache kategori diambil pukul]
  E --> D
  F[POST, PATCH, DELETE kategori] --> G[invalidasiKategori: revalidateTag kategori expire 0]
  G --> C
```

Diagram ini hanya rancangan, bukan bukti. Buktinya ada pada log di bawah.

| Data | Sifat | Cache | Tag | Pembatalan |
|---|---|---|---|---|
| Opsi kategori (`bacaOpsiKategori`, kunci `["kategori-opsi"]`) | Bersama: sama untuk semua pengguna | `unstable_cache`, `revalidate: 3600` (1 jam, setara profil `hours`) | `kategori` | `revalidateTag("kategori", { expire: 0 })` lewat `invalidasiKategori()` setelah POST, PATCH, DELETE (API) dan aksi admin kategori |
| Regulasi, versi, pengesahan, sesi, akun | Bergantung peran, status, atau pengguna | Tidak di-cache | tidak ada | tidak ada |

`connection()` dipanggil di luar fungsi ber-cache (`getCategoryOptions`) karena di dalam `unstable_cache` tidak boleh ada pembacaan `cookies()`, `headers()`, atau `connection()`. Hanya satu set data yang di-cache (keputusan B): data yang sama untuk semua pengunjung. Data per pengguna tidak boleh masuk cache bersama.

**Pengamatan (pengganti "Data diambil pukul").** Kyrion tidak memiliki halaman katalog dengan teks "Data diambil pukul". Sebagai gantinya, fungsi ber-cache mencetak `[cache] kategori diambil pukul <waktu>` ke log server hanya saat membaca basis data (cache miss). Pengamatan dilakukan pada `next start` (mode produksi), bukan `next dev`. Urutannya: buka halaman yang memakai opsi kategori (satu baris log, miss); muat ulang beberapa kali (tidak ada baris baru, hit); ubah nama satu kategori (invalidasi); buka halaman lagi (baris log baru, miss). Keluaran `start-cache-4.log`:

```
[cache] kategori diambil pukul 2026-12-06T13:11:06.493Z
[cache] kategori diambil pukul 2026-12-06T13:11:44.516Z
[cache] kategori diambil pukul 2026-12-06T13:11:44.596Z
```
Waktu pada log memakai UTC (akhiran Z); 13:11 UTC adalah 20:11 WIB. Baris pertama adalah pengambilan awal dari basis data (miss). Dua baris berikutnya hanya berselang sekitar 80 ms; penyebab adanya dua pengambilan itu belum diselidiki.

**`'max'` dibandingkan dengan `{ expire: 0 }`.** Modul menyarankan `revalidateTag(tag, 'max')` (stale-while-revalidate). Percobaan yang sama diulang dengan `'max'` (`build-max.log`, `start-max.log`) dan pada satu kali pengamatan tidak tampak perilaku stale: data baru langsung terambil, sama seperti `{ expire: 0 }`. Penyebabnya belum dibuktikan (dugaan: profil `'max'` terdokumentasi untuk `"use cache"`, sedangkan yang dipakai di sini `unstable_cache`). Keluaran percobaan `'max'`:

```
[cache] kategori diambil pukul 2026-12-06T13:13:38.180Z
```

Bentuk satu argumen `revalidateTag(tag)` tidak dipakai karena sudah usang. `updateTag` tidak dipakai karena hanya berlaku di Server Action, sedangkan pembatalan juga dipanggil dari Route Handler.

## 3. Kondisi Antarmuka

- **Memuat:** tidak diterapkan. Tidak ada `loading.tsx` di repositori (`app/error.tsx`, `app/not-found.tsx`, `app/regulasi/error.tsx`, dan `app/regulasi/[slug]/not-found.tsx` adalah satu-satunya berkas kondisi). Kyrion tidak menampilkan data layanan eksternal yang lambat, dan `/katalog` tidak ada di PRD.
- **Sebagian (layanan cuaca gagal):** tidak berlaku. Satu-satunya layanan eksternal Kyrion (email OTP) tidak menampilkan data di halaman, sehingga tidak ada bagian halaman yang bisa gagal sebagian. Kegagalannya tampak sebagai kode yang tidak datang (bagian 1).
- **Galat (`app/error.tsx`):** pada `next dev`, baris `throw` sementara ditambahkan ke `app/page.tsx` lalu dikembalikan dengan `git checkout`. Setelah dev overlay ditutup, tampil halaman "Terjadi gangguan" dengan kode galat 2074319945 dan tombol "Coba lagi" (`app/error.tsx:36`). `error.digest` dicatat ke console peramban lewat `useEffect` (`app/error.tsx:20`, `"galat aplikasi"`) dan ditampilkan di halaman (baris 29), sehingga bisa dicocokkan dengan log server.

![Tampilan app/error.tsx](img/modul-09-01-galat-error-tsx.png)

Pencocokan digest dengan log server:

```
⨯ Error: uji error.tsx
    at HomePage (app\page.tsx:26:9)
  24 |
  25 | export default async function HomePage({ searchParams }: HomePageProps) {
> 26 |   throw new Error("uji error.tsx");
     |         ^
  27 |   await wajibMasuk();
  28 |   // Di Next.js 16 searchParams berupa Promise, jadi wajib di-await.
  29 |   const { kategori } = await searchParams; {
  digest: '2074319945'
}
 GET / 500 in 772ms (next.js: 413ms, proxy.ts: 55ms, application-code: 304ms)
```

Kode galat yang tampil di halaman adalah 2074319945, sama dengan digest di log server. Dua baris [browser] galat aplikasi yang muncul lebih dulu di terminal memuat angka 3165761025; asalnya belum diselidiki. Baris throw sementara sudah dikembalikan dengan git checkout.

## 4. Pengujian API

Total `npm test` terakhir (dijalankan sendiri, disimpan di `npm-test-akhir.txt`): 71 berkas, 997 lulus, 3 dilewati (2 di `lib/crypto/kunci.test.ts`, 1 di `lib/crypto/penandatangan.test.ts`; bukan dari Modul 9). `npx tsc --noEmit` dan `npm run lint` tidak menghasilkan temuan.

**Tabel endpoint, skenario, status harapan, dan hasil.** Status harapan dari `docs/api/openapi.yaml` (baris 187-348); nama uji dari berkas uji. Hasil: seluruh uji berkasnya lulus pada `npm test` (22/22, 36/36, 11/11).

| Endpoint | Skenario | Status | Hasil |
|---|---|---|---|
| GET `/api/v1/categories` | daftar berhasil, dua kasus (`route.test.ts:92`, `:101`) | 200 | lulus |
| | query tidak valid, empat kasus (`:110`, `:118`, `:126`, `:133`) | 400 | lulus |
| | penjaga meneruskan penolakan | 401, 403 | lulus |
| | galat tak terduga (`:143`) | 500 | lulus |
| POST `/api/v1/categories` | membuat kategori (`:224`) | 201 | lulus |
| | JSON rusak (`:174`) | 400 | lulus |
| | validasi, tiga kasus (`:182`, `:190`, `:198`) | 422 | lulus |
| | nama atau slug sudah ada (`:208`, `:215`) | 409 | lulus |
| | Origin ditolak (`:154`) | 403 | lulus |
| | galat tak terduga (`:239`, `:244`) | 500 | lulus |
| GET `/api/v1/categories/{id}` | ditemukan (`[id]/route.test.ts:130`) | 200 | lulus |
| | id bukan UUID, atau kategori tidak ada (`:80-116`) | 404 | lulus |
| PATCH `/api/v1/categories/{id}` | ubah berhasil (`:139`) | 200 | lulus |
| | JSON rusak (`:150`) | 400 | lulus |
| | validasi (`:155`) | 422 | lulus |
| | konflik (`:168`) | 409 | lulus |
| | dibaca ulang tidak ada (`:184`) | 404 | lulus |
| | galat tak terduga (`:190`) | 500 | lulus |
| DELETE `/api/v1/categories/{id}` | hapus berhasil (`:198`) | 204 | lulus |
| | kategori masih dipakai (`:207`) | 409 | lulus |
| | balapan: dipakai saat penghapusan (`:216`) | 409 | lulus |
| | kategori tidak ada (`:80-116`) | 404 | lulus |
| GET `/api/v1/categories/{id}/regulations` | ringkasan (`regulations/route.test.ts:62`), daftar kosong (`:81`) | 200 | lulus |
| | query tidak valid: `?category=`, `?page=`, `?x=1&x=2` (`:106-119`) | 400 | lulus |
| | anonim (`:53`) | 401 | lulus |
| | id bukan UUID (`:88`), kategori tidak ada (`:95`) | 404 | lulus |
| | `findCategoryById` atau `getRegulationsByCategory` menolak (`:121-131`) | 500 | lulus |

Catatan kecocokan dengan OpenAPI: tidak ada status uji di luar daftar OpenAPI. `GET /categories/{id}` tidak mendaftarkan 400 di OpenAPI dan tidak diuji. `DELETE /categories/{id}` mendaftarkan 204 (baris 312) tanpa 400. Sebagian kasus `it.each` pada `[id]/route.test.ts` (baris 174 dan 223) tidak diuraikan satu per satu di tabel ini. Uji POST dan GET kategori (22 uji) ditulis pada Modul 9, yang lain ada sejak Modul 8.

Tiga berkas ini berisi 22 + 36 + 11 = 69 uji untuk 6 operasi (5 operasi kategori dan daftar regulasi per kategori), melampaui syarat minimal 15 uji dan lima endpoint.

**Layanan tiruan.** Adapter Mailtrap diuji lewat `fetch` yang diinjeksi (`OpsiMailtrap.fetch`, `mailtrap.ts:11`), dengan skenario pada tabel bagian 1: timeout, status 401/429/4xx/5xx, lima bentuk format respons salah, jaringan, dan tidak bocornya rahasia (`mailtrap.test.ts`: 18 uji, lulus). `vi.mock("next/cache")` dipakai pada enam berkas: `app/admin/aksi-admin.test.ts`, `app/akun/sesi/actions.test.ts`, `app/api/v1/categories/route.test.ts`, `app/api/v1/categories/[id]/route.test.ts`, `app/api/v1/regulations/[slug]/versions/[versionId]/approval/route.test.ts`, dan `lib/cache/kategori.test.ts` (membuktikan `revalidateTag` dipanggil dengan `"kategori"` dan `{ expire: 0 }`). `vi.stubGlobal` tidak dipakai di berkas uji mana pun.

**Keluaran `npm test`** (dijalankan sendiri; cuplikan):

```
 ✓ lib/email/mailtrap.test.ts (18 tests) 27ms
 ✓ app/api/v1/categories/[id]/regulations/route.test.ts (11 tests) 49ms
 ✓ app/api/v1/categories/[id]/route.test.ts (36 tests) 84ms
 ✓ app/api/v1/categories/route.test.ts (22 tests) 81ms
 ✓ lib/cache/kategori.test.ts (1 test) 3ms

 Test Files  71 passed (71)
      Tests  997 passed | 3 skipped (1000)
```

**Lint OpenAPI** (`npx @redocly/cli lint docs/api/openapi.yaml`, Redocly CLI 2.87.0): dokumen valid, 0 galat, 2 peringatan (`info-license` dan `no-server-example.com`), keduanya dibiarkan.

```
Need to install the following packages:
@redocly/cli@2.87.0
node.exe : No configurations were provided -- using built in recommended 
configuration by default.
At line:1 char:1
+ & "C:\Program Files\nodejs/node.exe" "C:\Program Files\nodejs/node_mo ...
+ ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
    + CategoryInfo          : NotSpecified: (No configuratio...ion by default.:String) [], 
    RemoteException
    + FullyQualifiedErrorId : NativeCommandError
 

validating docs\api\openapi.yaml...
Ok to proceed? (y) [1] docs\api\openapi.yaml:2:1 at #/info

Info object should contain `license` field.

1 | openapi: 3.1.0
2 | info:
3 |   title: Kyrion API
4 |   version: 0.3.0

Warning was generated by the info-license rule.

Reference: https://redocly.com/docs/cli/rules/oas/info-license


[2] docs\api\openapi.yaml:35:10 at #/servers/0/url

Server `url` should not point to example.com or localhost.

33 |     Seluruh contoh pada dokumen ini adalah data rekaan (sintetis).
34 | servers:
35 |   - url: http://localhost:3000/api/v1
36 |     description: Pengembangan lokal
37 | security:

Warning was generated by the no-server-example.com rule.

Reference: https://redocly.com/docs/cli/rules/oas/no-server-example-com


docs\api\openapi.yaml: validated in 59ms

Woohoo! Your API description is valid. 🎉
You have 2 warnings.
```
Catatan: kode warna ANSI dibuang dari keluaran di atas dan berkas dikonversi ke UTF-8; isi lainnya tidak diubah. Berkas asli: lint-openapi.txt.

**Koleksi Bruno** (pengganti Postman): `docs/api/bruno` berisi 19 request untuk enam operasi kategori. Dijalankan dengan Bruno CLI 4.4.0: 19/19 request, 24/24 tes, 19/19 assertion. Dua belas request galat memeriksa `Content-Type: application/problem+json`. Run pertama 18/19 karena request 08 (body rusak) mendapat 422; sebabnya `Content-Type` request itu `application/json` sehingga tidak dianggap JSON rusak oleh Bruno. Request diubah menjadi `Content-Type: text/plain` dengan body `{rusak`, lalu 19/19. `curl.exe` mengonfirmasi bahwa aplikasi memberi 400. Sebab di sisi Bruno hanyalah dugaan yang tidak diselidiki lebih jauh.

```
   ✓ errors menunjuk field x
Assertions
   ✓ res.status: eq 400
kategori\17-hapus-berisi-409 (409 Conflict) - 9 ms
Tests
   ✓ Content-Type problem+json
   ✓ pesan memuat alasan penolakan
Assertions
   ✓ res.status: eq 409
kategori\18-hapus-204 (204 No Content) - 16 ms
Assertions
   ✓ res.status: eq 204
kategori\19-detail-sesudah-hapus-404 (404 Not Found) - 8 ms
Assertions
   ✓ res.status: eq 404

📊 Execution Summary
┌───────────────┬────────────────┐
│ Metric        │     Result     │
├───────────────┼────────────────┤
│ Status        │     ✓ PASS     │
├───────────────┼────────────────┤
│ Requests      │ 19 (19 Passed) │
├───────────────┼────────────────┤
│ Tests         │     24/24      │
├───────────────┼────────────────┤
│ Assertions    │     19/19      │
├───────────────┼────────────────┤
│ Duration (ms) │      1314      │
└───────────────┴────────────────┘
```

**Uji mutasi.** Satu baris kode dirusak sengaja: batas `limit` maksimum di `lib/skema.ts:137` diubah dari 50 menjadi 100. Dua uji gagal (satu uji skema dan satu uji handler GET), lalu seluruhnya lulus setelah `git checkout` mengembalikan baris itu. Perubahan tidak dikomit.

```
Dirusak: apps/web/lib/skema.ts:137, batas 50 diubah ke 100
FAIL  lib/skema.test.ts > skemaKueriKategori > menolak { limit: '51' }
AssertionError: expected true to be false // Object.is equality
FAIL  app/api/v1/categories/route.test.ts > GET /api/v1/categories: query tidak valid > limit=51 -> 400 pada field limit, data tidak dibaca
AssertionError: expected 200 to be 400 // Object.is equality
 Test Files  2 failed | 69 passed (71)
      Tests  2 failed | 995 passed | 3 skipped (1000)

Dikembalikan: git checkout -- lib/skema.ts
 Test Files  71 passed (71)
      Tests  997 passed | 3 skipped (1000)
```

## 5. Keputusan Teknis

- **Layanan eksternal = adapter Mailtrap, bukan cuaca.** Cuaca tidak ada di PRD, sedangkan modul memperbolehkan layanan berkunci selama polanya sama. Polanya (timeout, pemeriksaan status, Zod, penanganan kegagalan, konfigurasi dari environment) diterapkan seluruhnya, dengan satu perbedaan sengaja: kegagalan tidak dikembalikan ke klien sebagai 503 (bagian 1).
- **Cache: `unstable_cache`, bukan Cache Components.** Spike diukur: Cache Components membuat tiga rute mengubah status 404 menjadi 200 (bagian 2). Perilaku akses lebih penting daripada mengikuti arah modul. Hanya opsi kategori yang di-cache (data bersama). `revalidate: 3600` mengikuti profil `hours` modul (revalidate 1 jam); batas atasnya dipakai sebagai pengaman bila invalidasi terlewat.
- **`{ expire: 0 }`, bukan `'max'`.** Setelah admin mengubah kategori, formulir regulasi harus langsung menampilkan data baru (admin melihat hasil perubahannya sendiri). Pada percobaan `'max'` tidak terlihat keuntungan stale-while-revalidate di `unstable_cache`, sehingga tidak ada alasan menerima risiko data lama. Kesimpulan ini dari satu kali pengamatan, bukan pembuktian.
- **Teknik tiruan.** `vi.mock("next/cache")` untuk membuktikan `revalidateTag` dipanggil (dan tidak dipanggil pada kasus galat). `vi.mock` pada `@/lib/data/*` dan Prisma agar uji handler tidak menyentuh basis data. `fetch` diinjeksi lewat `OpsiMailtrap.fetch`, bukan `vi.stubGlobal`: tanpa keadaan global, dan tiap uji menyiapkan tiruannya sendiri secara eksplisit. Kekurangannya, kode produksi memiliki parameter tambahan hanya untuk diuji.
- **Mock Prisma, bukan basis data `produk_test`.** Pola ini sudah dipakai di Kyrion sejak tugas sebelumnya: uji berjalan cepat (1,32 detik untuk 71 berkas), tidak memerlukan rahasia atau basis data kedua, dan basis data pengembangan tidak tersentuh. Konsekuensinya kueri SQL nyata tidak diuji oleh uji handler. Dari tujuh berkas uji yang menyebut Prisma, semuanya memock modul itu; empat berkas `lib/data` lain tidak menyebut Prisma dan tidak diperiksa cara aksesnya.
- **Bruno, bukan Postman.** Koleksi Bruno sudah ada di repositori sejak Modul 8, berbentuk berkas teks yang bisa ditinjau di Git, dan bisa dijalankan dari CLI.
- **Hanya kategori yang di-cache.** Data lain bergantung pada peran, status versi, atau pengguna, dan tidak termasuk ruang lingkup modul ini (YAGNI).

## 6. Kendala dan Penyelesaian

| Kendala | Penyelesaian |
|---|---|
| Kontainer PostgreSQL mati saat pengamatan | `docker start kyrion-db-1` |
| `EADDRINUSE` di port 3000 dari server lama | Hentikan proses lama (`Stop-Process`, `netstat -ano \| findstr :3000`), jalankan ulang server |
| `GalatKonfigurasiEmail` saat `next start` dengan `EMAIL_ADAPTER=konsol` | Bukan galat: penjaga sengaja menolak `konsol` di produksi. `EMAIL_ADAPTER` diubah ke `mailtrap` di `.env.local` dan server dijalankan dari terminal sendiri agar variabel terbaca |
| Kode OTP tidak muncul, atau "Terlalu banyak percobaan" | Batas laju 3 per 60 detik; menunggu satu hingga dua menit lalu meminta satu kode baru |
| Log `[cache]` tampak tidak bertambah | Proses yang melayani halaman ternyata bukan proses yang dicatat `Tee-Object`; server dijalankan ulang dengan log baru |
| Request Bruno 08 mendapat 422, bukan 400 | `Content-Type` diubah ke `text/plain` (bagian 4); `curl.exe` mengonfirmasi aplikasi memberi 400 |
| Kutip JSON di PowerShell rusak pada `curl.exe` | Isi JSON ditulis ke berkas lalu `-d "@berkas"` |
| `git add ... && git commit` ditolak sistem izin Claude Code | Commit dijalankan sendiri; jalur `[id]` memakai `git --literal-pathspecs` |

**Yang belum terbukti.** (1) Penyebab `'max'` tidak menunjukkan perilaku stale pada `unstable_cache` hanya dugaan. (2) Entri `unstable_cache` bertahan di disk setelah `next start` dimulai ulang, sementara status invalidasi tampak tidak ikut bertahan (entri lama sempat dilayani setelah restart); ini dugaan dengan batas `revalidate: 3600`. (3) `getCategoryOptions` hanya terbukti lewat log runtime, tidak lewat uji unit sendiri. (4) Penanganan galat pada root layout tidak diuji. (5) Penyebab sisi Bruno pada request 08 tidak diselidiki.

## 7. Catatan Pemanfaatan AI

**Alat:** Claude (percakapan di Project praktikum) untuk perencanaan, rancangan percobaan, tinjauan hasil, dan draf dokumen ini; Claude Code untuk membaca kode, menulis uji dan implementasi cache, serta menyunting dokumentasi di repositori.

**Perintah utama dan bagian yang dipakai** (rinci di [`AI_LOG.md` versi lengkap](https://github.com/arifmuftitharsa/kyrion/blob/4db30c0/AI_LOG.md), tiga baris bertanda `[PRAK]`, 2026-12-06):

1. Uji handler `GET` dan `POST /api/v1/categories` dan uji mutasi: `app/api/v1/categories/route.test.ts`.
2. Cache opsi kategori dengan `unstable_cache`, tag, dan invalidasi, setelah spike Cache Components: `lib/cache/kategori.ts`, `lib/data/categories.ts`, `app/admin/kategori/actions.ts`, `app/api/v1/categories/route.ts`, `app/api/v1/categories/[id]/route.ts`, dan uji terkait.
3. Tes `Content-Type` problem+json pada koleksi Bruno, perbaikan request 08, README, `catatan-desain.md`, dan lint OpenAPI.

**Cara verifikasi.** Semua angka dan keluaran di dokumen ini berasal dari perintah yang dijalankan sendiri: `npm test`, `npx tsc --noEmit`, `npm run lint`, Bruno CLI, `curl.exe`, Redocly, log `next start`, dan `fetch` di console peramban. Hasil uji tidak diterima dari laporan AI. Saya membaca dan mencocokkan uji dengan `route.ts` dan `openapi.yaml`, lalu merusak satu baris kode secara sengaja untuk menguji mutu uji.

**Koreksi terhadap keluaran AI:**

- Claude Code menyatakan tampilan `error.tsx` hanya muncul pada build produksi; ketika dicoba sendiri, tampilan itu muncul pada `next dev` setelah dev overlay ditutup, sesuai modul.
- Claude Code melaporkan commit cache belum dibuat padahal sudah (`4bd9044`); saya memeriksa dengan `git log`.
- Dugaan penyebab request Bruno 08 diuji dengan `curl.exe` sebelum dianggap benar.
- Draf bukti 503 dari layanan cuaca tidak dipakai karena Kyrion tidak memiliki endpoint itu; digantikan log server dan uji.
