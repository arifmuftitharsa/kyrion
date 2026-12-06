# Koleksi Bruno: API kategori

> **Catatan verifikasi (6 Desember 2026).** Koleksi dijalankan dengan Bruno CLI 4.4.0
> (`npx @usebruno/cli run kategori --env lokal --env-var usedCategoryId=<id kategori berisi>`)
> terhadap server produksi lokal (`next start`): 19 request lulus, 24 dari 24 tes, 19 dari
> 19 assertion.
>
> Percobaan pertama lulus 18 dari 19: request 08 mengembalikan 422, bukan 400. Server
> menjawab 400 untuk JSON rusak yang dikirim dengan `curl.exe`. Setelah header
> `Content-Type` request 08 diubah menjadi `text/plain`, request 08 mengembalikan 400. Yang
> teramati: dengan `Content-Type` `application/json`, Bruno CLI tidak mengirim isi `{rusak`
> apa adanya.
>
> Setiap request galat kini juga memeriksa `Content-Type` `application/problem+json`.
> Cookie tetap dari variabel lingkungan `KY_COOKIE_ADMIN` dan `KY_COOKIE_SIVITAS`; nilainya
> tidak ditulis ke repositori.

19 request uji manual untuk enam operasi kategori. Kontraknya ada di
[../openapi.yaml](../openapi.yaml).

## Persiapan

1. Jalankan dev server di `http://localhost:3000`. Nilai `origin` di
   `environments/lokal.bru` harus sama dengan origin `BETTER_AUTH_URL`.
2. Login manual di peramban sebagai Admin dan sebagai Sivitas. Sediakan cookienya
   sebagai variabel lingkungan `KY_COOKIE_ADMIN` dan `KY_COOKIE_SIVITAS`, berformat
   `nama=nilai` (nama cookie `better-auth.session_token`), sama seperti
   `security/uji-akses-v0.3.ps1`. Variabel harus terlihat oleh proses Bruno.
3. **Jangan menulis nilai cookie atau token ke berkas mana pun di repositori.**
4. Kosongkan atau matikan cookie jar Bruno, agar request anonim (03) dan request
   Sivitas tidak membawa cookie lain.
5. Isi `usedCategoryId` dengan ID kategori yang **punya regulasi**. Jangan commit
   perubahan nilai ini.

## Menjalankan

Pilih lingkungan `lokal`, lalu jalankan berurutan dari 01 sampai 19. Request 05
menyimpan `categoryId` yang dipakai request 10, 12, 13, 18, dan 19.

Semua request membawa header `Cookie` dan `Origin` dari variabel, kecuali dua yang
sengaja menghilangkannya: 03 tanpa `Cookie` (anonim) dan 09 tanpa `Origin`. Pastikan
Bruno tidak menambahkan header itu sendiri.

## Peringatan: menulis ke database

Gunakan **database pengembangan** saja.

- Request 05 menambah kategori "Kategori Uji Bruno", request 12 menggantinya menjadi
  "Kategori Uji Bruno Diubah", dan request 18 menghapusnya. Bila berhenti di tengah,
  hapus kategori itu secara manual.
- Bila request 05 gagal, jangan lanjutkan request yang memakai `categoryId`.
- **Request 17 mengirim `DELETE` ke `usedCategoryId`.** Harapannya ditolak 409, tetapi
  bila kategori itu ternyata kosong, kategori itu **benar-benar terhapus**. Jalankan
  hanya setelah request 15 lolos.
- Request 16 hanya membaca, tetapi memakai `usedCategoryId` yang sama.
- Request penolakan yang memakai `POST` atau `PATCH` (06 sampai 09, 13, 14) tidak
  seharusnya menulis apa pun. Bila ada yang berhasil, periksa dan bersihkan datanya.

## Lain-lain

- Hasil ekspor atau laporan Bruno dapat memuat header `Cookie`. Periksa sebelum
  dibagikan atau di-commit.
- Galat 500 tidak dicakup.
