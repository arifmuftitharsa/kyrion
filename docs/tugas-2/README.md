# Tugas 2: PostgreSQL, Prisma, dan CRUD Admin (v0.2)

Rancangan dan hasil uji pada tag [`v0.2`](https://github.com/arifmuftitharsa/kyrion/tree/v0.2). Keadaan sekarang ada di [README](../../README.id.md).

## 1. Ringkasan

v0.2 mengganti data tiruan dengan **PostgreSQL 18** dan **Prisma ORM 7.10.1** (versinya dikunci karena tag `latest` npm untuk `prisma` mengarah ke Prisma 8 RC). Lima tabel: **Category 1–N Regulation 1–N Version 1–N Change**, ditambah **User** (akun Admin, tanpa relasi ke tabel lain). Kategori, regulasi, versi (termasuk berkas PDF), dan butir perubahan dikelola lewat **UI admin**. Validasi memakai **Zod 4 di server** dengan galat per field. Data awal berupa **seed data sintetis** (2 kategori, 4 regulasi, 8 versi, 6 butir perubahan) dan 1 akun Admin dari variabel environment.

## 2. Pemodelan data

![ERD v0.2: Category, Regulation, Version, Change, dan User](erd-v0.2.png)

Sumber diagram: [erd-v0.2.mmd](erd-v0.2.mmd). ERD awal Modul 6 (dua tabel) tetap tersimpan di [modul-06-erd.png](../praktikum/img/modul-06-erd.png).

Constraint berikut diambil dari `apps/web/prisma/schema.prisma` dan lima migrasi di `apps/web/prisma/migrations/` (`init`, `kategori`, `users`, `berkas_versi`, `perubahan_versi`):

| Aturan | Implementasi di basis data |
|---|---|
| Slug regulasi unik | `UNIQUE INDEX regulations_slug_key` pada `regulations(slug)` |
| Nomor versi unik per regulasi | `UNIQUE INDEX versions_regulation_id_version_number_key` pada `versions(regulation_id, version_number)` |
| Versi tidak boleh yatim, regulasi dengan versi tidak boleh hilang | FK `versions.regulation_id` ke `regulations.id` dengan `ON DELETE RESTRICT` (`ON UPDATE CASCADE`) |
| Status versi | Enum `version_status`: `DRAF`, `SAH`, `DIGANTIKAN`, `DIBATALKAN` (bawaan `DRAF`) |
| Primary key | `UUID` dengan `DEFAULT uuidv7()`, dibuat oleh basis data |
| Tanggal mulai berlaku | `effective_date` bertipe `DATE` |
| Stempel waktu | `created_at` dan `updated_at` bertipe `TIMESTAMPTZ(3)` |
| Nama kategori unik (lewat slug) | `UNIQUE INDEX categories_slug_key` pada `categories(slug)` |
| Kategori yang dipakai tidak boleh hilang | FK `regulations.category_id` ke `categories.id` dengan `ON DELETE RESTRICT`, ditambah index `regulations_category_id_idx`; kolom teks `category` dihapus di migrasi `kategori` |
| Email akun unik | `UNIQUE INDEX users_email_key` pada `users(email)` |
| Peran akun | Enum `user_role`: `ADMIN`, `SIVITAS` (bawaan `SIVITAS`) |
| Satu berkas milik satu versi | `UNIQUE INDEX versions_file_key_key` pada `versions(file_key)`; `file_sha256` bertipe `CHAR(64)` |
| Kelima kolom berkas terisi atau kosong bersama | Dijaga aplikasi (tanpa CHECK di DB) |
| Change milik satu versi | FK `changes.version_id` ke `versions.id` dengan `ON DELETE CASCADE`, ditambah index `changes_version_id_idx` |
| Sumber perubahan | Enum `change_source`: `CHANGELOG`, `PERBANDINGAN`; `page` bertipe `INTEGER` dan boleh null (rentang 1–10000 dijaga Zod, bukan DB) |

Versi yang berlaku tidak disimpan sebagai kolom; lapisan domain menghitungnya.

## 3. Aturan bisnis yang diuji

| Aturan | Lokasi utama |
|---|---|
| Versi baru selalu berstatus Draf. | `lib/data/versions.ts` |
| Hanya Draf yang dapat diubah atau dihapus, dan status diperiksa ulang di server saat aksi dijalankan. | `lib/domain/versi-admin.ts`, `lib/data/versions.ts` |
| Regulasi hanya dapat dihapus bila tidak punya versi. | `lib/domain/regulasi.ts`, FK `RESTRICT` |
| Nomor versi unik per regulasi. | Unique index, galat P2002 ditampilkan sebagai pesan di field |
| Sejak v0.3 semua halaman wajib masuk; Sivitas hanya melihat versi Sah dan Digantikan, Admin melihat semua. | `lib/data/regulations.ts` |
| Versi berlaku adalah versi Sah atau Digantikan dengan tanggal mulai berlaku kurang dari atau sama dengan hari ini (WIB) yang paling baru. | `lib/domain/versi.ts`, `lib/domain/tanggal.ts` |
| Tanggal dimasukkan lewat tiga kolom (tanggal, nama bulan, tahun) agar tidak bergantung pada bahasa browser. | `components/FormVersi.tsx`, `lib/skema.ts` |
| Kategori hanya dapat dihapus bila tanpa regulasi; nama serupa (beda huruf besar-kecil atau spasi) ditolak lewat slug. | `lib/domain/kategori.ts`, `lib/data/categories.ts`, FK `RESTRICT` |
| Login hanya lewat OTP email (Better Auth), tanpa kata sandi; domain email kampus diwajibkan dan akun nonaktif ditolak. | `lib/auth/`, `lib/sesi.ts` |
| Berkas PDF divalidasi (magic bytes `%PDF-`, maksimal 10 MB, juga dicek di klien), disimpan dengan nama buatan server di luar `public/`, dan sidik SHA-256 dicatat. | `lib/domain/berkas-pdf.ts`, `lib/penyimpanan.ts`, `lib/crypto/fingerprint.ts` |
| Unduhan berkas hanya untuk Admin (semua status); hash berkas dicocokkan ulang sebelum dikirim. | `app/admin/regulasi/[slug]/versi/[versionId]/berkas/route.ts`, `lib/unduhan-pdf.ts` |
| Change hanya dapat ditambah, diubah, dan dihapus pada versi Draf; penjaganya transaksi yang mengunci baris versi berstatus Draf. | `lib/domain/perubahan.ts`, `lib/data/changes.ts` |
| Banding hanya antar versi Sah dan Digantikan; versi yang sama ditolak; urutan terbalik ditukar otomatis dan versi di antaranya ikut. | `lib/domain/banding.ts`, `components/BandingVersi.tsx` |

## 4. Skenario uji CRUD dan relasi

Tanggal uji: 25 Oktober 2026. Bukti ada di [docs/tugas-2/screenshots](screenshots/).

| No | Entitas | Operasi | Tujuan | Masukan | Hasil diharapkan | Hasil aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| 1 | Regulasi | Create | Menambah regulasi baru | Nama "Pedoman Cuti Akademik", kategori Akademik, deskripsi sintetis | Tersimpan, slug dibuat server | Muncul di daftar admin; baris ada di DB dengan slug pedoman-cuti-akademik | Lulus | [skenario-01-regulasi-create-ui.png](screenshots/skenario-01-regulasi-create-ui.png), [skenario-01-regulasi-create-db.png](screenshots/skenario-01-regulasi-create-db.png) |
| 2 | Regulasi | Read | Alamat yang tidak ada ditangani | Buka /regulasi/tidak-ada | Halaman tidak ditemukan, status 404 | "Regulasi tidak ditemukan", Network: 404 Not Found | Lulus | [skenario-02-regulasi-read-ui.png](screenshots/skenario-02-regulasi-read-ui.png) |
| 3 | Regulasi | Update | Mengubah deskripsi | Deskripsi diganti teks baru | Tersimpan, deskripsi baru tampil | Deskripsi baru tampil di halaman publik; updated_at lebih baru dari created_at | Lulus | [skenario-03-regulasi-update-ui.png](screenshots/skenario-03-regulasi-update-ui.png), [skenario-03-regulasi-update-db.png](screenshots/skenario-03-regulasi-update-db.png) |
| 4 | Regulasi | Delete | Menghapus regulasi tanpa versi | Hapus Pedoman Cuti Akademik | Terhapus | Hilang dari daftar; count di DB = 0 | Lulus | [skenario-04-regulasi-delete-ui.png](screenshots/skenario-04-regulasi-delete-ui.png), [skenario-04-regulasi-delete-db.png](screenshots/skenario-04-regulasi-delete-db.png) |
| 5 | Versi | Create | Menambah versi | Versi 15 Pedoman Tugas Akhir, 1 Agustus 2027, ringkasan | Tersimpan sebagai Draf | Tampil paling atas sebagai Draf; DB: 15, DRAF, 2027-08-01 | Lulus | [skenario-05-versi-create-ui.png](screenshots/skenario-05-versi-create-ui.png), [skenario-05-versi-create-db.png](screenshots/skenario-05-versi-create-db.png) |
| 6 | Versi | Read | Daftar versi admin | Buka daftar versi Pedoman Akademik | Terurut dari tanggal terbaru, status tampil | Tiga versi terurut 1 Agu 2027 → 1 Agu 2024 dengan label status Sah dan Digantikan | Lulus | [skenario-06-versi-read-ui.png](screenshots/skenario-06-versi-read-ui.png) |
| 7 | Versi | Update | Mengubah versi Draf | Ringkasan versi 15 diganti | Tersimpan, status tetap Draf | Ringkasan baru tampil; DB: status DRAF, updated_at lebih baru | Lulus | [skenario-07-versi-update-ui.png](screenshots/skenario-07-versi-update-ui.png), [skenario-07-versi-update-db.png](screenshots/skenario-07-versi-update-db.png) |
| 8 | Versi | Delete | Menghapus versi Draf | Hapus versi 15 | Terhapus, versi lain utuh | Versi 15 hilang; DB tinggal 14, 13, 12, 11 | Lulus | [skenario-08-versi-delete-ui.png](screenshots/skenario-08-versi-delete-ui.png), [skenario-08-versi-delete-db.png](screenshots/skenario-08-versi-delete-db.png) |
| 9 | Relasi | Read | Publik hanya melihat versi yang pernah disahkan | Buka /regulasi/pedoman-tugas-akhir | Hanya versi 11; Draf dan Dibatalkan tidak tampil | Versi berlaku 11 dan riwayat hanya versi 11, padahal DB berisi 4 versi | Lulus | [skenario-09-relasi-read-ui.png](screenshots/skenario-09-relasi-read-ui.png), [skenario-08-versi-delete-db.png](screenshots/skenario-08-versi-delete-db.png) |
| 10 | Relasi | Delete | Regulasi yang masih punya versi tidak boleh dihapus | Hapus Pedoman Tugas Akhir (4 versi) | Ditolak dengan pesan jelas | "Regulasi ini memiliki 4 versi dan tidak dapat dihapus…"; DB tetap 4 versi | Lulus | [skenario-10-relasi-delete-ui.png](screenshots/skenario-10-relasi-delete-ui.png), [skenario-10-relasi-delete-db.png](screenshots/skenario-10-relasi-delete-db.png) |

**Hasil skenario 1–10: 10 dari 10 lulus** (ambang 0,9 × 10 = 9).

### Skenario lanjutan C1–C4

Skenario 11–20 membuktikan fitur yang ditambahkan setelah skenario 1–10: kategori (F-10), akun Admin (F-20 v0.2), berkas PDF (F-12, F-05), dan perbandingan perubahan antarversi (F-04). **[N]** menandai uji negatif (penolakan). Semua skenario di bawah dijalankan sendiri pada 25 Oktober 2026.

| No | Entitas | Operasi | Tujuan | Langkah dan masukan | Hasil diharapkan | Hasil aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| 11 | Kategori | Create | Menambah kategori (F-10) | `/admin/kategori/baru`, nama "Keuangan" | Tersimpan, slug `keuangan` dibuat server, muncul di daftar dan di filter beranda | Kategori baru muncul di UI dan baris tersimpan di tabel `categories` dengan slug `keuangan`. | Lulus | [skenario-11-kategori-create-ui.png](screenshots/skenario-11-kategori-create-ui.png), [skenario-11-kategori-create-db.png](screenshots/skenario-11-kategori-create-db.png) |
| 12 | Kategori | Delete | [N] Kategori yang dipakai tidak boleh dihapus (F-10) | Hapus "Akademik" (dipakai Pedoman Akademik dan Pedoman Tugas Akhir) | Ditolak: "Kategori ini dipakai 2 regulasi dan tidak dapat dihapus. Hanya kategori tanpa regulasi yang dapat dihapus." | Ditolak karena masih punya regulasi. Pesan di halaman hapus: "Kategori ini dipakai 2 regulasi dan tidak dapat dihapus. Hanya kategori tanpa regulasi yang dapat dihapus." | Lulus | [skenario-12-kategori-delete-ui.png](screenshots/skenario-12-kategori-delete-ui.png) |
| 13 | Akun | Read | Masuk dengan akun Admin dari seed; kata sandi tersimpan sebagai hash (F-20 v0.2) | Masuk di `/masuk` dengan kredensial dari `.env.local`; `psql`: `select email, role, is_active, left(password_hash, 17) as awal, length(password_hash) from users;` | Masuk ke `/admin/regulasi`; DB: role ADMIN, hash berawalan `scrypt$65536$8$2$`, bukan kata sandi asli | Login Admin berhasil; header menampilkan "Masuk sebagai admin@contoh.ac.id". Query DB: `role` ADMIN, `is_active` t, awalan `scrypt$65536$8$2$`, panjang `password_hash` 86; tidak ada kata sandi polos. | Lulus | [skenario-13-akun-read-ui.png](screenshots/skenario-13-akun-read-ui.png), [skenario-13-akun-read-db.png](screenshots/skenario-13-akun-read-db.png) |
| 14 | Berkas | Create | Unggah PDF ke versi Draf (F-12) | Pedoman Magang Mahasiswa, tambah versi "2026" berlaku 1 Januari 2026, unggah PDF uji (maksimal 10 MB). Sebelum mengunggah, catat `Get-FileHash -Algorithm SHA256` berkas asli (dipakai skenario 16) | Tersimpan sebagai Draf; kolom Berkas menampilkan "Unduh PDF (…)"; DB: `file_name`, `file_size`, dan `file_sha256` (64 heksadesimal) terisi | Versi "2026" (Draf, 1 Januari 2026) di Pedoman Magang Mahasiswa dengan `sintetis-1.pdf` tersimpan; UI menampilkan "Unduh PDF (15 KB)". DB: `file_name` sintetis-1.pdf, `file_size` 15442, `file_sha256` 30407bc2…1849d3, sama dengan Get-FileHash berkas asli. | Lulus | [skenario-14-berkas-create-ui.png](screenshots/skenario-14-berkas-create-ui.png), [skenario-14-berkas-create-db.png](screenshots/skenario-14-berkas-create-db.png) |
| 15 | Berkas | Create | [N] Berkas bukan PDF ditolak walau berekstensi .pdf (F-12) | Tambah versi "2027" di Pedoman Magang Mahasiswa, pilih berkas uji `bukan-pdf.pdf` | Galat di kolom berkas: "Berkas bukan PDF yang valid."; isian lain tetap terisi | Berkas `bukan-pdf.pdf` pada versi "2027" ditolak; "Berkas bukan PDF yang valid." tampil di bawah kolom berkas dan isian lain tetap terisi. | Lulus | [skenario-15-berkas-create-ui.png](screenshots/skenario-15-berkas-create-ui.png) |
| 16 | Berkas | Read | Berkas yang diunduh admin identik dengan berkas asli dan sidik di DB (F-05) | Persiapan: sahkan versi "2026" lewat UI atau API pengesahan (butuh kunci penandatangan, lihat bagian krip-0.3). Unduh berkasnya dari halaman admin versi tersebut, lalu `Get-FileHash -Algorithm SHA256` pada berkas hasil unduhan | DevTools: `Content-Type: application/pdf` dan `Content-Disposition: attachment`; ketiga nilai sama: berkas asli (skenario 14), `file_sha256` di DB, dan berkas unduhan (Get-FileHash huruf besar, DB huruf kecil) | Setelah status versi "2026" diubah ke SAH lewat `psql` (pencatatan v0.2, saat pengesahan belum ada di UI), unduhan dari halaman publik (rute publik ini dihapus di v0.3; unduhan kini hanya lewat rute admin): status 200, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="sintetis-1.pdf"`, `Content-Length: 15442`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`; hash berkas asli, hasil unduhan, dan DB identik. Catatan: pada percobaan pertama berkas di penyimpanan ternyata 15443 byte dengan hash berbeda sehingga server menjawab 500 "Berkas gagal diverifikasi: isinya tidak sama dengan yang tercatat.", penyebabnya belum dipastikan (dugaan: berkas diubah dari luar aplikasi), lalu versi dihapus lewat UI dan diunggah ulang, dan percobaan kedua berhasil seperti di atas. | Lulus | [skenario-16-berkas-read-ui.png](screenshots/skenario-16-berkas-read-ui.png), [skenario-16-berkas-read-db.png](screenshots/skenario-16-berkas-read-db.png) |
| 17 | Perubahan | Create | Mencatat butir perubahan pada versi Draf (F-04) | Pedoman Tugas Akhir versi 13 (Draf), menu Perubahan, Tambah: deskripsi uji, sumber Changelog, halaman 5 | Tampil di daftar dengan label "Changelog" dan halaman 5 | Pada Versi 13 (Draf) Pedoman Tugas Akhir, perubahan "[DATA SINTETIS] Uji skenario 17" (sumber Changelog, halaman 5) tampil di daftar perubahan. | Lulus | [skenario-17-perubahan-create-ui.png](screenshots/skenario-17-perubahan-create-ui.png) |
| 18 | Relasi | Read | Banding antarversi dengan sumber; versi di tengah ikut; urutan terbalik ditukar (F-04) | `/regulasi/pedoman-akademik`, versi lama 2027/2028, versi baru 2024/2025, Bandingkan | Catatan "Urutan dibalik: ditampilkan dari versi lama ke versi baru."; kelompok 2025/2026 dan 2027/2028 masing-masing berisi 2 butir dengan sumber dan "hlm."; 2024/2025 tidak tampil | Versi lama 2027/2028 dan versi baru 2024/2025: tampil "Urutan dibalik: ditampilkan dari versi lama ke versi baru." dengan judul "Perubahan dari versi 2024/2025 ke versi 2027/2028". Dikelompokkan per versi: 2025/2026 (2 butir) dan 2027/2028 (2 butir). | Lulus | [skenario-18-relasi-read-ui.png](screenshots/skenario-18-relasi-read-ui.png) |
| 19 | Relasi | Read | [N] Memilih versi yang sama ditolak (F-04) | Pilih 2025/2026 pada kedua pilihan | "Pilih dua versi yang berbeda untuk dibandingkan." | Pesan "Pilih dua versi yang berbeda untuk dibandingkan."; tidak ada daftar perubahan. | Lulus | [skenario-19-relasi-read-ui.png](screenshots/skenario-19-relasi-read-ui.png) |
| 20 | Perubahan | Create | [N] Perubahan tidak dapat ditambah ke versi Sah walau lewat URL langsung (N-07) | Buka langsung `/admin/regulasi/pedoman-tugas-akhir/versi/<id versi 11>/perubahan/baru` | Tanpa formulir; pesan "Perubahan pada versi berstatus Sah tidak dapat diubah. Hanya perubahan pada versi Draf yang dapat diubah." | Versi 11 (Sah) Pedoman Tugas Akhir, `/perubahan/baru` lewat URL langsung: halaman menampilkan "Perubahan pada versi berstatus Sah tidak dapat diubah. Hanya perubahan pada versi Draf yang dapat diubah." dan formulir tidak ditampilkan. | Lulus | [skenario-20-perubahan-create-ui.png](screenshots/skenario-20-perubahan-create-ui.png) |

Data uji dibersihkan setelah pengujian: versi "2026" dihapus lewat UI (folder penyimpanan kosong), dua perubahan uji dan kategori Keuangan dihapus.

**Hasil skenario 11–20: 10 dari 10 lulus. Gabungan skenario 1–20: 20 dari 20 lulus (20/20 = 100%; ambang 0,9 × 20 = 18).** Uji penolakan Zod Z1–Z4: 4 dari 4 lulus.

## 5. Penolakan masukan (validasi Zod)

Validasi browser dimatikan lewat `noValidate` agar yang diuji adalah validasi server.

| No | Entitas | Masukan | Pesan galat | Status | Bukti |
|---|---|---|---|---|---|
| Z1 | Regulasi | Nama "Abc" | "Nama regulasi minimal 5 karakter" di kolom nama | Lulus | [zod-01-regulasi-nama-pendek.png](screenshots/zod-01-regulasi-nama-pendek.png) |
| Z2 | Versi | 31 Juni 2027 | "Tanggal mulai berlaku tidak valid" | Lulus | [zod-02-versi-tanggal-mustahil.png](screenshots/zod-02-versi-tanggal-mustahil.png) |
| Z3 | Versi | Bulan tidak dipilih | "Pilih bulan" | Lulus | [zod-03-versi-bulan-kosong.png](screenshots/zod-03-versi-bulan-kosong.png) |
| Z4 | Perubahan | Formulir Ubah perubahan "[DATA SINTETIS] Uji Zod halaman nol" di Versi 13, sumber Changelog, halaman `0` | "Halaman harus bilangan bulat 1 sampai 10000" di kolom halaman, dan pesan umum "Periksa kembali isian formulir."; isian lain tetap terisi. Formulir Tambah memakai skema Zod yang sama (`skemaPerubahan` lewat `periksaMasukan`) | Lulus | [zod-04-perubahan-halaman-nol.png](screenshots/zod-04-perubahan-halaman-nol.png) |

## 6. Uji tambahan

Dilakukan manual pada 24 Oktober 2026, tanpa tangkapan layar terlampir:

- Nomor versi ganda ditolak saat tambah dan saat ubah (galat P2002 ditampilkan di field nomor versi).
- Nomor versi yang sama di regulasi lain diterima.
- ID versi milik regulasi lain menghasilkan 404.
- Hapus versi yang statusnya diubah menjadi Sah setelah halaman konfirmasi dibuka ditolak oleh server.
- Saat DB mati, halaman galat ramah tampil (diuji di mode produksi) dengan kode galat yang cocok dengan digest di log server.

Uji otomatis: `npm test` menjalankan **106 uji Vitest di 12 berkas** (semua lulus) pada tag v0.2. Berkas ujinya: `lib/domain/regulasi.test.ts`, `lib/domain/slug.test.ts`, `lib/domain/tanggal.test.ts`, `lib/domain/versi-admin.test.ts`, `lib/domain/versi.test.ts`, dan `lib/crypto/fingerprint.test.ts` (dari Tugas 1), ditambah berkas yang datang bersama C1–C4: `lib/domain/kategori.test.ts`, `lib/crypto/password.test.ts`, `lib/domain/berkas-pdf.test.ts`, `lib/format.test.ts`, `lib/domain/banding.test.ts`, dan `lib/domain/perubahan.test.ts`.

## 7. Temuan selama pengujian dan perbaikannya

| Temuan | Perbaikan |
|---|---|
| Nama regulasi ganda sempat diterima, karena slug di seed ditulis manual dan tidak dihitung dari nama sehingga pengecekan slug unik tidak mendeteksinya. | Slug seed dihitung dengan `createSlug(nama)`; commit `99e0d9e`. |
| `<input type="date">` mengikuti bahasa browser, sehingga 01/07/2027 tersimpan sebagai 7 Januari. | Diganti tiga kolom (tanggal, nama bulan, tahun); commit `33f58d2`. |
| Unggah PDF: berkas opsional yang tidak dipilih terbaca sebagai berkas bernama "undefined" (busboy di Next), dan body yang melewati batas terpotong di proxy sebelum validasi server berjalan. | Pemeriksaan berkas opsional yang mengenali nama "undefined" dan cek ukuran di klien; diperbaiki sebelum commit `51dc49a`. |
| Kolom Halaman di formulir perubahan tampil sebaris dengan labelnya, tidak seperti kolom lain. | Input diberi kelas `block` seperti kolom lain; commit `4c8e97a`. |
| Skenario 16, percobaan pertama: berkas di penyimpanan ternyata 15443 byte dengan hash berbeda dari catatan DB, sehingga unduhan ditolak 500 "Berkas gagal diverifikasi: isinya tidak sama dengan yang tercatat." Penyebabnya belum dipastikan (dugaan: berkas diubah dari luar aplikasi). | Tidak ada perubahan kode: versi dihapus lewat UI lalu diunggah ulang, dan percobaan kedua berhasil. |

## 8. Keterbatasan yang diketahui

- Judul tab masih judul halaman asal pada halaman yang memanggil `notFound()` sendiri.
- Sejak v0.3 peran SIVITAS dipakai dan login hanya lewat OTP email, tanpa kata sandi, sehingga tidak ada ganti atau reset kata sandi (`lib/akses/keputusan.ts`, `lib/auth/index.ts`).
- Pengesahan dan pembatalan versi tersedia di UI Admin (halaman Sahkan dan Batalkan); pengesahan memerlukan kunci penandatangan yang siap.
- Sejak v0.3 sesi tersimpan di tabel `sessions` basis data (`prisma/schema.prisma`), bukan di memori server. Batas laju dan jeda OTP masih di memori proses.
- Butir perubahan dicatat manual oleh Admin; perbandingan otomatis belum ada.
- Cascade dari `versions` ke `changes` dijaga basis data (FK `ON DELETE CASCADE`). Yang dijaga aplikasi adalah larangan menghapus versi non-Draf; bila sebuah versi dihapus langsung lewat `psql`, butir perubahannya ikut terhapus.
