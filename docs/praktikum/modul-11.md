# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

Nama/NIM : Arif Mufti Tharsa / 105224041  
Repositori : https://github.com/arifmuftitharsa/kyrion (basis pekerjaan: `main` pada commit `e46e96a`, cabang `praktikum/modul-11`, commit kode `dcb9611`, aplikasi di `apps/web`)  
Pustaka : Next.js 16.4.6, Better Auth 1.7.22, Prisma 7.10.1, PostgreSQL 18 (Docker), Node 24.22.3  

Seluruh bukti diambil pada 15 Desember 2026 dari server pengembangan lokal. Berkas bukti mentah ada di `docs/praktikum/bukti/modul-11-*.txt` dan dua gambar di `docs/praktikum/img/`. Nilai cookie sesi tidak pernah ditulis ke berkas mana pun. Bagian bernomor mengikuti kerangka modul; keputusan teknis ditulis di dalam tiap bagian.

## 1. Batas Etis dan Lingkungan Uji

Semua pengujian hanya ditujukan ke aplikasi milik sendiri (Kyrion) yang berjalan di komputer sendiri. Tidak ada produk atau server orang lain yang disentuh.

| Aspek | Keadaan |
|---|---|
| Sasaran | Kyrion di `http://localhost:3000` (server `next dev`, dan `next start` hanya untuk memeriksa header produksi) |
| Basis data | PostgreSQL 18 di Docker lokal (`127.0.0.1:5433`), bukan basis data bersama |
| Akun | Dua akun Sivitas rekaan (`ani.lab@...` dan `budi.lab@...`) dan akun Admin pengembangan; tidak ada akun orang lain |
| Pengiriman OTP | Adapter `konsol` (`EMAIL_ADAPTER=konsol`): kode muncul di terminal server, tidak ada email yang dikirim |
| Kode rentan | Hanya di cabang lokal sekali pakai `lab/modul-11-rentan`. Cabang itu tidak pernah di-commit atau di-push, lalu dikembalikan (`git restore`) dan dihapus (`git branch -d`) setelah bukti diambil. Pengecekan sesudahnya: `git grep` untuk `dangerouslySetInnerHTML`, `queryRawUnsafe`, dan `executeRawUnsafe` di `apps/web` tidak menghasilkan apa pun |
| Cookie uji | Disimpan di luar repositori (folder sementara `%TEMP%\kyrion-lab`), tidak pernah ditampilkan atau ditempel |
| Payload | Tidak merusak: SQL hanya `SELECT`, XSS hanya `alert(document.domain)` |
| Data uji | Regulasi `Uji XSS Lab` dan kategori berpayload dibuat lewat antarmuka Admin dan dihapus lagi setelah bukti diambil |
| Alat | `curl.exe`, `node` (skrip `cek-header.mjs`), `npm audit`, Vitest. Tidak ada pemindai otomatis terhadap sistem apa pun |

## 2. Matriks Akses dan Uji Akses Tidak Sah

### 2.1 Matriks akses (dari Modul 10)

Matriks lengkap seluruh sumber daya ada di `docs/keamanan.md` bagian 2. Baris di bawah diambil dari matriks Modul 10 (`docs/praktikum/modul-10.md` bagian 2) tanpa mengubah keputusan akses, dan hanya memuat tiga peran (Tamu, Sivitas, Admin) pada kasus yang relevan. Kolom "Sebelum" dan "Sesudah" hanya terisi untuk kasus yang diuji ulang di Modul 11.

| No | Peran | Permintaan | Diharapkan | Sebelum perbaikan | Sesudah perbaikan |
|---|---|---|---|---|---|
| 1 | Tamu | `GET /api/v1/sessions` | 401 | — | tidak diuji ulang; hasil Modul 10 (C1): 401 |
| 2 | Sivitas | `GET /api/v1/categories` | 403 | — | tidak diuji ulang; hasil Modul 10 (C2): 403 |
| 3 | Admin | `GET /api/v1/categories` | 200 | — | tidak diuji ulang; hasil Modul 10 (C3): 200 |
| 4 | Sivitas (Budi) | `DELETE /api/v1/sessions/{id sesi Ani}` | 404 | **204, sesi Ani terhapus** | 404, sesi Ani utuh |
| 5 | Sivitas (Ani) | `GET /api/v1/sessions` setelah nomor 4 | sesinya masih ada (200) | **401 (sesinya hilang)** | 200, `id` sama |
| 6 | Sivitas (Ani) | `DELETE /api/v1/sessions/{id sesi sendiri}` | 204 | tidak diuji | 204 |

Baris 1 sampai 3 adalah hasil Modul 10 yang tidak diubah di Modul 11. Pada kasus nomor 2 Budi juga menerima `403` saat memanggil `/api/v1/categories`, dan kejadian itu tercatat di log keamanan (bagian 5.3).

### 2.2 Padanan IDOR di Kyrion

Contoh modul memakai sumber daya "item" milik pengguna. Di antara rute yang ada saat ini, satu-satunya sumber daya yang dimiliki pengguna biasa di Kyrion adalah **sesi login** (`/api/v1/sessions/{id}`); regulasi dan kategori dikelola Admin dan tidak punya pemilik. Maka uji IDOR (Insecure Direct Object Reference, mengakses objek orang lain dengan menebak atau mengetahui ID-nya) dilakukan pada `DELETE /api/v1/sessions/{id}`: Budi mencoba mencabut sesi milik Ani. Perbedaan lain: pencabutan memakai `deleteMany({ where: ... })`, bukan `PATCH`.

Urutan pengambilan fisik: kode asli diuji lebih dulu (bukti "sesudah"), lalu perubahan rentan sementara diterapkan (bukti "sebelum"), lalu kode dipulihkan dan diuji lagi. Label "sebelum" dan "sesudah" merujuk pada keadaan kode, bukan urutan waktu.

### 2.3 Sebelum: filter kepemilikan dilepas (cabang lokal sekali pakai)

Perubahan yang diterapkan di `apps/web/lib/data/sesi.ts` (hanya satu baris):

```diff
-  const { count } = await getPrisma().session.deleteMany({ where: { id, userId } });
+  const { count } = await getPrisma().session.deleteMany({ where: { id } });
```

Budi (cookie sendiri, header `Origin: http://localhost:3000` karena rute ini menolak permintaan tanpa Origin) mengirim `DELETE` dengan `id` sesi Ani (`modul-11-a01-sebelum-budi.txt`):

```
HTTP/1.1 204 No Content
```

Ani lalu memanggil `GET /api/v1/sessions` dengan cookie-nya (`modul-11-a01-sebelum-ani.txt`):

```
HTTP/1.1 401 Unauthorized
{"type":"/problems/unauthenticated","title":"Belum masuk","status":401,"detail":"Perlu masuk.","instance":"/api/v1/sessions"}
```

Keluaran Vitest pada kode rentan (`modul-11-a01-vitest-sebelum.txt`, `npx vitest run` pada berkas terkait):

```
 ❯ lib/data/sesi.test.ts (3 tests | 1 failed)
FAIL  lib/data/sesi.test.ts > cabutSesi > where memuat id DAN userId
AssertionError: expected "vi.fn()" to be called with arguments: [ { where: { id: 'sesi-b', …(1) } } ]
 Test Files  1 failed | 5 passed (6)
      Tests  1 failed | 39 passed (40)
```

Satu temuan penting: uji pada lapisan rute **lulus** walaupun kode rentan, karena uji rute meniru (`mock`) `cabutSesi`. Yang menangkap kerentanan adalah uji lapisan data (`lib/data/sesi.test.ts`), yang memeriksa bahwa `where` memuat `id` dan `userId` sekaligus.

### 2.4 Sesudah: kode asli

Kode asli (`cabutSesi` memakai `where: { id, userId }`, dan route mengubah hasil `count === 0` menjadi 404 yang sama dengan id yang tidak ada):

```ts
export async function cabutSesi(id: string, userId: string): Promise<boolean> {
  const { count } = await getPrisma().session.deleteMany({ where: { id, userId } });
  return count > 0;
}
```

Budi mengirim `DELETE` dengan `id` sesi Ani (`modul-11-a01-sesudah-budi.txt`):

```
HTTP/1.1 404 Not Found
{"type":"/problems/not-found","title":"Tidak ditemukan","status":404,"detail":"Sesi tidak ditemukan.","instance":"/api/v1/sessions/01a278db-968d-7ed2-a2f1-551a8775cbd3"}
```

Sesi Ani tetap utuh (`modul-11-a01-sesudah-ani.txt`):

```
HTTP/1.1 200 OK
{"data":[{"id":"01a278db-968d-7ed2-a2f1-551a8775cbd3","createdAt":"2026-12-15T08:39:46.568Z","expiresAt":"2026-12-22T08:39:46.568Z","current":true}]}
```

Pemilik yang sah tetap bisa mencabut sesinya sendiri (`modul-11-a01-sesudah-ani-sendiri.txt`):

```
HTTP/1.1 204 No Content
```

Keluaran Vitest setelah kode dipulihkan (`modul-11-a01-vitest-sesudah.txt`):

```
 Test Files  6 passed (6)
      Tests  40 passed (40)
```

### 2.5 Keputusan teknis

- **404 seragam untuk "bukan milik Anda" dan "tidak ada".** Respons keduanya sama (hanya `instance` yang berbeda), sehingga penyerang tidak bisa memastikan sebuah `id` ada atau tidak. Ini juga yang dipakai Modul 10 (F3 dan F4).
- **Filter kepemilikan di dalam `where`**, bukan baca-dulu-lalu-cek: satu pernyataan SQL menyelesaikan pemeriksaan dan penghapusan, sehingga tidak ada celah waktu antara cek dan hapus.
- **Uji kepemilikan ada di lapisan data.** Uji rute yang meniru fungsi data tidak bisa mendeteksi kerentanan ini (lihat 2.3), jadi pengaman yang sebenarnya dikunci oleh uji lapisan data.
- Kasus ini sama dengan F3 di Modul 10. Perbedaannya: bukti "sebelum" Modul 10 berupa uji Vitest (E1 sampai E4), sedangkan Modul 11 menambah bukti HTTP bahwa pada kode rentan sesi korban benar-benar terhapus.

## 3. Injeksi (OWASP A05)

Kode asli Kyrion tidak memuat SQL mentah maupun `dangerouslySetInnerHTML`. Agar sisi "sebelum" nyata, kode rentan dibuat sementara di cabang lokal sekali pakai (bagian 1), dan bukti "sesudah" diambil dari kode asli.

### 3.1 SQL injection

**Titik uji:** `GET /api/v1/regulations?category=<slug>`, parameter `category` untuk menyaring regulasi per kategori.

**Pertahanan pada kode asli (dua lapis):**
1. Validasi masukan (`lib/skema.ts`): `category` harus cocok pola slug `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`. Tanda kutip, spasi, dan `--` ditolak 400 sebelum menyentuh basis data.
2. Query berparameter (`lib/data/regulations.ts`): `where: { category: { slug: categorySlug } }` lewat Prisma, sehingga nilai dikirim sebagai parameter, bukan digabung ke teks SQL.

**Kode rentan (cabang lokal, kedua lapis dibuka):**

```diff
 // lib/skema.ts
 export const skemaQueryRegulasi = z.strictObject({
-  category: z.string({ error: "Kategori harus berupa satu nilai" })
-    .regex(POLA_SLUG, "Format slug kategori tidak valid")
-    .optional(),
+  // LAB, RENTAN: regex slug dibuang sementara. Jangan di-commit.
+  category: z.string({ error: "Kategori harus berupa satu nilai" }).optional(),
 });
```

```ts
// lib/data/regulations.ts (LAB, RENTAN: SQL disusun dengan menggabung masukan)
let where: Prisma.RegulationWhereInput = {};
if (categorySlug) {
  const baris = await getPrisma().$queryRawUnsafe<{ id: string }[]>(
    `SELECT r.id FROM regulations r JOIN categories c ON c.id = r.category_id WHERE c.slug = '${categorySlug}'`,
  );
  where = { id: { in: baris.map((b) => b.id) } };
}
```

**Hasil** (pemanggil: Budi/Sivitas; `-w` menambahkan kode status; berkas lengkap ada di `modul-11-a05-sql-*.txt`):

| Payload `category=` | Sebelum (kode rentan) | Sesudah (kode asli) |
|---|---|---|
| `akademik` (normal) | 200, 2 regulasi (`pedoman-akademik`, `pedoman-tugas-akhir`) | 200, 2 regulasi yang sama |
| `'` | **500** `Galat server` | **400** `Format slug kategori tidak valid` |
| `' OR '1'='1` | **200, 4 regulasi** (kategori Kemahasiswaan ikut keluar padahal yang diminta Akademik) | **400** `Format slug kategori tidak valid` |

Keluaran inti:

```
== sebelum / kutip ==
{"type":"/problems/internal-error","title":"Galat server","status":500,"detail":"Terjadi kesalahan pada server.","instance":"/api/v1/regulations"}
HTTP 500

== sesudah / kutip (dan sesudah / or, isinya sama) ==
{"type":"/problems/validation-error","title":"Masukan tidak valid","status":400,"detail":"Parameter query tidak valid.","instance":"/api/v1/regulations","errors":[{"field":"category","message":"Format slug kategori tidak valid"}]}
HTTP 400
```

**Dampak yang jujur.** Pada endpoint ini hasil query mentah hanya dipakai sebagai daftar `id` regulasi, sehingga dampak yang terbukti hanyalah filter kategori yang jebol dan galat 500 yang membuka perilaku basis data. Yang dibuktikan di sini adalah mekanismenya, bukan pencurian data. Payload yang lebih jauh (mis. `UNION`) tidak diuji.

**Perbaikan:** tidak ada kode baru, karena kode asli sudah aman. Perbaikannya adalah mempertahankan dua lapis di atas dan tidak memakai SQL mentah.

**Catatan percobaan pertama.** Pada percobaan pertama bukti "sebelum", hasilnya `400` untuk kedua payload karena server dev masih memuat kode lama (perubahan belum terbaca). Berkas itu ditimpa setelah server dimulai ulang. Pelajarannya: untuk bukti "sebelum", pastikan perubahan benar-benar termuat (hasilnya harus berbeda dari kode asli), dan jangan mengambil kesimpulan dari satu run tanpa pembeda.

### 3.2 Cross-site scripting (XSS)

**Titik uji:** nama kategori yang tampil sebagai chip filter di beranda (`components/CategoryFilter.tsx`).

**Kode asli** merender `{option.label}`. React meng-escape teks seperti itu secara bawaan, sehingga HTML di dalam nama tampil sebagai teks.

**Kode rentan (cabang lokal):**

```tsx
{/* LAB, RENTAN: jangan di-commit. */}
<span dangerouslySetInnerHTML={{ __html: option.label }} />
```

**Payload dan penyimpanan.** Payload disimpan lewat formulir Tambah Kategori (Admin): `<img src=x onerror=alert(document.domain)>`. Payload contoh modul (52 karakter) melebihi batas nama kategori Kyrion (3 sampai 50 karakter, `lib/skema.ts`), jadi dipakai payload setara yang lebih pendek (42 karakter). Validasi nama hanya memeriksa panjang, tidak membatasi karakter, sehingga payload lolos tersimpan. Agar chip tampil di beranda, kategori harus punya regulasi, jadi dibuat regulasi `Uji XSS Lab` di kategori itu.

**Sebelum** (kode rentan): saat beranda dimuat muncul dialog `localhost:3000 says: localhost`, artinya skrip dari payload berjalan.

![XSS sebelum: dialog alert muncul di kode rentan](img/modul-11-xss-sebelum.png)

**Sesudah** (kode asli): tidak ada dialog, dan chip menampilkan `<img src=x onerror=alert(document.domain)>` sebagai teks. Kartu regulasi dan halaman Kelola Kategori juga menampilkan nama itu sebagai teks.

![XSS sesudah: payload tampil sebagai teks](img/modul-11-xss-sesudah.png)

**Verifikasi tidak ada kode rentan tersisa:**

```
> git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe\|executeRawUnsafe" -- apps/web
(tidak ada keluaran)
```

### 3.3 Keputusan teknis

- **Pertahanan utama XSS adalah escaping keluaran, bukan CSP.** CSP yang dipasang di bagian 4 mengizinkan skrip inline (`'unsafe-inline'`), sehingga atribut `onerror` pada payload ini kemungkinan **tidak** akan diblokir oleh CSP tersebut. Ini penalaran dari isi kebijakan, bukan hasil uji. CSP di sini lapis tambahan.
- **Validasi panjang saja tidak cukup untuk mencegah XSS**; validasi tidak diubah, karena pertahanan yang benar ada di sisi tampilan (escape) dan membatasi karakter nama akan membatasi nama kategori yang sah tanpa menutup masalah lain.
- Versi rentan dibuat di cabang lokal yang tidak pernah masuk riwayat, bukan sebagai commit "rentan" di `main`, supaya tidak ada kode rentan di repositori publik.

## 4. Konfigurasi dan Rantai Pasok (OWASP A02 dan A03)

### 4.1 Pemeriksa header

Skrip baru [`apps/web/scripts/cek-header.mjs`](https://github.com/arifmuftitharsa/kyrion/blob/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/apps/web/scripts/cek-header.mjs) (sudah dihapus dari `main`) meminta `http://localhost:3000/masuk` (halaman publik, tanpa cookie) lalu memeriksa empat header wajib (`content-security-policy`, `x-content-type-options`, `referrer-policy`, `permissions-policy`) dan memastikan `x-powered-by` tidak dikirim. Skrip keluar dengan kode 1 bila ada yang kurang.

**Sebelum** (`modul-11-a02-header-sebelum.txt`): kode asli tidak punya CSP.

```
HILANG  content-security-policy
ADA     x-content-type-options: nosniff
ADA     referrer-policy: strict-origin-when-cross-origin
ADA     permissions-policy: camera=(), microphone=(), geolocation=()
AMAN    x-powered-by tidak dikirim
HASIL: 1 masalah
EXIT=1
```

**Sesudah**, development (`modul-11-a02-header-sesudah.txt`):

```
ADA     content-security-policy: default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
... (tiga header lain tetap ADA)
HASIL: lolos
EXIT=0
```

**Sesudah**, produksi (`next build` lalu `next start`, `modul-11-a02-header-produksi.txt`): `'unsafe-eval'` tidak ada.

```
ADA     content-security-policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
HASIL: lolos
EXIT=0
```

### 4.2 Isi CSP dan alasannya

CSP ditambahkan sebagai satu entri header di `next.config.ts` (nilainya dibangun dari daftar direktif; `'unsafe-eval'` hanya ditambahkan bila `NODE_ENV` bukan produksi).

| Direktif | Nilai | Alasan |
|---|---|---|
| `default-src` | `'self'` | semua sumber, kecuali yang diatur lebih spesifik, hanya dari asal sendiri |
| `script-src` | `'self' 'unsafe-inline'` (+ `'unsafe-eval'` hanya di development) | Next menyisipkan skrip inline tanpa nonce; `'unsafe-eval'` dipakai tooling development dan tidak ikut ke produksi (terbukti di 4.1) |
| `style-src` | `'self' 'unsafe-inline'` | gaya inline dari framework dipertahankan agar halaman tidak rusak; tidak diuji tanpa `'unsafe-inline'` |
| `img-src` | `'self' blob: data:` | gambar dari asal sendiri, `blob:` dan `data:` untuk aset yang dibangkitkan |
| `font-src` | `'self' data:` | font dari asal sendiri |
| `object-src` | `'none'` | menutup plugin dan `<object>`/`<embed>` |
| `base-uri` | `'self'` | mencegah `<base>` dibelokkan untuk mengubah semua URL relatif |
| `form-action` | `'self'` | form hanya boleh dikirim ke asal sendiri |
| `frame-ancestors` | `'none'` | tidak boleh di-embed di frame; selaras dengan `X-Frame-Options: DENY` |

**Pilihan: CSP statis yang ditegakkan** (bukan nonce, bukan Report-Only).
- Skrip pemeriksa memeriksa header `content-security-policy`; mode Report-Only tidak akan lolos dan tidak menegakkan apa pun.
- CSP berbasis nonce memerlukan rancangan terpisah di Next (nonce per permintaan) dan menyentuh rendering seluruh aplikasi; itu di luar lingkup lab ini dan dicatat sebagai risiko yang belum ditutup (bagian 6).
- Kelemahan yang diakui: `'unsafe-inline'` pada `script-src` membuat CSP ini tidak menghentikan skrip inline hasil injeksi. Yang tetap ditegakkan adalah `object-src`, `base-uri`, `form-action`, `frame-ancestors`, dan pemblokiran sumber eksternal.

**Uji fungsional manual setelah CSP dipasang** (di peramban, sebagai Admin, server development): halaman detail regulasi, Kelola Regulasi, Periksa Berkas, dan Sesi tampil normal; fitur Bandingkan Versi menampilkan hasil perbandingan; tautan Unduh PDF berfungsi. Console peramban hanya diperiksa pada satu halaman (Kelola Regulasi): hanya ada pesan saran React DevTools dan `[HMR] connected`, tanpa pelanggaran CSP. Beranda (termasuk filter kategori) dan Kelola Kategori **tidak diuji ulang** setelah CSP dipasang, dan Console pada halaman selain Kelola Regulasi **tidak diperiksa**. Keduanya dicatat sebagai keterbatasan.

### 4.3 Secrets

`modul-11-a02-secrets.txt`:

```
== berkas .env yang dilacak git (git ls-files) ==
.env.example
apps/web/.env.example
== riwayat git untuk .env dan .env.local, semua branch ==
== selesai ==
```

Hanya templat `.env.example` yang dilacak, dan tidak ada satu pun commit di semua cabang yang pernah menyentuh `.env` atau `.env.local`. Isi berkas `.env` tidak dibuka atau ditampilkan dalam pekerjaan ini.

### 4.4 npm audit dan triase

Perintah: `npm audit --package-lock-only --omit=dev --audit-level=high`. Lockfile "sebelum" diambil dari commit `0ec6166` (disalin ke folder sementara di luar repositori), lockfile "sesudah" adalah yang sekarang.

| | Sebelum (`0ec6166`) | Sesudah (sekarang) |
|---|---|---|
| Ringkasan | 4 temuan: 1 critical, 3 high | 3 temuan: 3 high |
| `cross-spawn` 7.0.0 sampai 7.1.0 | **critical** (injeksi perintah di Windows) | tidak ada lagi |
| `effect` <=3.22.0 dan rantai `@prisma/config`, `prisma` | high | high (tetap) |
| Kode keluar | `EXIT=1` | `EXIT=1` |

Berkas: `modul-11-a03-audit-sebelum.txt` dan `modul-11-a03-audit-sesudah.txt`.

**Triase:**

| Temuan | Tingkat | Keputusan | Alasan |
|---|---|---|---|
| `cross-spawn` | critical | **Diperbaiki** | dinaikkan lewat PR #35 (7.0.6 ke 7.1.2); audit sesudah tidak lagi melaporkannya |
| `effect` ReDoS pada `Schema.TemplateLiteral` (rantai `@prisma/client` → `prisma` → `@prisma/config` → `effect@3.20.0`) | high | **Ditunda, dicatat sebagai risiko** | (1) `git grep` di `apps/web` tidak menemukan impor `effect`, jadi kode aplikasi tidak memanggil fungsi yang rentan; (2) `@prisma/config` terbaru (7.10.1) masih memakai `effect@3.20.0` (`npm view`), jadi belum ada perbaikan dari hulu; (3) saran `npm audit fix --force` memasang `prisma@6.12.0`, yaitu **menurunkan** Prisma dari versi 7 ke 6 (perubahan besar yang merusak), sehingga tidak diterapkan |

Yang belum diverifikasi: apakah `@prisma/config` dimuat di jalur permintaan pada produksi. Dugaan (belum terbukti): paket itu dipakai CLI Prisma untuk membaca konfigurasi, bukan saat melayani permintaan.

**Keputusan:** audit belum bersih, dan itu diakui apa adanya. Satu temuan critical ditutup, tiga temuan high yang tersisa berasal dari satu rantai transitif dan dicatat di `docs/keamanan.md` bagian 6.

## 5. Autentikasi dan Log (OWASP A07 dan A09)

### 5.1 Delapan percobaan login

**Catatan konteks.** Kyrion masuk dengan OTP email (bukan kata sandi), sehingga padanan "login berulang" adalah `POST /api/auth/sign-in/email-otp` dengan kode salah. Akun uji: Budi (rekaan). Pada DT Modul 10 sudah dicatat sebagai temuan bahwa opsi `rateLimit.enabled` tidak diisi dan bawaan Better Auth hanya mengaktifkan pembatas laju di produksi, sehingga batas 3 per 60 detik tidak berlaku di development, dan hal itu waktu itu belum diuji. Modul 11 menguji dan menutupnya.

Delapan permintaan berturut-turut dengan kode salah (`000000`):

| Percobaan | Sebelum | Sesudah |
|---|---|---|
| 1 | 400 | 400 |
| 2 | 400 | 400 |
| 3 | 400 | 400 |
| 4 | **400** | **429** |
| 5 | **400** | **429** |
| 6 | **400** | **429** |
| 7 | **400** | **429** |
| 8 | **400** | **429** |

Berkas: `modul-11-a07-login-sebelum.txt` dan `modul-11-a07-login-sesudah.txt`.

**Perbaikan:** `enabled: true` ditambahkan eksplisit di objek `rateLimit` pada `lib/auth/index.ts`, dengan komentar bahwa bawaan pustaka hanya aktif di produksi. Aturan yang sudah ada (3 permintaan per 60 detik untuk `/sign-in/email-otp` dan `/email-otp/send-verification-otp`) kini berlaku di semua lingkungan.

**Keputusan dan batasan:**
- Menyalakan secara eksplisit lebih aman daripada bergantung pada bawaan yang berbeda per lingkungan.
- Pembatas laju dan jeda OTP tersimpan di memori proses, sehingga hilang saat server dimulai ulang dan tidak dibagi antar instans (sudah tercatat di `docs/keamanan.md` bagian 6).
- Dampak sampingan: login berulang lebih dari 3 kali dalam 60 detik (misalnya uji end-to-end) dapat menerima 429. Itu belum diuji terhadap suite end-to-end.
- Pembatasan 3 percobaan pada satu OTP yang valid (`allowedAttempts`) tidak diuji di modul ini.

### 5.2 Log keamanan terstruktur

Modul baru `lib/log/keamanan.ts` mencetak satu baris JSON per kejadian lewat `console.warn`. Desain intinya adalah **allowlist kunci**: hanya kunci yang diizinkan per jenis kejadian yang ikut tercetak, dan kunci lain dibuang diam-diam saat runtime, walaupun pemanggil memasukkannya. Dengan begitu data sensitif tidak bisa bocor karena pemanggil lupa menghapusnya.

| Jenis | Kunci yang dicatat | Sumber |
|---|---|---|
| `login_gagal` | `waktu`, `jenis`, `emailSamar`, `alasan` (kode galat pendek Better Auth), `jalur` | hook `after` Better Auth di `lib/auth/index.ts`, hanya untuk `/sign-in/email-otp` |
| `akses_ditolak` | `waktu`, `jenis`, `rute` (tanpa query), `metode`, `peran`, `userId` | `jagaRoute` di `lib/akses/jaga-route.ts`; `peran` dan `userId` hanya bila ada sesi |

**Data yang sengaja tidak dicatat:**
- email lengkap (hanya bentuk samar, `b***@domain`)
- kode OTP (benar maupun salah), token sesi, dan cookie
- header dan badan permintaan, serta query string
- pesan galat lengkap (hanya kode pendek)
- alamat IP (dipertimbangkan, tidak dicatat agar sederhana; dicatat sebagai keterbatasan)

**Contoh baris log (dari terminal server, disalin apa adanya).**

`login_gagal` (`modul-11-a09-log-login-gagal.txt`), dipicu satu OTP salah untuk akun Budi:

```
{"waktu":"2026-12-15T09:34:40.320Z","jenis":"login_gagal","emailSamar":"b***@student.universitaspertamina.ac.id","alasan":"INVALID_OTP","jalur":"/sign-in/email-otp"}
```

`akses_ditolak` (`modul-11-a09-log-akses-ditolak.txt`), dipicu Budi (Sivitas) memanggil endpoint khusus Admin dan menerima 403:

```
{"waktu":"2026-12-15T09:37:06.126Z","jenis":"akses_ditolak","rute":"/api/v1/categories","metode":"GET","peran":"SIVITAS","userId":"01a278dc-407f-768e-bd84-3fb1bc41615e"}
```

**Pengujian otomatis dan regresi.** `lib/log/keamanan.test.ts` (6 uji) memeriksa penyamaran email, satu baris JSON valid dengan `waktu` dan `jenis`, serta bahwa kunci di luar allowlist (email lengkap, `otp`, token, cookie) tidak muncul di keluaran. `lib/akses/jaga-route.test.ts` bertambah 3 uji (anonim hanya rute dan metode; ditolak dengan sesi memuat peran dan `userId`; diizinkan tidak mencatat). Hasil regresi sesudah semua perubahan:

```
npx tsc --noEmit        : exit 0
npm run lint            : exit 0
npx vitest run          : Test Files 76 passed (76), Tests 1040 passed | 11 skipped (1051)
npm run build           : selesai tanpa galat (daftar rute tampil)
```

**Batasan yang diakui:**
- Hook `after` hanya melihat galat dari handler (OTP salah, kedaluwarsa, melebihi percobaan). Respons `429` dari pembatas laju dan penolakan hook `before` (mis. email bukan kampus) tidak menghasilkan baris `login_gagal`.
- `akses_ditolak` hanya tercatat untuk API (`jagaRoute`). Penolakan halaman dan Server Action (`jagaHalaman` di `lib/sesi.ts`) tidak punya path dan metode, dan opsi menyuntik header dari `proxy.ts` ditolak karena header itu bisa dipalsukan klien.
- Hook `after` tidak diuji otomatis (tidak ada uji yang memuat modul auth lengkap dengan basis data); buktinya berupa uji manual di atas.
- Penggantian `console.error(..., e)` yang masih ada di sebagian Server Action admin menjadi pencatatan nama galat saja tidak dikerjakan di modul ini.

## 6. Ringkasan Risiko

Tabel lengkap per kategori OWASP ada di `docs/keamanan.md` bagian 4 (kontrol, bukti, prioritas) dan risiko sisa di bagian 6. Baris yang diperbarui oleh Modul 11:

| Kategori | Pembaruan Modul 11 | Status |
|---|---|---|
| A01 Broken Access Control | uji IDOR sebelum dan sesudah pada `DELETE /api/v1/sessions/{id}`; uji lapisan data mengunci kepemilikan | tertutup, terbukti |
| A02 Security Misconfiguration | CSP statis ditegakkan; `cek-header` sebelum exit 1, sesudah exit 0 (dev dan produksi); tidak ada `.env` terlacak | sebagian: CSP masih `'unsafe-inline'`, belum ada HSTS |
| A03 Software Supply Chain | `cross-spawn` critical ditutup; 3 high rantai `effect` tersisa | sebagian: ditunda dengan triase |
| A05 Injection | lab SQL injection dan XSS sebelum dan sesudah; tidak ada SQL mentah maupun `dangerouslySetInnerHTML` | tertutup pada kode asli |
| A07 Authentication Failures | pembatas laju kini aktif di semua lingkungan (delapan percobaan: 400 ×3 lalu 429) | tertutup, dengan batasan memori proses |
| A09 Logging and Alerting | log `login_gagal` dan `akses_ditolak` terstruktur tanpa data sensitif | sebagian: halaman, Server Action, dan 429 belum tercatat |

**Risiko yang belum ditutup:**
1. HSTS belum ada (hanya bermakna di HTTPS publik; diputuskan saat deployment).
2. CSP memakai `'unsafe-inline'` pada `script-src` karena belum ada rancangan nonce; CSP belum menghentikan skrip inline hasil injeksi.
3. Tiga temuan high pada rantai `effect` dan `prisma` ditunda (belum ada perbaikan hulu; saran npm menurunkan versi mayor Prisma).
4. Penolakan akses halaman dan Server Action, respons 429, dan penolakan hook `before` tidak tercatat di log keamanan.
5. Log tidak mencatat alamat IP, dan sebagian `console.error(..., e)` lama belum diganti.
6. Pembatas laju dan jeda OTP di memori proses; dampak ke uji end-to-end belum diuji.
7. Uji fungsional CSP bersifat manual dan Console hanya diperiksa pada satu halaman.
8. Hook `after` untuk `login_gagal` belum diuji otomatis.

### Kendala selama pengerjaan

- **Basis data tidak bisa dinyalakan (port 5433 ditolak).** Penyebab: Windows mencadangkan rentang port dinamis yang mencakup 5433 (terlihat di `netsh interface ipv4 show excludedportrange protocol=tcp`). Penyelesaian: `net stop winnat`, nyalakan kontainer, lalu `net start winnat`. Bisa kambuh setelah komputer dimulai ulang.
- **Login OTP gagal dengan `Pengiriman OTP gagal`.** Penyebab: nilai `EMAIL_ADAPTER` salah ketik, sehingga adapter tidak dikenali (`GalatKonfigurasiEmail`). Penyelesaian: memastikan nilainya `konsol`, lalu memulai ulang server.
- **Perubahan kode tidak termuat server dev** (bukti "sebelum" SQL injection pertama masih menampilkan perilaku kode asli). Penyelesaian: memulai ulang `npm run dev` lalu mengulang uji; berkas lama ditimpa.
- **`npm start` gagal `EADDRINUSE` pada port 3000** karena server dev masih berjalan saat build dan `next start`. Penyelesaian: menghentikan server dev, lalu mengulang.
- **Dialog XSS tidak tertangkap pada percobaan pertama**: halaman dimuat ulang dan dialog dimunculkan lagi sebelum tangkapan layar diambil.

## 7. Catatan Pemanfaatan AI

- **Alat:** Claude (percakapan, di Project praktikum) dan Claude Code (di terminal lokal).
- **Perintah utama:** (1) merencanakan lab per kategori OWASP dan memandu langkah satu per satu (Claude); (2) menyusun draf perubahan rentan sementara untuk SQL injection dan XSS (Claude); (3) membuat modul `lib/log/keamanan.ts` beserta ujinya, menyambungkan `login_gagal` ke hook `after` Better Auth, dan menyambungkan `akses_ditolak` ke `jagaRoute` (Claude Code, satu tugas per prompt, tanpa commit); (4) memperbarui `docs/keamanan.md` lewat substitusi teks persis (Claude Code); (5) menyusun draf dokumen ini (Claude).
- **Bagian yang digunakan:** `apps/web/lib/log/keamanan.ts` dan ujinya, perubahan di `lib/auth/index.ts` (hook `after` dan `rateLimit.enabled`), `lib/akses/jaga-route.ts` dan ujinya, CSP di `next.config.ts`, skrip `scripts/cek-header.mjs`, pembaruan `docs/keamanan.md`, dan draf teks dokumen ini.
- **Cara memverifikasi:** seluruh keluaran bukti (curl, Vitest, `cek-header`, `npm audit`, `git`) berasal dari perintah yang saya jalankan sendiri di komputer saya, bukan dari AI. Kode hasil Claude Code saya tinjau lewat `git diff` dan dijalankan: `npx tsc --noEmit`, `npm run lint`, `npx vitest run` (1040 lulus), `npm run build`, lalu login gagal dan akses ditolak dipicu secara manual untuk melihat baris log nyata. Perilaku AI yang saya koreksi: contoh kode OTP pengganti pada perintah curl menyerupai kode asli sehingga menghasilkan 400 (saya beralih ke input interaktif), dan perubahan yang disangka termuat di server dev ternyata belum termuat sehingga saya mulai ulang server dan mengulang bukti.
