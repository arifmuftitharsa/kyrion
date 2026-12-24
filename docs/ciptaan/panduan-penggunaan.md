# Panduan Penggunaan Kyrion

Kyrion membantu sivitas Universitas Pertamina mengetahui ketentuan kampus yang sedang berlaku. Aplikasinya dibuka lewat peramban di https://kyrion.app, tanpa memasang apa pun.

Semua gambar di panduan ini memakai **data sintetis**, termasuk contoh jawaban asisten. Isinya bukan ketentuan kampus yang sebenarnya.

| Peran | Bisa melakukan |
|---|---|
| Sivitas | Melihat regulasi dan riwayat versinya, bertanya ke asisten, dan mengatur sesi sendiri |
| Admin Akademik | Semua yang bisa dilakukan Sivitas, ditambah mengelola regulasi, memeriksa berkas, serta membaca percakapan dan log audit |

## Untuk semua pengguna

### Masuk

![Halaman masuk](panduan/masuk.png)

1. Isi email kampus (`@student.universitaspertamina.ac.id` atau `@universitaspertamina.ac.id`), lalu tekan **Kirim kode**.
2. Buka email, salin kode 8 digit, lalu tekan **Masuk**. Kodenya berlaku 5 menit.

Kyrion tidak memakai kata sandi. Akun dibuat otomatis saat pertama kali masuk.

### Melihat versi yang berlaku

![Daftar regulasi](panduan/daftar-regulasi.png)

Setiap kartu menampilkan versi yang berlaku hari ini dan tanggal mulai berlakunya. Tombol kategori di atas daftar menyaring kartunya. Tekan nama regulasi untuk melihat riwayat versinya.

![Riwayat versi](panduan/linimasa-versi.png)

| Status | Arti |
|---|---|
| Sah | Sudah disahkan. Versi yang belum berlaku diberi keterangan "Mulai berlaku" |
| Digantikan | Pernah berlaku, tetapi sudah ada versi yang lebih baru |

### Bertanya ke asisten

![Asisten menjawab dengan sumbernya](panduan/tanya.png)

1. Buka **Tanya**, tulis pertanyaannya, lalu tekan **Kirim**.
2. Baca jawabannya bersama bagian **Sumber**, yang menyebut dokumen, versi, dan bagiannya.
3. Untuk ketentuan pada waktu lain, sebutkan tanggal, semester, atau tahun akademiknya.

Jawaban asisten bisa berupa:

- **Jawaban dengan sumber**, diambil dari versi yang berlaku pada tanggal yang ditanyakan.
- **Pertanyaan balik** dengan tombol pilihan, bila waktunya kurang jelas.
- **Tidak dijawab** beserta alasannya, bila di luar regulasi kampus atau sumbernya tidak bisa dipastikan.

Batasnya 3 pertanyaan per menit. Dalam 24 jam, Sivitas bisa mengirim 10 pertanyaan dan Admin 20, dengan batas bersama 100 untuk semua Sivitas. Jangan mengetik data pribadi, karena pertanyaannya dikirim ke layanan Gemini dan percakapannya bisa dibaca Admin.

Percakapan lama ada di **Percakapan saya** pada halaman yang sama. Menghapusnya hanya menyembunyikannya dari sisi Anda.

### Mengatur sesi

Buka **Sesi** untuk melihat perangkat yang sedang masuk dengan akun Anda. Cabut sesi yang tidak dikenal; perangkat itu langsung keluar.

## Untuk Admin

### Menerbitkan versi regulasi

1. Buka **Kelola Regulasi**. Tambahkan kategori dan regulasinya bila belum ada, lalu buka daftar versinya.
2. Tekan **Tambah Versi**. Isi nomor versi, tanggal mulai berlaku, dan berkas PDF-nya (paling besar 10 MB), lalu simpan. Versi baru selalu berstatus Draf.

   ![Formulir versi baru](panduan/unggah-versi.png)

3. Bila perlu, catat butir perubahannya lewat tautan di kolom **Perubahan**.
4. Tekan **Sahkan**, periksa ringkasannya, lalu sahkan. **Pengesahan tidak bisa dibatalkan**, dan versi yang sudah sah tidak bisa diubah atau dihapus.

![Daftar versi beserta statusnya](panduan/kelola-versi.png)

Begitu disahkan, versi itu masuk antrean indeks asisten. Keterangan "Indeks" berubah dari menunggu, diproses, sampai selesai. Setelah selesai, isinya bisa ditanyakan. Bila gagal, alasannya tampil di tempat yang sama.

### Memeriksa keaslian PDF

![Hasil pemeriksaan berkas](panduan/periksa-berkas.png)

Buka **Periksa Berkas**, pilih PDF-nya, lalu tekan **Periksa berkas**. Berkasnya tidak disimpan.

| Hasil | Arti |
|---|---|
| Asli dan sah | Sama persis dengan versi yang disahkan dan masih berlaku |
| Asli tetapi digantikan | Sama persis dengan versi yang disahkan, tetapi sudah ada versi yang lebih baru |
| Tidak cocok | Berkasnya tidak dikenal atau sudah berubah, atau tanda tangannya tidak sah |

### Membaca percakapan dan log audit

Di halaman **Percakapan**, Admin harus menulis alasan sebelum membuka isi percakapan pengguna. Pembukaannya tercatat di log audit.

![Log audit](panduan/log-audit.png)

**Log audit** hanya bisa dibaca. Isinya siapa melakukan apa, kapan, dan pada objek mana.

## Bila ada masalah

| Yang terjadi | Yang bisa dilakukan |
|---|---|
| Kode tidak sampai | Periksa folder spam, lalu minta kode baru setelah 60 detik |
| Email ditolak | Pastikan memakai salah satu dari dua alamat email kampus di atas |
| "Coba lagi dalam ..." saat bertanya | Batas pertanyaan tercapai. Tunggu sesuai waktu yang ditulis |
| "Asisten sedang tidak tersedia" | Halaman lain tetap bisa dipakai. Coba bertanya lagi nanti |
| Halaman tidak ditemukan (404) | Alamatnya salah, atau halaman itu hanya untuk Admin |
