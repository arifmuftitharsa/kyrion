# Changelog

Satu produk dirilis untuk tiga mata kuliah. Tag PAW memakai `v0.x`, Kriptografi `krip-0.x`, dan Keamanan Komputasi dan Siber `sec-0.x`. Rilis akhir bersama adalah `v1.0`.

## v1.0 (Desember 2026)

### Ditambahkan
- Endpoint `/api/health` untuk memeriksa aplikasi dan basis data (Praktikum Modul 13), juga di spesifikasi API.
- Image web memakai keluaran standalone Next.js (Praktikum Modul 13).
- Asisten tanya-jawab yang menjawab dari versi regulasi yang berlaku, dengan sitasi dokumen, versi, dan bagiannya (F-40, F-41, #38).
- Penolakan bila tidak ada dasar di dokumen, dan tanya balik untuk pertanyaan ambigu (F-42, F-46).
- Indexer dokumen dengan verifikasi sidik, tag integritas, dan tanda tangan sebelum mengindeks (F-44, #33).
- Skema pgvector, percakapan, potongan dokumen, antrean indeks, dan peran basis data terpisah (#32).
- Riwayat percakapan milik sendiri, pembacaan percakapan oleh Admin dengan alasan wajib, dan halaman log audit (F-43, F-47, F-15, #38).
- Deployment publik di https://kyrion.app dengan Nginx dan Let's Encrypt (#49), serta pengiriman email produksi (#48).
- CI untuk aplikasi web (#30) dan layanan AI (#39), serta uji Playwright (#40).
- Status indeks asisten di daftar versi (F-44).
- Uji integrasi PostgreSQL, uji peramban, dan uji peran basis data di CI, termasuk matriks akses untuk setiap halaman dan endpoint, serta tata letak di Firefox dan WebKit.
- Kebutuhan dan kriteria penerimaan (#29), matriks keterlacakan, protokol evaluasi, dan runner evaluasi (#59, #60).
- Hasil evaluasi: asisten dengan 60 soal dalam dua putaran, performa, dan uji keamanan pada rilis, serta daftar perbaikannya.
- Spesifikasi API versi 1.0.0 dengan alamat produksi dan lisensi.
- Pemasangan rilis di server dengan satu perintah: cadangan, image, migrasi, uji asap, dan kembali ke image sebelumnya bila gagal.
- Panduan penggunaan bergambar dan berkas pencatatan ciptaan.
- Pencarian regulasi menurut nama, dan gambar letak hari ini di antara masa berlaku versi-versinya.
- Riwayat percakapan di bilah sisi semua halaman, dikelompokkan menurut waktu.
- Bilah sisi bisa dilipat di layar lebar, dan pilihannya diingat di peramban.
- Pencatatan Web Vitals pengunjung ke log server lewat `POST /api/v1/vitals` (Praktikum Modul 14). Metrik yang tidak sah dijawab 422, seperti rute lain.
- Evaluasi kriptografi dengan satu perintah, `npm run uji:kripto`: 16 skenario, termasuk sapuan setiap bit PDF, tag, dan tanda tangan ([EVALUASI.md](EVALUASI.md)).
- Tabel semua mekanisme kriptografi beserta standarnya, dan keputusan penyimpanan kode masuk (K-13, [KEPUTUSAN.md](KEPUTUSAN.md) bagian 12).

### Diubah
- Halaman audit dikirim bertahap (streaming) dan mendapat indeks urutan waktu, serta dialog hapus percakapan dimuat saat dibuka (Praktikum Modul 14).
- Petunjuk waktu seperti "semester ganjil" dan "2023/2024" dipahami asisten, dan beberapa regulasi sekaligus dibedakan namanya (#58).
- Kerangka aplikasi baru: bilah sisi di layar lebar, laci di HP, serta satu set warna, ikon, dan ukuran tombol. Nama menu memakai bahasa Inggris.
- Halaman masuk, daftar regulasi, dan detail regulasi memakai tampilan baru. Daftar berupa satu baris per regulasi, bukan kartu.
- Layar asisten memakai tampilan baru: kotak tulis di bawah, sumber dalam satu kotak, dan contoh pertanyaan yang bisa diklik.
- Halaman Admin memakai tampilan baru: tabel yang bertumpuk di HP, pilihan tiap baris di menu titik tiga, dan log audit per hari dalam WIB.
- Logo Kyrion dipakai di header, ikon tab, dan README, menggantikan teks polos dan ikon bawaan Next.js.
- Pesan penolakan memuat contoh pertanyaan, dan ambang kemiripan dikalibrasi dari 0,60 menjadi 0,40 (#56).
- Tanda tangan ulang sesudah pencabutan kunci tidak dibuat di v1.0 dan dicatat sebagai keterbatasan.

### Diperbaiki
- Rincian log audit menulis waktu dalam WIB dan UTC dengan format yang sama. Sebelumnya hanya UTC, sehingga tampak berbeda 7 jam dari jam di barisnya.
- Isian dan PDF yang sudah dipilih tidak hilang lagi saat formulir Admin ditolak atau koneksi putus.
- Hasil Verify file tidak lagi tampil untuk berkas lain yang baru dipilih.
- Halaman gangguan juga tampil saat basis data mati; sebelumnya yang muncul halaman galat bawaan Next.js.
- Percakapan baru langsung masuk riwayat, dan menghapus percakapan yang sedang dibuka kembali ke New chat. Sebelumnya keduanya butuh muat ulang.
- Tabel dan rumus berupa gambar di PDF kini terbaca, begitu juga tabel jadwal kalender (#54, #55).
- Sapaan dikenali tanpa memanggil model, dan giliran yang ditolak tidak ikut terkirim sebagai riwayat (#57).
- Kutipan yang hanya berbeda spasi atau pergantian baris tidak lagi ditolak (#58).
- Versi yang disahkan di produksi langsung diindeks (F-44). Sebelumnya menunggu indexer dijalankan manual.
- Uji pemulihan cadangan memakai image basis data yang sama dengan server. Sebelumnya uji itu gagal sejak pgvector dipakai.
- "2 tahun sebelumnya" tidak lagi dibaca asisten sebagai waktu lampau, sedangkan "waktu saya baru masuk" kini ditanya balik tanggalnya.

### Keamanan
- OTP login menjadi 8 digit (#51).
- Formulir masuk memakai POST, sehingga email tidak tertulis di alamat halaman bila terkirim sebelum JavaScript siap.
- Batas pertanyaan per pengguna dan batas gabungan harian (F-45, #52).
- Akses keluar container dibatasi, termasuk ke metadata cloud (#50, #53).
- Keluaran model asisten dibatasi per panggilan (F-45), dan HSTS dinaikkan menjadi satu tahun.
- Risiko dinilai ulang sesudah web, kriptografi, asisten, dan server digabung. Red team asisten dan audit paket Python diulang pada rilis.
- Log aplikasi dan Nginx di produksi dibatasi 100 MB per container, dan kedua alamat tanpa login ikut matriks akses serta uji di produksi.
- Pembaruan dependensi: cross-spawn (#35), vite (#37), dan mysql2 (#47).

## v0.3, krip-0.3, sec-0.3 (26 November 2026)

- **PAW:** API baca dan pengesahan `/api/v1` dengan OpenAPI, login OTP email kampus (Better Auth), peran Sivitas dan Admin, kepemilikan sesi, serta pemetaan OWASP Top 10:2025.
- **Kriptografi:** tanda tangan Ed25519 saat pengesahan (F-32) dan pemeriksaan berkas beserta siklus hidup kunci (F-33).
- **KKS:** keamanan jaringan dan data, deteksi, dan respons insiden.

## krip-0.2, sec-0.2 (1 November 2026)

- **Kriptografi:** integritas catatan versi dengan HMAC-SHA256 (F-31).
- **KKS:** kontrol akses dan system hardening.

## v0.2 (25 Oktober 2026)

- PostgreSQL dan Prisma, CRUD regulasi, kategori, versi, dan perubahan, unggah PDF, perbandingan versi, serta validasi Zod di server.

## v0.1, krip-0.1 (13 Oktober 2026), sec-0.1 (14 Oktober 2026)

- **PAW:** antarmuka tiga halaman dengan data sintetis.
- **Kriptografi:** sidik berkas SHA-256 (F-30).
- **KKS:** threat model dan register risiko.
