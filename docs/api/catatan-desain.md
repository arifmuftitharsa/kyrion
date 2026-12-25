# Catatan Desain API Kyrion

Dokumen ini menjelaskan **alasan** di balik desain API Kyrion. Bentuk persisnya (path, parameter, skema, contoh) ada di [`openapi.yaml`](./openapi.yaml); dokumen ini tidak mengulanginya.

Status: mencakup semua endpoint di `openapi.yaml`: tiga endpoint baca regulasi, pengesahan versi (POST), dua endpoint sesi milik sendiri (GET, DELETE), enam operasi kategori (GET dan POST `/categories`; GET, PATCH, dan DELETE `/categories/{id}`; GET `/categories/{id}/regulations`), dan dua endpoint pemantauan (POST `/vitals` dan GET `/health`), ditambah route catch-all untuk jalur `/api` yang tidak dikenal. Autentikasi memakai cookie sesi, kecuali kedua endpoint pemantauan (bagian 12).

## 1. Dari kebutuhan ke resource

API diturunkan dari kebutuhan produk, bukan dari tabel basis data.

| Kebutuhan | Pertanyaan pengguna | Endpoint |
|---|---|---|
| F-01 | Regulasi apa saja yang ada, dan versi mana yang berlaku sekarang? | `GET /api/v1/regulations` |
| F-02 | Bagaimana riwayat versi satu regulasi? | `GET /api/v1/regulations/{slug}` |
| F-03 | Versi mana yang berlaku pada tanggal tertentu? | `GET /api/v1/regulations/{slug}/current-version` |
| F-01 | Regulasi apa saja yang ada pada satu kategori? | `GET /api/v1/categories/{id}/regulations` |
| F-10 | Bagaimana Admin mengelola kategori? | `GET`, `POST /api/v1/categories`; `GET`, `PATCH`, `DELETE /api/v1/categories/{id}` |
| P-01 | Seberapa cepat halaman tampil di perangkat pengguna? | `POST /api/v1/vitals` |
| N-13 | Apakah aplikasi dan basis datanya hidup? | `GET /api/health` |

Resource utama untuk pembacaan **regulasi**; **kategori** adalah resource kedua, terutama untuk pengelolaan. Versi tidak dijadikan resource tingkat atas karena versi tidak bermakna tanpa regulasinya, sehingga ia muncul sebagai bagian dari regulasi.

`current-version` dimodelkan sebagai sub-resource, bukan sebagai filter pada daftar versi, karena jawabannya selalu **paling banyak satu** versi dan ditentukan oleh aturan bisnis, bukan oleh penyaringan sederhana.

## 2. Penamaan dan pengenal

- Path memakai kata benda jamak berbahasa Inggris (`regulations`), sedangkan rute halaman memakai bahasa Indonesia (`/regulasi`). Keduanya sengaja dibedakan: halaman untuk manusia, API untuk program.
- Regulasi dikenali lewat `slug`, bukan ID basis data. Slug stabil, terbaca, dan sama dengan yang tampil di alamat halaman.
- Kategori, berbeda dari regulasi, dikenali lewat `id` (UUID). Slug kategori dibentuk ulang setiap nama diganti, sehingga tidak stabil sebagai pengenal.
- Awalan `/api/v1` memberi ruang untuk perubahan yang tidak kompatibel di kemudian hari tanpa mematahkan klien lama. `/api/health` ada di luar awalan itu karena dipakai pemeriksa server, bukan klien API.

## 3. Metode dan kode status

Tiga endpoint regulasi hanya membaca, jadi semuanya `GET`: aman dan idempoten. Pengesahan memakai `POST`, pencabutan sesi memakai `DELETE`, dan daftar sesi memakai `GET`. Kategori memakai `GET` untuk membaca, `POST` untuk menambah, `PATCH` untuk mengganti nama, dan `DELETE` untuk menghapus.

| Status | Kapan | Alasan |
|---|---|---|
| 200 | Permintaan sah, termasuk bila hasilnya kosong | Daftar kosong dan "belum ada versi berlaku" adalah jawaban yang sah, bukan galat |
| 201 | Kategori berhasil dibuat; header `Location` menunjuk `/api/v1/categories/{id}` | Resource baru terbentuk |
| 204 | Sesi dicabut atau kategori dihapus | Berhasil dan tidak ada yang perlu dikirim |
| 400 | Parameter query tidak sah, tidak dikenal, atau diulang (pada endpoint yang memvalidasi query), atau body bukan JSON | Kesalahan ada pada bentuk permintaan |
| 401 | Tidak ada sesi yang sah | Pengguna belum masuk |
| 403 | Peran tidak cukup (pengesahan dan pengelolaan kategori khusus Admin), atau header `Origin` tidak sama dengan origin aplikasi (`POST`, `PATCH`, dan `DELETE`) | Pengguna dikenal tetapi tidak berwenang, atau asal permintaan ditolak |
| 404 | Regulasi, versi, sesi, atau kategori tidak ada, atau slug maupun ID di path berformat salah | Resource yang dituju tidak ada |
| 409 | Versi tidak dapat disahkan (bukan Draf atau sudah berubah, belum punya berkas PDF lengkap, atau tanggal berlaku sudah dipakai versi sah lain); nama kategori serupa sudah ada; atau kategori yang akan dihapus masih dipakai regulasi | Permintaan sah, tetapi keadaan data tidak mengizinkan |
| 422 | Body berupa JSON sah tetapi tidak lolos validasi: field tak dikenal, nama tidak sah, atau (pada `PATCH`) tidak ada field yang diubah | Bentuk permintaan terbaca, tetapi isinya ditolak |
| 500 | Galat tak terduga di server | Rincian disimpan di log server, tidak dikirim |
| 503 | Penandatangan belum siap saat pengesahan, atau basis data mati saat `/health` dipanggil | Masalah di sisi operator, bukan kesalahan permintaan |

Tiga keputusan yang perlu dijelaskan:

1. **Kategori tak dikenal menghasilkan 200 dengan daftar kosong, bukan 404.** `category` adalah penyaring atas daftar. Penyaring yang tidak cocok dengan apa pun menghasilkan daftar kosong; daftar regulasinya sendiri tetap ada.
2. **Belum ada versi berlaku menghasilkan 200 dengan `currentVersion: null`, bukan 404.** Dengan begitu 404 hanya punya satu arti (regulasi tidak ada), dan ketiga endpoint memakai bentuk yang sama untuk keadaan ini.
3. **Slug berformat salah dijawab 404, bukan 400, dan diperiksa sebelum query.** Bagi klien, slug yang mustahil dan slug yang tidak terdaftar sama-sama berarti "regulasi itu tidak ada". Lapisan data tidak dipanggil untuk slug berformat salah.

## 4. Format galat

Semua galat memakai Problem Details (RFC 9457) dengan `Content-Type: application/problem+json` dan anggota `type`, `title`, `status`, `detail`, `instance`.

- **Satu pembuat respons galat** (`lib/api/masalah.ts`) dipakai semua endpoint, sehingga bentuknya tidak bisa berbeda antarendpoint. Status HTTP dan `status` di body dibaca dari satu tabel.
- **`type` berbentuk path relatif penuh** (`/problems/<jenis>`). RFC 9457 menganjurkan URI absolut bila memungkinkan, dan bila relatif, memakai path penuh. Kyrion belum punya domain produksi yang tetap, dan mengganti `type` kelak berarti perubahan yang tidak kompatibel, jadi dipilih bentuk yang tidak bergantung pada domain.
- **`errors` hanya ada pada galat validasi**, yaitu 400 `validation-error` dan 422 `unprocessable-content`. Bentuknya `GalatField[]` (`field`, `message`): `field` berisi nama parameter query atau field body, supaya klien bisa menunjukkan letak kesalahannya. Galat Zod tanpa nama diberi `query` atau `body`.
- **Galat 500 selalu berisi kalimat umum yang tetap.** Fungsi pembuat galat tidak menerima objek galat sama sekali, sehingga pesan, nama, atau jejak tumpukan tidak mungkin terkirim. Log server hanya mencatat nama galat.
- **`instance` hanya memuat path**, tanpa query string, supaya nilai yang dikirim klien tidak dipantulkan kembali.

## 5. Validasi masukan

- Parameter path, parameter query yang dipakai, dan body divalidasi di server dengan Zod sebelum dipakai.
- **Skema bersifat ketat**: parameter query dan field body yang tidak dikenal ditolak, tidak diabaikan. Salah ketik nama langsung ketahuan, dan perilaku API tidak bergantung pada masukan yang tidak terdokumentasi.
- **Pengecualian (keterbatasan N-04 yang belum tertutup):** `GET /categories/{id}`, `POST /categories`, `PATCH` dan `DELETE /categories/{id}`, pengesahan versi, `GET /sessions`, `DELETE /sessions/{id}`, `POST /vitals`, dan `GET /health` tidak memeriksa query; parameternya diabaikan.
- **Body** dibaca lewat `bacaJson` (`lib/api/validasi.ts`): body yang bukan JSON dijawab 400 dengan `errors` pada field `body`. JSON yang ditolak skema dijawab 422 lewat `galatValidasi`, yang memakai pemetaan galat yang sama dengan validasi query (`susunGalatField`) dengan nama bawaan `body`. Untuk field tak dikenal, pesannya masih "Parameter tidak dikenal".
- **Ukuran body dan `Content-Type` tidak diperiksa** oleh `bacaJson`. `POST /vitals` membaca body-nya sendiri dan menolak yang lebih dari 2048 karakter, karena pengirimnya anonim.
- Nama kategori yang tidak menghasilkan slug (tanpa huruf atau angka) lolos skema, lalu dijawab 422 oleh Route Handler.
- **Parameter yang diulang ditolak.** Tanpa aturan ini, `?date=A&date=B` bisa ditafsirkan berbeda oleh lapisan yang berbeda.
- **Kunci `__proto__` diperlakukan sebagai parameter biasa** dan ikut ditolak. Objek query disusun dengan `Object.fromEntries`, yang selalu membuat properti biasa.
- **Tanggal harus tanggal kalender yang sah** berformat `YYYY-MM-DD`; `2026-02-30` ditolak.
- Pola slug didefinisikan sekali dan dipakai oleh semua skema yang membutuhkannya.

## 6. Bentuk respons sukses

- **Pembungkus `{ "data": ... }`** dipakai di semua respons sukses. Ini memberi tempat untuk metadata (misalnya paginasi) tanpa mengubah bentuk yang sudah dipakai klien. Pengecualiannya `/health`, yang hanya berisi `status`.
- **Daftar tidak memuat seluruh versi**, hanya versi yang berlaku. Riwayat lengkap tersedia di endpoint detail. Ini menjaga respons daftar tetap kecil.
- **`date` dikembalikan di respons versi berlaku**, yaitu tanggal acuan yang benar-benar dipakai. Bila klien tidak mengirim `date`, ia tetap tahu tanggal mana yang digunakan server.
- Nilai yang bisa tidak ada ditulis `null` secara eksplisit, bukan dihilangkan, supaya bentuk respons tetap.

## 7. Aturan versi berlaku

Versi yang berlaku pada tanggal T adalah, di antara versi yang pernah disahkan (Sah atau Digantikan), versi dengan tanggal mulai berlaku paling akhir yang tidak melewati T.

- Aturan ini ditulis **satu kali** sebagai fungsi murni di `lib/domain/versi.ts` dan dipanggil oleh halaman maupun API. Route Handler tidak memuat aturan bisnis.
- Untuk tanggal lampau, hasilnya bisa versi yang kini berstatus Digantikan. Itu sengaja: yang ditanyakan adalah ketentuan yang berlaku saat itu.
- Versi Draf dan Dibatalkan tidak pernah keluar dari API baca. Penyaringannya ada di lapisan data.
- "Hari ini" dihitung di zona waktu Asia/Jakarta, bukan UTC.

## 8. Tembolok

Semua respons memakai `Cache-Control: no-store`. Isi regulasi bisa berubah saat versi baru disahkan, dan respons memerlukan sesi, sehingga respons tidak boleh disimpan perantara.

## 9. Yang belum ada

| Hal | Keadaan | Rencana |
|---|---|---|
| Paginasi daftar regulasi | Tidak ada, termasuk daftar regulasi per kategori. Yang berpaginasi hanya `GET /categories`: `page` (bawaan 1, maksimum 10000), `limit` (bawaan 10, maksimum 50), dan `meta: { page, limit, total }`. `total` bisa sesaat tidak sinkron dengan `data` saat ada penulisan bersamaan (isolasi bawaan basis data; belum direproduksi). | Untuk daftar regulasi belum dibutuhkan (YAGNI); pembungkus `data` memungkinkan penambahan kelak |
| Penentu seri dua versi bertanggal sama | Sisi tulis: pengesahan ditolak bila ada versi lain pada regulasi yang sama berstatus SAH atau DIGANTIKAN dengan tanggal berlaku sama. Pemeriksaannya di `isiTransaksiSahkan` (`lib/data/pengesahan.ts`), di dalam transaksi pengesahan; hasilnya `VersionEffectiveDateTakenError`, dijawab 409 (API) atau `PESAN_TANGGAL_KEMBAR` (UI). UI juga punya pra-cek (`alasanTolakSahkan`) untuk pesan cepat. Sisi baca: tetap mengikuti urutan dari lapisan data, masih sementara. | Perlindungan terhadap dua pengesahan bersamaan atas tanggal yang sama belum diuji. |

## 10. Pengujian

- Endpoint di `openapi.yaml` punya uji Vitest pada handler-nya. Uji handler mencakup jalur berhasil dan jalur gagal sesuai endpoint: `GET` dan `POST /categories` (`app/api/v1/categories/route.test.ts`), `GET`, `PATCH`, `DELETE /categories/{id}`, dan `GET /categories/{id}/regulations`.
- `skemaKategoriBaru` (body `POST /categories`) tidak punya uji sendiri, tetapi dijalankan lewat uji handler `POST` (nama kosong, terlalu pendek, bukan string, tanpa huruf atau angka, dan field asing). `cakupan-guard.test.ts` memeriksa bahwa route-nya terdaftar dan memanggil `jagaRoute(`.
- Sejak v1.0 semua operasinya juga dijalankan di CI terhadap build produksi dan PostgreSQL sungguhan, sebagai anonim, dua Sivitas, dan Admin (`e2e/matriks-akses.spec.ts`).
- Lapisan data ditiru di uji handler, sehingga uji tidak membutuhkan basis data dan memeriksa handler saja. Yang **tidak** dibuktikan uji ini adalah kueri ke basis data sungguhan. Untuk endpoint selain kategori, itu diperiksa dengan permintaan nyata ke server pengembangan. Endpoint kategori diperiksa dengan cara itu **hanya sebagian** (tabel di bawah).
- Cakupan uji manual kategori dengan `curl.exe` pada 27 November 2026 ([modul-08-uji-manual.md](../praktikum/bukti/modul-08-uji-manual.md); angka dalam kurung adalah nomor kasus). Hasilnya tabel yang dilaporkan penguji, tanpa keluaran mentah. Yang tidak tercantum di kolom kedua **belum** dibuktikan dengan permintaan nyata:

  | Operasi | Terbukti (nomor kasus) | Belum terbukti |
  |---|---|---|
  | `GET /categories` | Admin 200 (01), 400 `limit=51` (02); anonim 401 (03); Sivitas 403 (04) | 500 |
  | `POST /categories` | Admin 201 (05), 409 (06), 422 field asing (07), 400 (08), 403 tanpa Origin (09) | 401, 403 peran, 500, 422 sebab lain |
  | `GET /categories/{id}` | Admin 200 (10), 404 (11, 19) | 401, 403, 500 |
  | `PATCH /categories/{id}` | Admin 200 (12), 422 body `{}` (13), 404 (14) | 400, 401, 403 (peran maupun tanpa Origin), 409, 500, 422 sebab lain |
  | `DELETE /categories/{id}` | Admin 409 (17), 204 (18) | 401, 403 (peran maupun tanpa Origin), 404, 500 |
  | `GET /categories/{id}/regulations` | Sivitas 200 (15), 400 (16) | 401, 404, 500, akses Admin |
- Aturan versi berlaku diuji terpisah sebagai fungsi murni.
- Daftar operasi di `openapi.yaml` dibandingkan dengan handler di kode (`lib/api/openapi.test.ts`), jadi operasi yang ditambah atau dihapus di satu sisi saja menggagalkan CI. Isi respons dan kode statusnya tidak ikut dibandingkan.
- Spesifikasi diperiksa dengan `npx @redocly/cli lint docs/api/openapi.yaml`. Hasil untuk v1.0 ada di [bukti-lint-redocly-v1.0.txt](bukti-lint-redocly-v1.0.txt): sah, dengan dua peringatan: alamat pengembangan lokal ikut tercantum, dan `/health` tidak punya jawaban 4xx. Hasil untuk v0.3 ada di [bukti-lint-redocly.txt](bukti-lint-redocly.txt).

Cara menjalankan uji: `npm test` di `apps/web`.

## 11. Label status Digantikan

Label "Digantikan" dihitung saat dibaca (`terapkanStatusTurunan` di `lib/domain/versi.ts`, dipasang di lapisan data), bukan disimpan. Status SAH dan DIGANTIKAN yang tersimpan diperlakukan sama sebagai "pernah disahkan".

- **Nilai di basis data tidak sama dengan label di aplikasi.** Hasil `psql` yang menampilkan SAH untuk versi yang di aplikasi tampil Digantikan bukan galat.
- **Versi yang disahkan dengan tanggal berlaku lebih awal dari versi berlaku saat ini langsung tampil Digantikan.** Itu disengaja: yang menentukan label adalah tanggal berlaku terhadap hari ini (WIB), bukan urutan pengesahan.
- Guard dan operasi tulis (`versiBolehDiubah`, `versiBolehDihapus`, filter `DRAF`) tetap memakai status tersimpan.

## 12. Autentikasi dan akses

Autentikasi memakai cookie sesi (skema `cookieSesi` di `openapi.yaml`), bukan token bearer. Keputusan hak peran ada di fungsi murni `putuskanAkses` (`lib/akses/keputusan.ts`), dan `jagaRoute` (`lib/akses/jaga-route.ts`) menerjemahkannya menjadi respons untuk Route Handler.

- **Tanpa sesi: 401.** `putuskanAkses` mengembalikan "masuk" bila sesi kosong; `jagaRoute` menjawab `/problems/unauthenticated` dengan `detail` "Perlu masuk.".
- **Peran tidak cukup: 403.** Peran ADMIN selalu diizinkan, SIVITAS hanya untuk syarat "masuk", dan peran lain, termasuk yang tidak dikenal, ditolak (deny by default). Jawabannya `/problems/forbidden` dengan `detail` "Tidak diizinkan.".
- **Pengesahan khusus Admin.** Handler `POST` di `app/api/v1/regulations/[slug]/versions/[versionId]/approval/route.ts` memanggil `jagaRoute("admin", ...)`, sehingga peran selain ADMIN dijawab 403.
- **Akses kategori.** Lima operasi pengelolaan (`GET` dan `POST /categories`; `GET`, `PATCH`, dan `DELETE /categories/{id}`) memanggil `jagaRoute("admin", ...)`, sehingga khusus Admin. `GET /categories/{id}/regulations` memakai `jagaRoute("masuk", ...)`, jadi terbuka untuk Admin dan Sivitas yang sudah masuk. Bedanya disengaja: operasi itu membaca daftar regulasi (F-01), bukan mengelola kategori. Karena daftar kategori khusus Admin dan `GET /regulations` tidak memuat `id` kategori, Sivitas tidak memperoleh `id` itu dari kedua endpoint tersebut; mereka tetap bisa menyaring dengan `GET /regulations?category={slug}`.
- **Endpoint tanpa sesi.** `POST /vitals` dan `GET /health` tidak memanggil `jagaRoute`, karena harus bisa dipanggil sebelum login. Keduanya terdaftar sebagai pengecualian beserta alasannya di `lib/akses/cakupan-guard.test.ts`.
- **Origin.** `periksaOrigin` (`lib/api/origin.ts`) dipakai rute berbasis cookie (`POST`, `PATCH`, `DELETE`), karena Next.js hanya memeriksa Origin untuk Server Action. Origin yang diizinkan adalah origin `BETTER_AUTH_URL`; permintaan tanpa header `Origin` ditolak (tanpa fallback `Referer`) dengan 403 dan `detail` "Origin tidak diizinkan.". Pada endpoint pengesahan, pemeriksaan ini dipanggil sebelum `jagaRoute`, sehingga permintaan anonim dengan Origin salah dijawab 403, bukan 401.

## 13. Penandatangan belum siap (503)

Pengesahan gagal tertutup bila penandatangan belum siap. Ada dua pemicu di kode:

- Kunci privat atau keyring tidak valid. `siapkanPenandatanganDariEnv` (`lib/data/penandatangan-env.ts`) membungkus galat penandatangan dan keyring menjadi `PenandatanganBelumSiapError` dengan pesan tetap, tanpa jalur berkas.
- Kunci tidak terdaftar atau tidak berstatus AKTIF di tabel `signing_keys` saat transaksi pengesahan (`lib/data/pengesahan.ts`).

API menjawab 503 `/problems/service-unavailable` (Galat503 di `openapi.yaml`); Server Action menampilkan `PESAN_KUNCI_BELUM_SIAP`. Penyebabnya konfigurasi sisi operator, bukan kesalahan permintaan.

## 14. Jalur `/api` yang tidak dikenal

`app/api/[[...jalur]]/route.ts` menjawab 404 `application/problem+json` (`detail` "Sumber daya tidak ditemukan.") untuk GET, POST, PUT, PATCH, dan DELETE. Route ini sengaja tanpa `jagaRoute` dan `periksaOrigin`, sehingga anonim maupun pengguna masuk mendapat jawaban yang sama dan keberadaan jalur tidak bocor. Segmen yang lebih spesifik (`auth/[...all]`, `v1/...`) tetap diutamakan router.
