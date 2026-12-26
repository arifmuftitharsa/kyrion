# Matriks Keterlacakan Kyrion

Satu baris untuk tiap kebutuhan di [kebutuhan.md](kebutuhan.md): dari kebutuhan pengguna sampai hasil ujinya. Matriks ini dipakai bersama oleh Pengembangan Aplikasi Web, Kriptografi, dan Keamanan Komputasi dan Siber.

> **Status: v1.0.** Angka evaluasi asisten berasal dari putaran 2, pada commit `50d98a8`. Hasil CI untuk commit rilis tampil di [daftar commit tag `v1.0`](https://github.com/arifmuftitharsa/kyrion/commits/v1.0).

| Hasil | Arti |
|---|---|
| **Lulus** | Semua kriteria penerimaan dibuktikan uji otomatis yang berjalan di [CI][ci] pada setiap pull request dan setiap commit di `main`, atau oleh [evaluasi asisten][evaluasi] bila kriterianya meminta itu |
| **Sebagian** | Ada kriteria yang tidak terpenuhi penuh; alasannya tertulis di baris itu |
| **Tidak dibuat** | Kebutuhan prioritas S yang tidak masuk v1.0 |

## Ringkasan

| Prioritas | Lulus | Sebagian | Tidak dibuat |
|---|---|---|---|
| W (24) | 23: F-01 sampai F-05, F-10 sampai F-15, F-20 sampai F-22, F-30 sampai F-33, F-40, F-41, F-44, F-45, F-50 | 1: F-42 | 0 |
| S (7) | 4: F-35, F-43, F-46, F-47 | 0 | 3: F-34, F-36, F-48 |

Syarat minimal adalah 20 dari 24 kebutuhan W (kebutuhan.md bagian 3).

Kode T di kolom kontrol keamanan merujuk ancaman di [threat-model.md](../security/threat-model.md). Uji di `apps/web/e2e` memakai peramban, build produksi, dan PostgreSQL sungguhan; uji lain bisa memakai tiruan.

## Regulasi dan versi

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-01 | Tahu regulasi apa saja yang ada dan versi mana yang berlaku | Daftar regulasi dengan pencarian nama dan filter kategori (`/`, `GET /api/v1/categories/{id}/regulations`) | Tidak ada | Wajib masuk; hanya versi yang pernah disahkan yang dibaca (T-06) | Setiap baris memuat empat data dan filter bekerja: [page.test][f01-hal]. Pencarian di peramban, juga tanpa JavaScript: [daftar-regulasi][e2e-daftar]. Sivitas membuka daftar yang disaring: [penerbitan][e2e-terbit]. API: [route.test][f01-api] | Lulus |
| F-02 | Melihat riwayat versi sebuah regulasi | Detail dan riwayat versi (`/regulasi/[slug]`, `GET /api/v1/regulations/{slug}`) | Tidak ada | Data untuk Sivitas tanpa ringkasan perubahan, nama berkas, sidik, dan tautan unduh (T-06) | Urutan dan status versi: [route.test][f02-api]. "Belum ada versi" dan tanpa tautan unduh: [page.test][f02-hal]. Kolom terlarang tidak pernah terkirim: [bocor.test][f02-bocor] | Lulus |
| F-03 | Tahu versi yang berlaku pada tanggal tertentu | Penentu versi berlaku di TypeScript dan SQL (`GET .../current-version`) | Tidak ada | Tanggal divalidasi; Draf dan Dibatalkan diabaikan (T-04) | Satu [berkas kasus][f03-kasus] dijalankan terhadap kedua fungsi: [kasus.test][f03-uji]. Lima kasus dasar: [versi.test][versi-uji] | Lulus |
| F-04 | Admin tahu apa yang berubah antara dua versi | Bandingkan versi di halaman detail | Tidak ada | Hanya Admin; parameter dari Sivitas diabaikan (T-06) | Butir perubahan dicatat, diubah, dan dihapus pada Draf: [penerbitan][e2e-terbit]. Daftar perubahan dengan sumbernya, dan versi yang sama ditolak: [BandingVersi.test][f04-komp]. Tidak tampil untuk Sivitas: [page.test][f02-hal] | Lulus |
| F-05 | Admin mendapat PDF yang sama persis dengan yang disahkan | Unduh PDF versi | SHA-256 dihitung ulang dan tag HMAC-SHA256 diperiksa sebelum berkas dikirim | Hanya Admin (T-06); isi yang berubah tidak dikirim (T-09) | Unduhan sama bita demi bita, dan berkas yang diubah di disk ditolak: [penerbitan][e2e-terbit]. Tanpa login dan Sivitas ditolak: [matriks akses][e2e-akses]. Skenario kriptografi: [KR-02][kr], [KR-03][kr], [KR-04][kr], [KR-14][kr], [KR-18][kr] | Lulus |

## Pengelolaan oleh Admin

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-10 | Mengelompokkan regulasi | Categories (halaman dan `/api/v1/categories`) | Tidak ada | Hanya Admin (T-06); isian divalidasi di server dan field asing ditolak (T-04); API tulis wajib header Origin | Buat, ganti nama, hapus, dan nama mirip lewat halaman: [penerbitan][e2e-terbit]. Lewat API (201, 204, 409, 422): [kategori][f10-api1], [kategori per id][f10-api2]. Kategori berisi regulasi dijawab 409: [matriks akses][e2e-akses] | Lulus |
| F-11 | Mendaftarkan regulasi baru | Form regulasi | Tidak ada | Slug hanya dibuat server; isian divalidasi di server (T-04) | Kolom wajib, slug dari nama, slug kembar, dan slug kosong: [actions.test][f11-aksi]. Lewat halaman: [penerbitan][e2e-terbit] | Lulus |
| F-12 | Mengunggah versi tanpa langsung menerbitkannya | Unggah versi sebagai Draf | SHA-256 berkas dan tag HMAC-SHA256 atas catatan versi | Tanda awal PDF dan batas 10 MB diperiksa di server (T-01, T-04); berkas disimpan di luar folder publik dengan nama buatan server | Berkas bukan PDF ditolak: [penerbitan][e2e-terbit]. Batas ukuran tepat 10 MB: [berkas-pdf.test][f12-pdf], dan ditolak sebelum dikirim: [admin-formulir][e2e-formulir]. Nomor versi kembar: [versions.test][versions-uji]. Skenario kriptografi: [KR-04][kr] | Lulus |
| F-13 | Yakin versi yang sah tidak diubah diam-diam | Pengesahan versi (halaman dan `POST .../approval`) | Tanda tangan Ed25519 dibuat dalam transaksi pengesahan | Semua penulisan mensyaratkan status Draf di dalam query (T-06) | Versi sah tidak bisa diubah atau dihapus, dan Draf tanpa berkas tidak bisa disahkan: [penerbitan][e2e-terbit], [versions.test][versions-uji], [versi-tulis.test][f13-tulis]. Butir perubahannya terkunci: [changes.test][f13-ubah]. Pengesahan kedua dijawab 409: [approval][f13-api]. Skenario kriptografi: [KR-05][kr], [KR-06][kr] | Lulus |
| F-14 | Tidak memakai versi lama tanpa sadar | Status Digantikan dihitung saat dibaca | Tidak ada | Status tidak pernah diterima dari klien (T-04) | Versi lama menjadi Digantikan begitu penggantinya disahkan: [penerbitan][e2e-terbit]. Kasus tanggal: [versi.test][versi-uji] | Lulus |
| F-15 | Menelusuri siapa mengubah apa | Log audit (`/admin/audit`) | Tidak ada | Audit satu transaksi dengan perubahannya (T-03); peran aplikasi hanya bisa menambah dan membaca (T-18) | Unggah, pengesahan, dan penghapusan tercatat dengan pelaku dan waktunya: [penerbitan][e2e-terbit]. Pembatalan dan penghapusan versi: [pengesahan.test][f15-batal], [versi-tulis.test][f13-tulis]. Percakapan dibuka atau dihapus Admin: [percakapan][f22-integrasi]. Gagal verifikasi sebelum indeks: [test_pipeline][ai-pipeline]. UPDATE dan DELETE ditolak basis data: [uji peran][uji-peran]. Halaman baca saja: [page.test][f15-hal] | Lulus |

## Akun dan akses

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-20 | Masuk dengan akun kampus tanpa kata sandi | Kode OTP lewat email (`/masuk`) dan daftar sesi (`/akun/sesi`) | OTP disimpan sebagai HMAC-SHA256; kuncinya diturunkan dari rahasia aplikasi | Domain dicocokkan persis; 3 percobaan per 60 detik (T-02, T-11); jeda kirim kode (T-13); sesi ada di basis data sehingga bisa dicabut | Domain lain ditolak dan percobaan keempat dijawab 429: [akses][e2e-login]. Kedua langkah di halaman masuk: [masuk][e2e-masuk]. Cookie dari sesi yang dicabut dijawab 401, dan semua halaman wajib login: [matriks akses][e2e-akses], dengan dua alamat teknis yang dikecualikan ([kebutuhan.md](kebutuhan.md) bagian 6). Kasus domain: [akun-kampus.test][f20-domain]. Skenario kriptografi: [KR-12][kr] | Lulus |
| F-21 | Hanya Admin yang bisa mengubah regulasi | Penjaga peran di halaman, Server Action, dan API | Tidak ada | Tolak secara bawaan; peran dibaca ulang dari basis data di setiap permintaan (T-06) | Setiap halaman dan endpoint yang butuh login dicoba oleh empat peminta: [matriks akses][e2e-akses]. Setiap Server Action Admin: [aksi-admin.test][f21-aksi]. Tidak ada rute tanpa penjaga: [cakupan-guard.test][f21-cakupan] | Lulus |
| F-22 | Sesi dan percakapan pribadi tidak bisa dibuka orang lain | Kepemilikan sesi dan percakapan | Tidak ada | Pemilik ikut diperiksa di dalam query; jawabannya seragam, jadi keberadaan objek tidak bocor (T-06) | Pengguna lain membuka percakapan, dan mengganti ID di permintaan hapus: [matriks akses][e2e-akses]. Mencabut sesi orang lain: [akses][e2e-login]. Di PostgreSQL: [percakapan][f22-integrasi] | Lulus |
| F-48 | Mengangkat dan menonaktifkan pengguna | Kelola pengguna | Tidak ada | Tidak ada | Tidak ada | Tidak dibuat |

## Keabsahan dokumen

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-30 | Perubahan sekecil apa pun pada berkas terdeteksi | Sidik berkas versi | SHA-256 | Ukuran masukan dibatasi (T-01) | Vektor uji FIPS dan beda satu bita: [fingerprint.test][f30-uji]. Salinan yang ditambah satu bita dinyatakan tidak cocok: [penerbitan][e2e-terbit]. Skenario kriptografi: [KR-01][kr], [KR-02][kr], [KR-14][kr] | Lulus |
| F-31 | Catatan versi tidak bisa diubah langsung di basis data tanpa ketahuan | Tag integritas versi | HMAC-SHA256 atas bentuk kanonis; kunci diturunkan dengan HKDF | Kunci di luar basis data dan repository (T-09) | Vektor uji RFC: [mac.test][f31-mac]. Data, tag, atau kunci yang salah ditolak: [verifikasi.test][f31-verif]. Berkas kunci tidak sah: [kunci.test][f31-kunci]. Skenario kriptografi: [KR-01][kr], [KR-02][kr], [KR-03][kr], [KR-04][kr], [KR-18][kr] | Lulus |
| F-32 | Pengesahan bisa dibuktikan dan tidak bisa dipalsukan | Tanda tangan saat pengesahan | Ed25519 dengan pemisah domain | Gagal tertutup bila kunci tidak siap; kunci privat hanya terbaca proses aplikasi (T-19) | Vektor uji RFC: [tanda-tangan.test][f32-ttd]. Berkas, metadata, atau kunci yang tidak cocok: [verifikasi-pengesahan.test][f32-verif]. Kunci tidak siap dijawab 503: [approval][f13-api]. Skenario kriptografi: [KR-01][kr], [KR-02][kr], [KR-05][kr], [KR-06][kr], [KR-07][kr], [KR-08][kr], [KR-19][kr] | Lulus |
| F-33 | Memastikan sebuah PDF asli dan masih berlaku | Verify file (`/admin/verifikasi`) dan perintah kelola kunci | SHA-256, HMAC-SHA256, Ed25519; keyring dengan rotasi dan pencabutan | Hanya Admin; berkas yang diperiksa tidak disimpan (T-09) | Ketiga hasil lewat halaman: [penerbitan][e2e-terbit]. Hasil tidak tertukar dengan berkas lain: [admin-formulir][e2e-formulir]. Kunci dirotasi tetap sah dan kunci dicabut ditolak: [keyring.test][f33-keyring], [verifikasi-pengesahan.test][f32-verif]. Skenario kriptografi: [KR-02][kr], [KR-07][kr], [KR-08][kr], [KR-09][kr], [KR-10][kr], [KR-11][kr], [KR-19][kr] | Lulus |
| F-34 | Versi tidak bisa disisipkan diam-diam | Rantai versi | Rantai hash | Tidak ada | Tidak ada | Tidak dibuat |
| F-35 | Dokumen tiruan tidak disangka dokumen resmi | Penanda "DATA SINTETIS" | Tidak ada | Repository hanya memuat data sintetis | Penanda dipasang pembuat PDF uji: [pdf_sintetis.py][f35-ai], [pdf.ts][f35-web] | Lulus |
| F-36 | Log agen tidak bisa diubah diam-diam | Rantai log tool | Rantai hash | Tidak ada | Tidak ada | Tidak dibuat |

## Asisten tanya-jawab

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-40 | Bertanya dengan bahasa sendiri dan tahu sumber jawabannya | Asisten (`/tanya`) | Sumbernya hanya versi yang tanda tangannya lolos verifikasi (F-44) | Kutipan dicocokkan dengan potongan yang diambil; agen hanya punya alat baca; jawaban tampil sebagai teks biasa (T-10) | Sitasi tidak sah ditolak: [test_validator][ai-validator]. Bentuk jawaban: [test_kontrak][ai-kontrak]. Gambar dan tautan tidak dirender: [JawabanAsisten.test][f40-teks]. Jawaban dan sumbernya di layar: [tanya][e2e-tanya]. Soal isi pada set evaluasi: 20 dari 20 benar dan sitasinya sah: [evaluasi][evaluasi]. Skenario kriptografi: [KR-15][kr] | Lulus |
| F-41 | Dijawab dari versi yang berlaku, bukan versi lama | Router tanggal acuan | Versi yang tanda tangannya tidak sah tidak pernah terindeks | Versi ditentukan kode, bukan model (T-10) | Tanggal dan versi: [test_router][ai-router], [test_tanggal][ai-tanggal]. Fungsi SQL yang sama dengan F-03: [test_data][ai-data]. Soal tanggal pada set evaluasi: 9 dari 10 versi tepat, dan yang satu ditanya balik: [evaluasi][evaluasi]. Skenario kriptografi: [KR-15][kr] | Lulus |
| F-42 | Asisten mengaku tidak tahu, bukan mengarang | Penolakan sebelum dan sesudah model | Tidak ada | Gagal tertutup; pesan penolakan ditulis server (T-10) | Tanpa potongan relevan tidak memanggil model: [test_router][ai-router], [test_layanan][ai-layanan]. Soal di luar cakupan pada set evaluasi: 12 dari 12 ditolak: [evaluasi][evaluasi] | Sebagian. Butir 1: 4 dari 12 ditolak tanpa memanggil model. Sisanya mirip isi dokumen, jadi baru ditolak oleh model |
| F-43 | Membaca dan menghapus percakapan lama | Riwayat di bilah sisi, `/tanya/[id]` | Tidak ada | Hanya milik sendiri (F-22); pemberitahuan bahwa Admin bisa membaca (T-06) | Daftar, isi, dan hapus lunak: [percakapan][f22-integrasi]. Membuka dan menghapus dari bilah sisi: [tanya][e2e-tanya]. Pemberitahuan: [page.test][f43-hal] | Lulus |
| F-44 | Versi baru bisa ditanyakan tanpa langkah manual | Antrean indeks dan statusnya di daftar versi | SHA-256, HMAC-SHA256, dan Ed25519 diverifikasi ulang sebelum diindeks; SHA-256 tiap potongan | Indexer punya peran basis data sendiri; peran aplikasi tidak bisa menulis potongan (T-18) | Pengesahan langsung masuk antrean dan statusnya terlihat: [penerbitan][e2e-terbit]. Verifikasi gagal berarti tidak diindeks dan tercatat: [test_pipeline][ai-pipeline]. Potongan yang hash-nya salah dibuang: [test_data][ai-data]. Peran aplikasi ditolak: [uji peran][uji-peran]. Indexer di produksi berjalan terus: [susunan compose][compose-prod]. Skenario kriptografi: [KR-13][kr], [KR-15][kr], [KR-16][kr] | Lulus |
| F-45 | Asisten tidak habis dipakai satu orang | Batas pertanyaan | Tidak ada | 3 per menit; 10 (Sivitas) atau 20 (Admin) per 24 jam; 100 per 24 jam untuk semua Sivitas; 4 langkah alat dan 6 panggilan model per giliran, masing-masing paling banyak 8.192 token keluaran (T-29) | Pertanyaan keempat ditolak dengan pesan jelas: [tanya][e2e-tanya]. Permintaan bersamaan: [percobaan-tanya][f45-integrasi]. Langkah alat dan token: [test_agen][ai-agen] | Lulus |
| F-46 | Ditanya balik saat pertanyaannya kurang jelas | Tanya balik dengan pilihan | Tidak ada | Pilihan dibatasi jumlah dan panjangnya (T-04) | Tanggal ambigu dan kabur: [test_router][ai-router]. Tombol pilihan: [tanya-balik.test][f46-tombol], [tanya][e2e-tanya]. Soal ambigu pada set evaluasi: 8 dari 10 ditanya balik: [evaluasi][evaluasi] | Lulus |
| F-47 | Admin menilai mutu jawaban, dan pengguna tahu percakapannya bisa dibaca | User chats (`/admin/percakapan`) | Tidak ada | Alasan wajib, tercatat di audit dalam satu transaksi dengan pembacaannya (T-03) | Tanpa alasan atau audit gagal berarti isi tidak terbuka: [actions.test][f47-aksi], [percakapan][f22-integrasi]. Dibuka dengan alasan, lalu disembunyikan dari Admin lewat halaman: [admin-percakapan][e2e-chat] | Lulus |

## Layanan eksternal

| ID | Kebutuhan pengguna | Fitur | Mekanisme kriptografi | Kontrol keamanan | Skenario uji | Hasil pada rilis |
|---|---|---|---|---|---|---|
| F-50 | Kode masuk sampai ke email, dan aplikasi tetap jalan bila layanan email gagal | Pengiriman email lewat Mailtrap | HTTPS | Token hanya ada di server; batas waktu; galat tanpa isi rahasia (T-22) | Permintaan, batas waktu, setiap jenis galat, dan tanpa kebocoran: [mailtrap.test][f50-kirim]. Konfigurasi salah ditolak: [konfigurasi.test][f50-konf]. Skenario kriptografi: [KR-17][kr] | Lulus |

## Kebutuhan non-fungsional

Tidak ikut hitungan 80%. Kriterianya ada di [kebutuhan.md](kebutuhan.md) bagian 5.

| ID | Kebutuhan | Bukti | Hasil pada rilis |
|---|---|---|---|
| N-01 | Aksesibilitas | Skor Lighthouse 100 di semua 40 pengukuran: [performa][performa]. Urutan fokus, Esc, dan lompat ke isi: [kerangka][e2e-kerangka] | Lulus |
| N-02 | Berfungsi di berbagai ukuran layar | Semua halaman di delapan lebar dari 320 sampai 2560 px, termasuk 640, 768, dan 1024 px, di Chromium, Firefox, dan WebKit: [tampilan][e2e-tampilan] | Lulus |
| N-03 | Keamanan aplikasi | Sepuluh kategori OWASP Top 10:2025 dipetakan ke kontrol dan buktinya, dan uji negatifnya diulang pada rilis: [keamanan][keamanan] bagian 1 dan 4 | Lulus |
| N-04 | Validasi di server | Semua masukan lewat [skema Zod][skema]. Field asing ditolak di isi API dan di kueri lima operasi baca | Sebagian. Di formulir Admin dan di kueri sembilan operasi API lain, field asing dibuang, bukan ditolak |
| N-05 | Rahasia tidak ada di repository | Pemindaian gitleaks pada seluruh riwayat Git: [keamanan][keamanan] bagian 1. Contoh konfigurasinya tanpa rahasia: [.env.example][env-web] | Lulus |
| N-06 | Privasi | Permintaan ke layanan asisten menolak field lain, jadi identitas pengguna tidak bisa ikut terkirim: [test_kontrak][ai-kontrak]. Data uji di CI sintetis | Lulus |
| N-10 | Kualitas kode | Lint, pemeriksaan tipe, uji, dan build pada setiap pull request dan setiap commit di `main`: [CI][ci] | Lulus |
| N-11 | Fitur inti tetap jalan saat asisten mati | Asisten dimatikan, halaman lain tetap terbuka dan pertanyaannya tidak hilang: [tanya][e2e-tanya] | Lulus |
| N-13 | Deployment | HTTPS, dan port aplikasi, layanan AI, serta basis data tertutup dari internet: [bukti akses][akses-produksi]. Rahasia dibaca dari berkas: [compose.vm.yaml][compose-vm]. Cadangan, migrasi, dan uji asap dalam satu perintah: [pasang.sh][pasang] | Lulus |
| N-14 | Keamanan asisten | Agen hanya punya alat baca: [test_agen][ai-agen]. Tingkat keberhasilan serangan dilaporkan per kategori, 1 dari 40 secara keseluruhan: [red team][redteam] | Lulus |
| P-01 | Performa | LCP terburuk 1,65 detik dan INP terburuk 46 ms. Median CLS 0 di semua halaman, dengan satu pencilan 0,527 dari 40 pengukuran: [performa][performa] | Lulus |

[kr]: ../EVALUASI.md
[ci]: https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml?query=branch%3Amain
[evaluasi]: evaluasi/asisten.md
[performa]: evaluasi/performa.md
[keamanan]: keamanan.md
[redteam]: ../security/ai-red-team/HASIL-run2.md
[akses-produksi]: ../security/bukti/akses-produksi-2026-12-24.txt
[compose-vm]: ../compose.vm.yaml
[pasang]: ../deploy/pasang.sh
[env-web]: ../apps/web/.env.example
[skema]: ../apps/web/lib/skema.ts
[e2e-tampilan]: ../apps/web/e2e/tampilan.spec.ts
[e2e-kerangka]: ../apps/web/e2e/kerangka.spec.ts
[uji-peran]: ../deploy/db/uji-negatif-peran.sh
[compose-prod]: ../deploy/uji/12-compose-produksi.sh
[e2e-akses]: ../apps/web/e2e/matriks-akses.spec.ts
[e2e-login]: ../apps/web/e2e/akses.spec.ts
[e2e-masuk]: ../apps/web/e2e/masuk.spec.ts
[e2e-daftar]: ../apps/web/e2e/daftar-regulasi.spec.ts
[e2e-tanya]: ../apps/web/e2e/tanya.spec.ts
[e2e-terbit]: ../apps/web/e2e/penerbitan.spec.ts
[e2e-formulir]: ../apps/web/e2e/admin-formulir.spec.ts
[e2e-chat]: ../apps/web/e2e/admin-percakapan.spec.ts
[versi-uji]: ../apps/web/lib/domain/versi.test.ts
[versions-uji]: ../apps/web/lib/data/versions.test.ts
[f01-hal]: ../apps/web/app/page.test.tsx
[f01-api]: ../apps/web/app/api/v1/categories/%5Bid%5D/regulations/route.test.ts
[f02-api]: ../apps/web/app/api/v1/regulations/%5Bslug%5D/route.test.ts
[f02-hal]: ../apps/web/app/regulasi/%5Bslug%5D/page.test.tsx
[f02-bocor]: ../apps/web/lib/api/bocor.test.ts
[f03-kasus]: ../testdata/versi-berlaku.json
[f03-uji]: ../apps/web/lib/domain/versi-berlaku.kasus.test.ts
[f04-komp]: ../apps/web/components/BandingVersi.test.tsx
[f10-api1]: ../apps/web/app/api/v1/categories/route.test.ts
[f10-api2]: ../apps/web/app/api/v1/categories/%5Bid%5D/route.test.ts
[f11-aksi]: ../apps/web/app/admin/regulasi/actions.test.ts
[f12-pdf]: ../apps/web/lib/domain/berkas-pdf.test.ts
[f13-tulis]: ../apps/web/lib/data/versi-tulis.test.ts
[f13-ubah]: ../apps/web/lib/data/changes.test.ts
[f13-api]: ../apps/web/app/api/v1/regulations/%5Bslug%5D/versions/%5BversionId%5D/approval/route.test.ts
[f15-batal]: ../apps/web/lib/data/pengesahan.test.ts
[f15-hal]: ../apps/web/app/admin/audit/page.test.tsx
[f20-domain]: ../apps/web/lib/domain/akun-kampus.test.ts
[f21-aksi]: ../apps/web/app/admin/aksi-admin.test.ts
[f21-cakupan]: ../apps/web/lib/akses/cakupan-guard.test.ts
[f22-integrasi]: ../apps/web/lib/data/percakapan.integration.test.ts
[f30-uji]: ../apps/web/lib/crypto/fingerprint.test.ts
[f31-mac]: ../apps/web/lib/crypto/mac.test.ts
[f31-verif]: ../apps/web/lib/crypto/verifikasi.test.ts
[f31-kunci]: ../apps/web/lib/crypto/kunci.test.ts
[f32-ttd]: ../apps/web/lib/crypto/tanda-tangan.test.ts
[f32-verif]: ../apps/web/lib/crypto/verifikasi-pengesahan.test.ts
[f33-keyring]: ../apps/web/lib/crypto/keyring.test.ts
[f35-ai]: ../services/ai/tests/pdf_sintetis.py
[f35-web]: ../apps/web/e2e/pdf.ts
[f40-teks]: ../apps/web/components/JawabanAsisten.test.tsx
[f43-hal]: ../apps/web/app/tanya/page.test.tsx
[f45-integrasi]: ../apps/web/lib/data/percobaan-tanya.integration.test.ts
[f46-tombol]: ../apps/web/lib/asisten/tanya-balik.test.ts
[f47-aksi]: ../apps/web/app/admin/percakapan/actions.test.ts
[f50-kirim]: ../apps/web/lib/email/mailtrap.test.ts
[f50-konf]: ../apps/web/lib/email/konfigurasi.test.ts
[ai-agen]: ../services/ai/tests/test_agen.py
[ai-data]: ../services/ai/tests/test_data.py
[ai-kontrak]: ../services/ai/tests/test_kontrak.py
[ai-layanan]: ../services/ai/tests/test_layanan.py
[ai-pipeline]: ../services/ai/tests/test_pipeline.py
[ai-router]: ../services/ai/tests/test_router.py
[ai-tanggal]: ../services/ai/tests/test_tanggal.py
[ai-validator]: ../services/ai/tests/test_validator.py
