# Kebutuhan dan Kriteria Penerimaan Kyrion v1.0

| | |
|---|---|
| Produk | Kyrion: aplikasi web regulasi kampus berversi untuk sivitas Universitas Pertamina |
| Pemilik | Arif Mufti Tharsa (105224041) |
| Rilis sasaran | `v1.0` |
| Sumber | Diturunkan dari dokumen produk Kyrion (PRD) bagian 2, 3, 7, dan 8. ID kebutuhan sama dengan PRD |
| Status dokumen | **Dikunci sebelum evaluasi.** Riwayat commit berkas ini menjadi bukti bahwa kriteria penerimaan ditetapkan sebelum data evaluasi dikumpulkan. Perubahan sesudah evaluasi dimulai ditulis di bagian 6 beserta alasannya |

## 1. Masalah pengguna

Mahasiswa Universitas Pertamina tidak dapat memastikan ketentuan akademik yang berlaku bagi angkatan dan periodenya. Regulasi dirilis sebagai berkas PDF terpisah yang direvisi tanpa riwayat versi, tanggal berlaku, dan bukti keabsahan yang dapat diperiksa. Akibatnya mahasiswa berisiko mengikuti ketentuan yang sudah tidak berlaku, dan harus membuka beberapa dokumen serta bertanya ke banyak pihak untuk memastikan satu ketentuan.

## 2. Pengguna dan tujuan

| Peran | Siapa | Kebutuhan utama |
|---|---|---|
| Sivitas | Mahasiswa, dosen, staf dengan akun kampus | Mengetahui versi regulasi yang berlaku dan isinya, dengan sumber yang jelas |
| Admin Akademik | Staf yang ditunjuk | Menerbitkan, mengesahkan, dan menggantikan versi dengan jejak audit dan bukti keabsahan |

| ID | Tujuan produk | Kebutuhan pendukung |
|---|---|---|
| G-1 | Pengguna mengetahui versi regulasi yang berlaku untuk suatu tanggal tanpa membuka beberapa PDF | F-01, F-02, F-03, F-14, F-41 |
| G-2 | Pengguna mengetahui apa yang berubah antara dua versi (Sivitas lewat asisten, Admin lewat halaman perubahan) | F-04, F-40 |
| G-3 | Admin memastikan berkas asli dan tidak berubah sejak disahkan; Sivitas hanya menerima jawaban dari versi yang disahkan | F-30 sampai F-33, F-44 |
| G-4 | Pengguna bertanya dalam bahasa alami dan mendapat jawaban yang menyebut dokumen dan versi sumbernya | F-40, F-41, F-42, F-45, F-46 |
| G-5 | Admin menerbitkan, mengesahkan, dan menggantikan versi dengan jejak audit | F-10 sampai F-15 |

## 3. Cara menghitung pemenuhan kebutuhan

1. Yang dihitung untuk syarat minimal 80% adalah **kebutuhan fungsional berprioritas W (Wajib)** di bagian 4. Jumlahnya 24, jadi 80% berarti **minimal 20 kebutuhan W terpenuhi**.
2. Satu kebutuhan **terpenuhi** bila **semua** kriteria penerimaannya lulus pada kode yang dirilis dengan tag `v1.0`, dengan bukti yang bisa diperiksa (nama berkas uji, keluaran uji, atau berkas bukti). Kebutuhan yang hanya sebagian kriterianya lulus dihitung **tidak terpenuhi**.
3. Kebutuhan berprioritas S (Sebaiknya) dilaporkan terpisah dan tidak mengurangi atau menambah angka 80%.
4. Hasil hitungan dan buktinya ditulis di `docs/evaluasi/` dan `docs/keterlacakan.md`.

Prioritas: **W** = wajib v1.0, **S** = sebaiknya. Kolom "Status" menunjukkan keadaan saat dokumen ini dikunci; "Selesai" berarti sudah ada di rilis sebelumnya dan diuji ulang di `v1.0`.

## 4. Kebutuhan fungsional

### 4.1 Regulasi dan versi

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-01 | Menampilkan daftar regulasi beserta versi berlaku | (1) Daftar memuat nama, kategori, nomor versi berlaku, dan tanggal mulai berlaku. (2) Dapat difilter per kategori. (3) `GET /api/v1/categories/{id}/regulations` mengembalikan regulasi kategori itu untuk Sivitas dan Admin | W | Selesai (v0.2, Modul 8) | Uji handler kategori, uji halaman |
| F-02 | Menampilkan detail regulasi dan linimasa versi | (1) Versi Sah dan Digantikan tampil urut waktu dengan status. (2) Regulasi tanpa versi menampilkan "Belum ada versi". (3) Respons dan halaman untuk Sivitas tanpa ringkasan perubahan, nama berkas, sidik berkas, dan tautan unduh | W | Selesai (v0.3) | Uji `GET /api/v1/regulations/{slug}`, uji akses |
| F-03 | Menentukan versi berlaku pada tanggal acuan | (1) Lulus lima kasus: tanggal sebelum versi pertama (tidak ada), tepat di tanggal berlaku, di antara dua versi (versi lama yang kini Digantikan), setelah versi terakhir, dan Draf atau Dibatalkan diabaikan. (2) Kelima kasus disimpan di satu berkas kasus uji yang dijalankan terhadap fungsi TypeScript dan fungsi SQL dengan hasil sama | W | Fungsi TS selesai (v0.2); fungsi SQL v1.0 | Vitest dan pytest atas berkas kasus bersama |
| F-04 | Membandingkan perubahan antara dua versi (Admin) | (1) Daftar perubahan tampil dengan sumbernya. (2) Memilih versi yang sama ditolak dengan pesan jelas. (3) Sivitas tidak dapat membuka halaman ini | W | Selesai (v0.2, manual) | Uji halaman dan akses |
| F-05 | Membuka PDF versi (hanya Admin) | (1) Berkas yang diunduh sama persis dengan berkas yang disahkan (sidik sama). (2) Sivitas dan anonim ditolak | W | Selesai (v0.3) | Uji unduh dan akses |

### 4.2 Pengelolaan (Admin)

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-10 | Mengelola kategori | (1) Buat, ganti nama, dan hapus kategori kosong lewat UI dan API. (2) Nama mirip (beda huruf besar-kecil atau spasi) ditolak 409. (3) Hapus kategori berisi regulasi ditolak 409. (4) Body tidak sah ditolak 422 | W | Selesai (v0.2, Modul 8, Modul 9) | `categories/route.test.ts`, `categories/[id]/route.test.ts` |
| F-11 | Membuat regulasi | (1) Wajib nama dan kategori. (2) Slug dibuat server dari nama. (3) Slug yang sudah dipakai atau kosong ditolak | W | Selesai (v0.2) | Uji aksi admin |
| F-12 | Mengunggah versi sebagai Draf | (1) Hanya PDF, maksimal 10 MB, divalidasi di server. (2) Berkas di luar folder publik; lokasi dan hash dicatat. (3) Nomor versi unik per regulasi | W | Selesai (v0.2) | Uji validasi berkas |
| F-13 | Mengesahkan versi | Setelah disahkan, isi tidak bisa diubah lewat UI maupun API; percobaan ubah ditolak | W | Selesai (v0.3) | Uji pengesahan |
| F-14 | Menggantikan versi otomatis | Saat versi baru Sah dan tanggal berlakunya tercapai, versi lama berstatus Digantikan (dihitung saat dibaca) | W | Selesai (v0.3) | Uji domain status |
| F-15 | Mencatat log audit | (1) Unggah, sah, batal, dan hapus versi tercatat dengan pelaku, waktu UTC, jenis dan ID objek. (2) v1.0: penghapusan regulasi dan kategori, pembukaan dan penghapusan percakapan oleh Admin, dan kegagalan verifikasi sebelum indeks juga tercatat. (3) Peran aplikasi hanya punya INSERT dan SELECT pada tabel log (uji negatif). (4) Admin melihat log lewat halaman baca saja | W | Sebagian (v0.3); sisanya v1.0 | Uji log, uji negatif peran DB |

### 4.3 Akun dan akses

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-20 | Login dengan kode OTP ke email kampus | (1) Hanya domain kampus yang diizinkan (dicocokkan persis). (2) Percobaan login dibatasi lajunya. (3) Sesi persisten dan bisa dicabut. (4) Semua rute wajib login | W | Selesai (v0.3) | Uji akses, `security/access-tests-v0.3.md` |
| F-21 | Otorisasi berbasis peran | (1) Matriks izin Sivitas dan Admin mencakup halaman, Server Action, dan endpoint. (2) Akses tidak sah ditolak di server (halaman 404, Route Handler 403). (3) v1.0: matriks mencakup endpoint percakapan; uji negatif dijalankan ulang pada rilis | W | Selesai (v0.3); bagian percakapan v1.0 | Uji akses rilis |
| F-22 | Kepemilikan objek | (1) Sesi orang lain tidak dapat dibaca atau dicabut (404 seragam). (2) v1.0: percakapan orang lain tidak dapat dibaca atau dihapus lewat manipulasi ID (uji BOLA) | W | Sesi selesai (v0.3); percakapan v1.0 | Uji kepemilikan |
| F-48 | Kelola pengguna (menu Admin) | Nonaktifkan atau aktifkan Sivitas, angkat atau cabut Admin, dengan konfirmasi OTP, Admin terakhir tidak bisa dicabut, dan log audit | S | v1.0 bila sempat | Uji aksi admin |

### 4.4 Keabsahan dan kriptografi

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-30 | Sidik berkas versi | Setiap berkas versi punya hash; berkas berubah satu bita menghasilkan hash berbeda | W | Selesai (`krip-0.1`) | Uji `lib/crypto` |
| F-31 | Integritas catatan versi (HMAC) | Data atau tag yang diubah dan kunci salah ditolak dengan galat yang tepat | W | Selesai (`krip-0.2`) | Uji `lib/crypto` |
| F-32 | Tanda tangan digital saat pengesahan | Pengesahan menghasilkan tanda tangan; verifikasi gagal bila berkas, metadata, atau kunci tidak cocok; pengesahan gagal tertutup bila penandatangan tidak siap | W | Selesai (`krip-0.3`) | Uji tanda tangan |
| F-33 | Alat periksa berkas Admin dan siklus hidup kunci | (1) Hasil: asli dan sah, asli tetapi digantikan, atau tidak cocok. (2) Kunci dirotasi tetap memverifikasi tanda tangan lama; kunci dicabut ditolak | W | Selesai (`krip-0.3`) | Uji verifikasi dan kunci |
| F-34 | Rantai versi yang tidak bisa disisipi diam-diam | Penyisipan, penghapusan, atau pengurutan ulang versi terdeteksi | S | v1.0 bila sempat | — |
| F-35 | Penanda dokumen tiruan | Setiap PDF tiruan untuk uji atau demo memuat penanda "DATA SINTETIS" di setiap halaman sebelum diunggah | S | v1.0 | Pemeriksaan berkas uji |
| F-36 | Rantai hash log tool call | Setiap baris menyimpan hash baris sebelumnya; penyisipan, penghapusan, atau pengubahan terdeteksi (uji negatif) | S | v1.0 | Uji rantai |

### 4.5 Asisten tanya-jawab (fitur pembeda)

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-40 | Menjawab pertanyaan isi, versi, dan perubahan dengan sitasi | (1) Jawaban berbentuk data terstruktur (jawaban, tanya balik, atau tolak) yang divalidasi sebelum dirender. (2) Setiap sitasi merujuk potongan yang diambil pada giliran itu; sitasi tidak sah ditolak (uji validator). (3) Pada evaluation set beku, soal isi versi berlaku: ≥ 80% jawaban benar dan ≥ 90% sitasi valid. (4) Antarmuka tidak merender gambar dan tautan keluar dari jawaban | W | v1.0 | Uji validator, laporan evaluasi |
| F-41 | Inferensi versi berlaku | (1) Pertanyaan tanpa versi dijawab dari versi berlaku pada tanggal acuan (default hari ini) lewat fungsi SQL yang sama dengan F-03. (2) Bila versi berlaku belum terindeks atau tanda tangannya tidak valid, asisten menyatakannya dan tidak menjawab dari versi lain. (3) Soal tanggal acuan pada evaluation set: ≥ 90% versi tepat | W | v1.0 | Uji router, laporan evaluasi |
| F-42 | Menolak bila tidak ada konteks | (1) Retrieval kosong, potongan di bawah ambang, atau pertanyaan di luar lingkup dijawab pesan baku tanpa memanggil model (terbukti dari log). (2) Soal di luar cakupan pada evaluation set: ketepatan penolakan ≥ 90% | W | v1.0 | Uji router, log, laporan evaluasi |
| F-43 | Riwayat percakapan milik sendiri | Pengguna melihat dan menghapus (lunak) percakapannya, dengan pemberitahuan | S | v1.0 bila sempat | Uji percakapan |
| F-44 | Indexing otomatis setelah pengesahan | (1) Versi baru Sah masuk antrean indeks tanpa langkah manual; status terlihat Admin. (2) Sebelum mengindeks, sidik, tag integritas, dan tanda tangan diverifikasi; bila gagal, versi tidak diindeks dan kejadiannya tercatat. (3) Potongan yang `chunk_hash`-nya tidak cocok tidak dipakai. (4) Peran aplikasi tidak bisa menulis tabel potongan (uji negatif) | W | v1.0 (indexer sudah ada; uji ujung ke ujung dan korpus nyata menyusul) | Uji indexer, uji negatif peran DB |
| F-45 | Pembatasan laju dan biaya | (1) Pertanyaan per pengguna dibatasi. (2) Satu giliran maksimal 4 langkah tool dan berbatas token. (3) Batas terlampaui ditolak dengan pesan jelas | W | v1.0 | Uji batas |
| F-46 | Tanya balik untuk pertanyaan ambigu | Bila kategori atau versi tidak pasti, asisten mengajukan satu pertanyaan dengan pilihan; soal ambigu pada evaluation set: ketepatan tanya balik ≥ 70% | S | v1.0 | Laporan evaluasi |
| F-47 | Evaluasi percakapan oleh Admin | Admin membaca percakapan (baca saja) dengan alasan wajib dan log audit; pengguna diberi tahu | S | v1.0 bila sempat | Uji akses dan log |

### 4.6 Integrasi layanan eksternal

| ID | Kebutuhan | Kriteria penerimaan | Prioritas | Status | Bukti uji |
|---|---|---|---|---|---|
| F-50 | Memanggil layanan eksternal dari server | Batas waktu, validasi respons, penanganan gagal tanpa menghentikan aplikasi; kunci API tidak pernah dikirim ke peramban | W | Selesai (v0.3, Mailtrap) | `lib/email/mailtrap.test.ts` |

**Ringkasan prioritas W (24):** F-01, F-02, F-03, F-04, F-05, F-10, F-11, F-12, F-13, F-14, F-15, F-20, F-21, F-22, F-30, F-31, F-32, F-33, F-40, F-41, F-42, F-44, F-45, F-50.
**Prioritas S (7):** F-34, F-35, F-36, F-43, F-46, F-47, F-48.

## 5. Kebutuhan non-fungsional (tidak masuk hitungan 80%)

| ID | Kebutuhan | Kriteria penerimaan |
|---|---|---|
| N-01 | Aksesibilitas | Lighthouse aksesibilitas ≥ 85, kondisi uji dicatat |
| N-02 | Responsif | Berfungsi pada 640, 768, dan 1024 px |
| N-03 | Keamanan aplikasi | ≥ 5 kategori OWASP Top 10:2025 dipetakan ke kontrol dan diuji, termasuk uji negatif |
| N-04 | Validasi | Semua masukan divalidasi di server; field tak dikenal ditolak |
| N-05 | Rahasia | Tidak ada rahasia di repository maupun riwayat Git; `.env.example` tersedia; pemindaian rahasia bersih |
| N-06 | Privasi | Pengujian dengan data sintetis; ke layanan model hanya dikirim pertanyaan, riwayat singkat percakapan milik pengguna itu sendiri, dan potongan dokumen, tanpa identitas pengguna |
| N-10 | Kualitas kode | Lint, pemeriksaan tipe, uji, dan build berjalan di CI pada push dan pull request |
| N-11 | Ketersediaan | Fitur inti tetap berjalan saat layanan asisten mati; halaman chat menampilkan pesan tidak tersedia |
| N-13 | Deployment | Dapat diakses lewat HTTPS publik; app, layanan AI, dan basis data tidak membuka port publik; rahasia dari berkas secret |
| N-14 | Keamanan asisten | Agen hanya memegang tool baca; izin diperiksa server; isi dokumen diperlakukan sebagai data; tingkat keberhasilan serangan dilaporkan per kategori |
| P-01 | Performa (acuan LMS) | LCP ≤ 2,5 detik dan CLS ≤ 0,1 dari Lighthouse (data lab); INP ≤ 200 ms diukur dengan mode yang mendukung interaksi dan dilaporkan sebagai data lab |

## 6. Riwayat perubahan dokumen

| Tanggal | Perubahan | Alasan |
|---|---|---|
| 2026-12-06 | Versi pertama (commit 5fb68c4), dikunci sebelum evaluasi | Syarat Final Project: kriteria penerimaan ter-commit sebelum evaluasi |
| 2026-12-11 | Kolom Status F-44 diperbarui (commit 9e9cc31); kriteria penerimaan tidak berubah | Indexer sudah ada; uji ujung ke ujung menyusul |
| 2026-12-17 | N-06: riwayat singkat milik pengguna ikut dikirim ke model | Tanya balik (F-46) butuh konteks pesan sebelumnya; evaluasi belum dimulai |
| 2026-12-25 | F-20 butir 4: `GET /api/health` dan `POST /api/v1/vitals` dikecualikan dari "semua rute wajib login" | Pemeriksa kesehatan dan pencatat performa (Praktikum Modul 13 dan 14) harus bisa dipanggil sebelum login. Keduanya tidak mengembalikan data pengguna atau regulasi |
