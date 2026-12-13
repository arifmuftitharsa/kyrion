# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

Nama/NIM : Arif Mufti Tharsa / 105224041
Repositori : https://github.com/arifmuftitharsa/kyrion (keadaan `main` pada commit `579d15f`, aplikasi di `apps/web`)
Pustaka : better-auth 1.7.22 (plugin Email OTP), Next.js 16.4.6, Prisma 7.10.1

Seluruh bukti diambil pada 11 Desember 2026 dari server pengembangan lokal dengan akun dan data rekaan. Berkas bukti mentah ada di `docs/praktikum/bukti/`: `modul-10-vitest.txt`, `modul-10-curl.txt`, dan `modul-10-regresi.txt`. Nilai cookie sesi tidak pernah ditulis ke berkas mana pun.

## 1. Rancangan Autentikasi

Kyrion masuk memakai kode sekali pakai (OTP) yang dikirim ke email kampus, tanpa kata sandi. Rancangan ini menyimpang dari contoh modul (email dan kata sandi), sehingga butir "algoritma hash kata sandi" dijawab dengan "tidak berlaku" dan diganti parameter OTP.

| Aspek | Rancangan | Sumber |
|---|---|---|
| Metode masuk | Email OTP (plugin Email OTP Better Auth). Hanya dua jalur auth yang boleh dipanggil dari luar: `POST /email-otp/send-verification-otp` dan `POST /sign-in/email-otp` | `lib/auth/izin.ts:6-9` |
| Pembatasan akun | Hanya alamat email kampus (domain dicocokkan persis). Diperiksa di hook `before` untuk kedua jalur OTP (galat 400 `EMAIL_BUKAN_KAMPUS`) dan sekali lagi di `user.create.before` | `lib/auth/index.ts:91-95,109-114` |
| Parameter OTP | 6 digit, berlaku 300 detik, maksimum 3 percobaan | `lib/auth/index.ts:70-74` |
| Penyimpanan OTP | Disimpan sebagai HMAC-SHA256 (heksadesimal) dengan kunci turunan dari `BETTER_AUTH_SECRET` (label `kyrion-otp-v1`) di kolom `verifications.value`; kode asli tidak disimpan | `lib/auth/otp.ts:6-13` |
| Strategi sesi | Sesi di basis data (tabel `sessions`), bukan JWT. Cookie hanya membawa token acak. Sesi dapat dicabut dengan menghapus barisnya. `cookieCache` tidak diaktifkan | `lib/auth/index.ts` |
| Masa berlaku | 7 hari (`expiresIn` = 60 x 60 x 24 x 7). `updateAge` dan `freshAge` tidak diatur, sehingga memakai bawaan pustaka (86.400 detik) | `lib/auth/index.ts:61` |
| Cookie sesi | Nama `better-auth.session_token` (diawali `__Secure-` bila `BETTER_AUTH_URL` berawalan `https://`), `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` sama dengan masa berlaku sesi. Atribut `Secure` mengikuti awalan tersebut, bukan `NODE_ENV` | konfigurasi dan perilaku pustaka |
| Peran dan status akun | Setiap permintaan membaca ulang `role` dan `isActive` dari basis data (`bacaSesi` memanggil `findActiveUserById`), sehingga perubahan peran atau penonaktifan berlaku seketika. Akun nonaktif ditolak 403 saat sesi dibuat | `lib/sesi.ts:17-23`; `lib/auth/index.ts:116-125` |

![Alur OTP dan pembentukan sesi](img/modul-10-01-alur-otp-sesi.png)

**Hash kata sandi dan batas panjang: tidak berlaku.** Pada versi 0.2 Kyrion memakai kata sandi Admin dengan hash scrypt. Kolom `password_hash` dihapus oleh migrasi `20261113154720_hapus_password_hash`, dan kode `lib/crypto/password.ts` dihapus karena tidak lagi dipanggil (`KEPUTUSAN.md`, commit `50a7c42`). Risiko yang menggantikan kata sandi: (a) menebak OTP, yaitu 3 percobaan terhadap 1.000.000 kemungkinan (3 per sejuta) untuk setiap OTP yang berlaku 300 detik; (b) pengambilalihan kotak surat kampus; (c) pengiriman OTP berulang ke satu alamat.

Pembatasan laju yang dikonfigurasi: `/email-otp/send-verification-otp` dan `/sign-in/email-otp` masing-masing 3 permintaan per 60 detik, ditambah jeda per email (`lib/auth/jeda.ts:15`, dipegang lewat `globalThis` di `lib/auth/index.ts:22-23`). **Temuan:** opsi `rateLimit.enabled` tidak diisi, dan bawaan pustaka adalah aktif hanya pada mode produksi (`node_modules/better-auth/dist/context/create-context.mjs:172`, `enabled: options.rateLimit?.enabled ?? isProduction`). Akibatnya batas 3 per 60 detik **tidak berlaku saat `npm run dev`**, sedangkan jeda per email berlaku di semua lingkungan. Penyimpanan batas laju dan jeda ada di memori proses, sehingga hilang saat server dimulai ulang. Hal ini belum diuji dan belum dicatat di `docs/keamanan.md` bagian 6.

**Pembuatan akun ADMIN dan alasan `role` tidak dapat diisi dari input.**
- Akun Admin dibuat hanya lewat skrip seed `prisma/seed.ts`. Alamatnya dibaca dari variabel lingkungan `ADMIN_SEED_EMAIL` (harus email kampus, kalau tidak seed berhenti dengan galat), lalu `user.upsert` menetapkan `role: "ADMIN"` dan `isActive: true`. Tidak ada halaman atau endpoint untuk mengangkat Admin.
- Field `role` didaftarkan sebagai `additionalFields` dengan `input: false` dan `required: false` (`lib/auth/index.ts:60`), sehingga pustaka tidak menerima nilainya dari badan permintaan. Akun baru mendapat peran dari bawaan basis data: `role UserRole @default(SIVITAS)` (`prisma/schema.prisma:49`).
- Lapis tambahan: jalur `sign-up/email` dan `update-user`, yang biasanya menjadi tempat menyuntikkan `role`, tidak ada di allowlist dan dijawab 404 (bukti D1 dan D2 di bagian 4).

## 2. Matriks Akses

Peran: **Tamu** (anonim), **Sivitas**, dan **Admin**. Sel berisi "ya" atau kode status penolakan. Matriks ini diringkas dari `docs/keamanan.md` bagian 2 tanpa mengubah satu pun keputusan akses; kolom bukti dan daftar "belum dibuktikan dinamis" per baris tetap ada di berkas itu, dan tabel di sana sudah sesuai dengan kode pada commit `579d15f`.

| Sumber daya : aksi | Tamu | Sivitas | Admin |
|---|---|---|---|
| `GET /masuk` | ya | dialihkan ke `/` | dialihkan ke `/admin/regulasi` |
| `GET /`, `GET /akun/sesi` | 307 ke `/masuk` | ya | ya |
| `GET /regulasi/[slug]` | 307 ke `/masuk` | ya, tanpa tautan unduh dan banding | ya, plus unduh dan banding |
| `GET /admin/**` (19 halaman) | 307 ke `/masuk` | 404 | ya |
| Server Action admin (15 aksi) | redirect `/masuk` | `notFound` (404) | ya |
| Server Action `cabutSesiSaya` | redirect `/masuk` | hanya sesi sendiri | hanya sesi sendiri |
| Server Action `keluar` | terbuka | ya | ya |
| `GET /admin/.../berkas` | 307 (proxy); 401 bila langsung ke handler | 403 | 200 |
| `GET /api/v1/regulations`, `/{slug}`, `/{slug}/current-version` | 401 | 200 (metadata) | 200 |
| `GET /api/v1/categories/{id}/regulations` | 401 | 200 (metadata) | 200 |
| `GET /api/v1/sessions` | 401 | milik sendiri | milik sendiri |
| `DELETE /api/v1/sessions/{id}` | 401 ber-Origin (403 tanpa Origin) | sesi sendiri 204; sesi orang lain 404 | sama dengan Sivitas |
| `POST /api/v1/regulations/{slug}/versions/{id}/approval` | 401 | 403 | ya (Origin wajib) |
| `GET`, `POST /api/v1/categories` | `GET` 401; `POST` 403 tanpa Origin atau 401 ber-Origin | 403 | ya (`POST` wajib Origin) |
| `GET`, `PATCH`, `DELETE /api/v1/categories/{id}` | `GET` 401; `PATCH` dan `DELETE` 403 tanpa Origin atau 401 ber-Origin | 403 | ya (`PATCH` dan `DELETE` wajib Origin) |
| Jalur `/api` tak dikenal dan `/api/auth/*` di luar allowlist | 404 | 404 | 404 |

**Aturan kepemilikan.** Satu-satunya objek milik pengguna adalah **sesi masuk**: kolom `userId` pada tabel `sessions`. Daftar sesi memakai `where: { userId, expiresAt: { gt: sekarang } }` (`lib/data/sesi.ts:16`), dan pencabutan memakai `deleteMany({ where: { id, userId } })` (`lib/data/sesi.ts:26`) dengan `userId` milik pemanggil. Tidak ada peran yang boleh melewati aturan ini: Admin pun hanya dapat melihat dan mencabut sesinya sendiri. Data regulasi, versi, dan kategori adalah dokumen kampus bersama, sehingga aksesnya diatur oleh peran saja dan tidak berpemilik.

**Kode status penolakan.**

| Pintu masuk | Tanpa sesi | Peran tidak cukup | Objek milik pengguna lain |
|---|---|---|---|
| Halaman | redirect `/masuk` (307) | 404 | tidak ada objek berpemilik di halaman |
| Server Action | redirect `/masuk` | `notFound()` (404) | tidak berlaku |
| Route Handler | 401 (`application/problem+json`) | 403 | 404, sama dengan objek yang tidak ada |

## 3. Penegakan di Server

Lapis pemeriksaan, dari yang paling luar:

![Lapis penegakan akses](img/modul-10-02-lapis-penegakan-akses.png)

Keputusan akses dipusatkan di `putuskanAkses` (`lib/akses/keputusan.ts:9-14`) dengan prinsip deny by default: tanpa sesi berarti "masuk"; Admin "izinkan"; Sivitas diizinkan hanya bila syaratnya "masuk"; selain itu, termasuk peran yang tidak dikenal, "tolak". Peran dan status akun selalu dibaca dari basis data oleh `bacaSesi`, bukan dipercaya dari cookie.

| Pintu masuk | Jumlah | Pemeriksaan sesi dan izin | Kepemilikan |
|---|---|---|---|
| Halaman `/admin/**` | 19 | `wajibAdmin()` (`lib/sesi.ts:27-50`): tanpa sesi redirect `/masuk`, peran Sivitas `notFound()` | tidak berlaku |
| Halaman `/`, `/akun/sesi`, `/regulasi/[slug]` | 3 | `wajibMasuk()` atau `wajibAdmin()` sesuai halaman | tidak berlaku |
| Halaman `/masuk` | 1 | sengaja terbuka (`cakupan-guard.test.ts:42`) | tidak berlaku |
| Server Action admin | 15 aksi di 5 berkas `actions.ts` | `wajibAdmin()` sebagai `await` pertama | tidak berlaku |
| Server Action `cabutSesiSaya` | 1 | `wajibMasuk()` (`app/akun/sesi/actions.ts:14`) | `cabutSesi(id, sesi.userId)` |
| Server Action `keluar` | 1 | sengaja terbuka (`signOut`) | tidak berlaku |
| Route Handler | 12 `route.ts`: 10 memakai `jagaRoute`, 2 pengecualian | `jagaRoute("masuk")` atau `jagaRoute("admin")` (`lib/akses/jaga-route.ts:10-34`); metode tulis memeriksa Origin | `sessions/route.ts` dan `sessions/[id]/route.ts` meneruskan `userId` sesi ke kueri |

Dua pengecualian Route Handler: `api/auth/[...all]` dijaga oleh hook `before` dan allowlist (`lib/auth/izin.ts`; semua jalur di luar dua jalur OTP dijawab `NOT_FOUND`), dan `api/[[...jalur]]` yang menjawab problem+json 404 untuk semua metode.

Daftar di atas tidak hanya dokumentasi. `lib/akses/cakupan-guard.test.ts` (43 uji) menyimpan inventaris 12 `route.ts` dan memeriksa bahwa setiap halaman dan Server Action memanggil penjaga yang sesuai, sehingga pintu masuk baru tanpa penjaga membuat uji gagal.

**Peran `proxy.ts`.** `proxy.ts` hanya memeriksa **keberadaan** cookie lewat `getSessionCookie` dan mengalihkan ke `/masuk` bila tidak ada (`proxy.ts:8-13`). Pustaka sendiri menandai fungsi ini tidak aman, sebab cookie palsu pun lolos, dan CVE-2025-29927 menunjukkan akibatnya bila middleware menjadi satu-satunya pagar. Matcher mengecualikan `/masuk`, `/api`, dan aset statis (`proxy.ts:18`), jadi Route Handler tidak pernah bergantung padanya. Hasil uji cookie palsu ada di bagian 4 (skenario 4 sampai 7):

- tanpa cookie, halaman admin dialihkan oleh `proxy.ts` (307, tanpa header `Content-Type`);
- dengan cookie palsu, `proxy.ts` meloloskan karena cookie ada, lalu penjaga di server mengalihkan ke `/masuk` (307, kali ini dengan `Content-Type: text/html` karena berasal dari render server). Beda header ini pengamatan yang konsisten dengan rancangan; pembuktian pendukungnya adalah `proxy.test.ts` dan pembacaan kode;
- dengan cookie Sivitas yang asli, `proxy.ts` meloloskan dan penjaga server menjawab 404;
- API dengan cookie palsu dijawab 401.

## 4. Bukti Uji Akses Tidak Sah

Tabel skenario. Kolom "diharapkan" ditentukan dari rancangan sebelum permintaan dijalankan. Nomor kasus merujuk judul `###` di `docs/praktikum/bukti/modul-10-curl.txt`. Dua akun uji rekaan: Sivitas A `sivitas.uji.kyrion@student.universitaspertamina.ac.id`, Sivitas B `sivitas2.uji.kyrion@student.universitaspertamina.ac.id`; Admin memakai akun Admin yang sudah ada di basis data lokal.

| No | Kasus | Peran | Permintaan | Diharapkan | Aktual |
|---|---|---|---|---|---|
| 1 | C1 | Tamu | `GET /api/v1/sessions` | 401 | 401 |
| 2 | C2 | Sivitas | `GET /api/v1/categories` | 403 | 403 |
| 3 | C3 | Admin | `GET /api/v1/categories` | 200 | 200 |
| 4 | C4a | Tamu | `GET /admin/kategori` | 307 ke `/masuk` | 307 ke `/masuk` |
| 5 | C4b | Cookie palsu | `GET /admin/kategori` | 307 ke `/masuk` | 307 ke `/masuk` |
| 6 | C4c | Sivitas | `GET /admin/kategori` | 404 | 404 |
| 7 | C4d | Cookie palsu | `GET /api/v1/sessions` | 401 | 401 |
| 8 | D1 | Tamu | `POST /api/auth/sign-up/email` dengan `role: "ADMIN"` | ditolak | 404 |
| 9 | D2 | Sivitas | `POST /api/auth/update-user` dengan `role: "ADMIN"` | ditolak | 404 |
| 10 | D2b | Sivitas, setelah D2 | `GET /api/v1/categories` | tetap 403 | 403 |
| 11 | F1, F2 | Sivitas A dan B | `GET /api/v1/sessions` | masing-masing hanya sesinya sendiri | satu sesi milik masing-masing, `id` berbeda |
| 12 | F3 | Sivitas A | `DELETE /api/v1/sessions/{id sesi B}` | 404 | 404 |
| 13 | F4 | Sivitas A | `DELETE /api/v1/sessions/{id tidak ada}` | 404, sama dengan nomor 12 | 404, isi sama (hanya `instance` berbeda) |
| 14 | F5 | Sivitas B, setelah nomor 12 | `GET /api/v1/sessions` | sesi B masih ada | 200, `id` sama |

Keluaran inti (nilai cookie tidak pernah ditampilkan):

```
### C1 tanpa cookie: GET /api/v1/sessions
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
{"type":"/problems/unauthenticated","title":"Belum masuk","status":401,"detail":"Perlu masuk.","instance":"/api/v1/sessions"}

### C2 cookie Sivitas: GET /api/v1/categories
HTTP/1.1 403 Forbidden
content-type: application/problem+json
{"type":"/problems/forbidden","title":"Tidak berwenang","status":403,"detail":"Tidak diizinkan.","instance":"/api/v1/categories"}

### C3 cookie Admin: GET /api/v1/categories
HTTP/1.1 200 OK
content-type: application/json
{"data":[{"id":"01a17097-f889-7f09-8ef9-7910b18166c2","name":"Akademik","slug":"akademik"},{"id":"01a17097-f88a-710b-8e2b-65657ac341c5","name":"Kemahasiswaan","slug":"kemahasiswaan"}],"meta":{"page":1,"limit":10,"total":2}}
```

Uji akses halaman dan cookie palsu (hanya header respons):

```
### C4a halaman admin tanpa cookie
HTTP/1.1 307 Temporary Redirect
location: /masuk
### C4b halaman admin cookie palsu
HTTP/1.1 307 Temporary Redirect
location: /masuk
Content-Type: text/html; charset=utf-8
### C4c halaman admin cookie Sivitas asli
HTTP/1.1 404 Not Found
Content-Type: text/html; charset=utf-8
### C4d API cookie palsu: GET /api/v1/sessions
HTTP/1.1 401 Unauthorized
content-type: application/problem+json
```

Uji injeksi `role=ADMIN` dan uji kepemilikan:

```
### D1 sign-up dengan role=ADMIN: POST /api/auth/sign-up/email
HTTP/1.1 404 NOT_FOUND
{"message":"Not Found"}
### D2 update-user role=ADMIN dengan cookie Sivitas: POST /api/auth/update-user
HTTP/1.1 404 NOT_FOUND
{"message":"Not Found"}
### D2b setelah D2, cookie Sivitas ke GET /api/v1/categories (harus tetap 403)
HTTP/1.1 403 Forbidden
### F3 A mencabut sesi milik B
HTTP/1.1 404 Not Found
{"type":"/problems/not-found","title":"Tidak ditemukan","status":404,"detail":"Sesi tidak ditemukan.","instance":"/api/v1/sessions/01a26419-3023-733d-b24a-0ce354e7f249"}
### F4 A mencabut id yang tidak ada
HTTP/1.1 404 Not Found
{"type":"/problems/not-found","title":"Tidak ditemukan","status":404,"detail":"Sesi tidak ditemukan.","instance":"/api/v1/sessions/01a26419-3023-733d-b24a-0ce354e7f000"}
### F5 sesi B setelah F3
HTTP/1.1 200 OK
{"data":[{"id":"01a26419-3023-733d-b24a-0ce354e7f249", ... "current":true}]}
```

F3 dan F4 diuji terhadap basis data sungguhan lewat server yang berjalan, bukan lewat tiruan.

**Keluaran `npx vitest run`** (commit `579d15f`, dijalankan di `apps/web`, berkas `modul-10-vitest.txt`):

```
 Test Files  75 passed (75)
      Tests  1031 passed | 11 skipped (1042)
   Start at  14:46:02
   Duration  2.02s
```

Tidak ada uji gagal. Sebelas uji yang dilewati semuanya bersyarat dan tidak menyangkut autentikasi atau otorisasi:

| Uji | Jumlah | Alasan (dari kode) |
|---|---|---|
| `lib/domain/versi-berlaku.kasus.test.ts` | 8 | `describe.skipIf(!urlUji)`: dijalankan hanya bila `KYRION_TEST_DATABASE_URL` diisi (uji sisi SQL `versi_berlaku_pada`); variabel itu tidak diisi pada mesin ini |
| `lib/crypto/kunci.test.ts` | 2 | `it.skipIf(!POSIX)`: pemeriksaan izin berkas 0o600 tidak berlaku di Windows |
| `lib/crypto/penandatangan.test.ts` | 1 | `it.skipIf(!POSIX)`: alasan sama |

**Uji regresi saat filter kepemilikan dilepas sementara** (berkas `modul-10-regresi.txt`). Satu baris di `lib/data/sesi.ts` diubah, uji dijalankan, lalu berkas dikembalikan dengan `git checkout`. Perubahan itu tidak pernah di-commit.

```
### E1 perubahan sementara (filter kepemilikan dilepas)
-  const { count } = await getPrisma().session.deleteMany({ where: { id, userId } });
+  const { count } = await getPrisma().session.deleteMany({ where: { id } });
### E2 npx vitest run lib/data/sesi.test.ts (filter dilepas)
     × where memuat id DAN userId
     ✓ A mencabut sesi B: tidak ada baris cocok -> false
     ✓ hanya milik userId, belum kedaluwarsa, terbaru dulu, tanpa token/ip/UA
 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
### E3 setelah git checkout -- lib/data/sesi.ts
## praktikum/modul-10
### E4 npx vitest run lib/data/sesi.test.ts (filter dipulihkan)
 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Setelah `git checkout`, `lib/data/sesi.ts` tidak muncul lagi pada `git status`, dan uji kembali lulus 3 dari 3.

**Batas bukti.**
- Uji regresi di atas mengunci **argumen `where`**: `lib/data/sesi.test.ts` meniru Prisma, sehingga uji "A mencabut sesi B -> false" tetap lulus saat filter dilepas (tiruan memang mengembalikan `count: 0`). Yang gagal hanya uji yang memeriksa isi `where`. Uji `sessions/[id]/route.test.ts` dan `akun/sesi/actions.test.ts` meniru `cabutSesi` dan tidak akan gagal. Perilaku terhadap basis data sungguhan dibuktikan terpisah oleh F3 sampai F5, dan itu bukti manual, bukan uji otomatis.
- D1 dan D2 berhenti di allowlist endpoint. Keduanya membuktikan jalur sign-up dan update-user tertutup, tetapi **tidak menguji `input: false` secara langsung**, karena permintaan tidak pernah sampai ke pemrosesan field. `input: false` dibaca dari konfigurasi dan tidak diuji lewat jalur OTP yang terbuka.
- Batas laju Better Auth tidak diuji (hanya aktif di produksi, lihat bagian 1).
- Atribut cookie sesi dibaca dari konfigurasi dan perilaku pustaka; header `Set-Cookie` tidak ditangkap sebagai bukti.
- `docs/keamanan.md` bagian 2 masih memuat daftar kasus per baris yang "belum dibuktikan dinamis". Bukti hari ini menambah: Sivitas 403 pada `GET /api/v1/categories` (C2), akses halaman admin oleh Sivitas 404 (C4c), dan tiga uji kepemilikan sesi (F3 sampai F5).

Fitur v1.0 yang belum punya route di `main` (percakapan dan tool agen; PRD F-21, F-22, N-14) hanya dicatat sebagai rencana: aturan aksesnya akan memakai `jagaRoute` dan `putuskanAkses` yang sama, dan tidak diuji pada modul ini.

## 5. Keputusan Teknis

**Better Auth, bukan Auth.js v5.** RPS mengizinkan keduanya. Alasan pemilihan, dicatat di PRD Kyrion bagian 9.2 (keputusan Tugas 3, 12 November 2026): (1) Better Auth punya plugin Email OTP bawaan, sehingga masuk tanpa kata sandi tidak perlu dibangun sendiri; (2) Auth.js v5 saat itu masih berstatus beta (paket `next-auth@beta`). Modul 10 menambahkan bahwa sejak September 2025 Auth.js dikelola tim Better Auth. Versi dikunci persis pada 1.7.22 (`apps/web/package.json:15`), sehingga pembaruan pustaka autentikasi adalah keputusan sadar dan bukan efek samping `npm install`.

Konsekuensi bagi produk bersama (satu repositori untuk PAW, Kriptografi, dan KKS):
- **KKS:** tabel `sessions` adalah aset yang harus dilindungi, karena token sesi setara kata sandi selama berlaku. Rate limit dan pesan galat netral menutup enumerasi akun (OWASP A07:2025). Peran basis data dan hak aksesnya dikelola terpisah di `deploy/db/roles.sql`. Temuan rate limit yang hanya aktif di produksi layak dicatat di daftar risiko KKS.
- **Kriptografi:** tidak ada dampak langsung. Pengesahan dan verifikasi hanya dapat dipanggil Admin melalui `wajibAdmin`; kunci tanda tangan tidak melewati jalur autentikasi ini. Hash scrypt kata sandi dari versi 0.2 sudah dihapus bersama kodenya.
- **v1.0:** layanan AI dan fitur percakapan nanti mengikuti aturan akses yang sama; belum diuji di sini.

**404 atau 403 untuk objek milik pengguna lain: 404.** Untuk sesi milik pengguna lain, jawaban 403 membenarkan bahwa `id` itu ada. Dengan 404 yang seragam, "ada tapi bukan milikmu" tidak dapat dibedakan dari "tidak ada" (F3 dan F4 menghasilkan isi yang sama, hanya `instance` yang berbeda), sehingga penyerang tidak dapat memetakan `id` sesi yang valid (IDOR, OWASP A01:2025). Harganya: pengguna sah yang salah memasukkan `id` tidak mendapat petunjuk bahwa itu bukan miliknya. Aturan ini hanya untuk objek berpemilik. Untuk sumber daya tanpa pemilik, seperti `/api/v1/categories`, Sivitas yang tidak berwenang dijawab 403 karena keberadaan endpoint itu bukan rahasia dan klien API perlu membedakan "belum masuk" (401) dari "tidak berwenang" (403). Untuk halaman `/admin/**`, peran yang salah dijawab 404 agar keberadaan halaman admin tidak terungkap.

## 6. Kendala dan Penyelesaian

1. **Satu uji Vitest gagal pada jalan pertama.** `lib/crypto/vektor-lintas-bahasa.test.ts` gagal ("berkas vektor di repo sama persis dengan keluaran kode TS"), sehingga hasil pertama adalah `1 failed | 1030 passed | 11 skipped`. Uji itu membandingkan teks berkas `services/ai/tests/vektor/pengesahan-v1.json` (dibaca mentah) dengan teks yang dibangun memakai `\n`. `git ls-files --eol` menunjukkan `i/lf w/crlf`: berkas di repositori LF, tetapi salinan kerja CRLF akibat `core.autocrlf=true`. Penyelesaian: akhir baris salinan kerja diubah menjadi LF (isi di repositori tidak berubah), dan uji lulus 4 dari 4, sehingga jalan penuh menghasilkan `75 passed`. Dua cara menulis ulang lewat Git (`git checkout` dan `checkout-index -f` dengan `core.autocrlf=false`) tidak mengubah akhir baris dan penyebabnya belum diketahui. Berkas itu milik Final Project dan tidak ikut di-commit pada branch ini.
2. **Keluaran PowerShell 5.1.** `Tee-Object` menulis berkas UTF-16 dan karakter centang tampil rusak. Penyelesaian: `[Console]::OutputEncoding` diatur ke UTF-8 dan keluaran disimpan dengan `Out-File -Encoding utf8`.
3. **Contoh modul tidak sama dengan Kyrion.** Modul mengandaikan masuk dengan kata sandi, entitas `Item`, dan peran PENGGUNA/ADMIN. Kyrion memakai OTP, peran SIVITAS/ADMIN, dan objek berpemilik berupa sesi masuk. Teknik modul diterapkan ke rancangan Kyrion: matriks dua peran memakai SIVITAS dan ADMIN, uji IDOR dilakukan pada `DELETE /api/v1/sessions/{id}`, dan butir hash kata sandi diganti parameter OTP. Tidak ada fitur baru yang dibangun untuk modul ini.
4. **Uji regresi tidak sekuat contoh modul.** Karena Prisma ditiru di `lib/data/sesi.test.ts`, regresi hanya terdeteksi lewat argumen `where`. Kekurangan ini ditutup sebagian oleh uji manual F3 sampai F5 terhadap basis data nyata, tetapi belum ada uji otomatis terhadap basis data sungguhan.
5. **Batas laju tidak dapat dicoba di mode pengembangan** (lihat bagian 1). Dicatat sebagai temuan, belum diperbaiki.

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude (percakapan di Project Praktikum PAW) dan Claude Code.
- **Perintah utama:** Claude Code diminta membaca kode dan menyusun laporan fakta tanpa mengubah berkas apa pun (konfigurasi `lib/auth/index.ts`, penjaga akses, pintu masuk, kepemilikan sesi, isi `docs/keamanan.md`). Claude (percakapan) diminta menyusun kerangka Dokumen Teknis ini, diagram Mermaid, serta perintah PowerShell untuk pengambilan bukti satu per satu.
- **Bagian yang digunakan:** kerangka dan kalimat Dokumen Teknis, dua diagram (dirender dari Mermaid ke PNG), dan perintah curl serta Vitest untuk bukti.
- **Verifikasi:** seluruh perintah bukti dijalankan sendiri di terminal lokal dan hasilnya disalin apa adanya ke `docs/praktikum/bukti/`; tidak ada keluaran yang dibuat oleh AI. Fakta kode dicocokkan dengan berkas yang disebut (nomor baris), dengan `docs/keamanan.md` bagian 2, dan dengan keluaran uji. Diagram dicocokkan dengan kode `lib/auth/index.ts`, `lib/sesi.ts`, `lib/akses/`, dan `proxy.ts`. Kegagalan uji pada bagian 6 dianalisis dari kode ujinya dan dibuktikan dengan perubahan akhir baris, bukan ditebak.
