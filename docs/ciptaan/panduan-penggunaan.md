# Panduan Penggunaan Kyrion

Kyrion membantu sivitas Universitas Pertamina mengetahui ketentuan kampus yang sedang berlaku. Aplikasinya dibuka lewat peramban di https://kyrion.app, tanpa memasang apa pun, dari HP, tablet, atau laptop.

Semua gambar di panduan ini memakai **data sintetis**, termasuk contoh jawaban asisten. Isinya bukan ketentuan kampus yang sebenarnya. Nama halaman dan tombol ditulis sama dengan di aplikasinya.

| Peran | Bisa melakukan |
|---|---|
| Sivitas | Melihat regulasi dan riwayat versinya, bertanya ke asisten, dan mengatur sesi sendiri |
| Admin Akademik | Semua yang bisa dilakukan Sivitas, ditambah mengelola regulasi, memeriksa berkas, serta membaca percakapan dan log audit |

## Untuk semua pengguna

### Masuk

![Halaman masuk](panduan/masuk.png)

1. Isi email kampus (`@student.universitaspertamina.ac.id` atau `@universitaspertamina.ac.id`), lalu tekan **Send code**.
2. Buka email, salin kode 8 digit, lalu tekan **Sign in**. Kodenya berlaku 5 menit.

Kyrion tidak memakai kata sandi. Akun dibuat otomatis saat pertama kali masuk.

### Berpindah halaman

Di laptop, menunya ada di sebelah kiri. Ikon panel di samping logo melipatnya supaya isi halaman lebih lebar, dan ikon yang sama di kiri atas membukanya lagi. Pilihan ini diingat di peramban yang dipakai. Di HP, buka menunya lewat ikon tiga garis di kiri atas.

<img src="panduan/menu-hp.png" alt="Menu di HP" width="260"> <img src="panduan/tanya-hp.png" alt="Jawaban asisten di HP" width="260">

| Menu | Isinya |
|---|---|
| **New chat** | Bertanya ke asisten |
| **Regulations** | Daftar regulasi dan versi yang berlaku |
| Riwayat percakapan | Percakapan lama, dikelompokkan menurut waktu |
| Nama akun di paling bawah | **Active sessions** dan **Sign out** |

### Melihat versi yang berlaku

![Daftar regulasi](panduan/daftar-regulasi.png)

Setiap baris menampilkan versi yang berlaku hari ini dan tanggal mulai berlakunya. Cari lewat nama regulasi, atau saring menurut kategori. Tekan barisnya untuk melihat riwayat versinya.

![Riwayat versi](panduan/linimasa-versi.png)

| Status | Arti |
|---|---|
| Berlaku hari ini | Versi yang dipakai sekarang |
| Sah | Sudah disahkan, tetapi belum mulai berlaku |
| Digantikan | Pernah berlaku, tetapi sudah ada versi yang lebih baru |

### Bertanya ke asisten

![Asisten menjawab dengan sumbernya](panduan/tanya.png)

1. Tekan **New chat**, tulis pertanyaannya, lalu tekan tombol panah.
2. Baca jawabannya bersama bagian **Sumber**, yang menyebut dokumen, versi, dan bagiannya.
3. Untuk ketentuan pada waktu lain, sebutkan tanggal, semester, atau tahun akademiknya.

Jawaban asisten bisa berupa:

- **Jawaban dengan sumber**, diambil dari versi yang berlaku pada tanggal yang ditanyakan.
- **Pertanyaan balik** dengan tombol pilihan, bila waktunya kurang jelas.
- **Tidak dijawab** beserta alasannya, bila di luar regulasi kampus atau sumbernya tidak bisa dipastikan.

Batasnya 3 pertanyaan per menit. Dalam 24 jam, Sivitas bisa mengirim 10 pertanyaan dan Admin 20, dengan batas bersama 100 untuk semua Sivitas. Jangan mengetik data pribadi, karena pertanyaannya dikirim ke layanan Gemini dan percakapannya bisa dibaca Admin.

Untuk menghapus percakapan, tekan titik tiga di sampingnya lalu **Delete chat**. Percakapan itu hilang dari daftar Anda, tetapi Admin tetap bisa membacanya.

### Mengatur sesi

Tekan nama akun, lalu **Active sessions**, untuk melihat perangkat yang sedang masuk dengan akun Anda. Tekan **End session** pada sesi yang tidak dikenal; perangkat itu langsung keluar.

## Untuk Admin

### Menerbitkan versi regulasi

1. Buka **Categories** dan **Manage regulations** untuk menambahkan kategori dan regulasinya bila belum ada. Tekan nama regulasinya untuk membuka daftar versinya.
2. Tekan **New version**. Isi nomor versi, tanggal mulai berlaku, dan berkas PDF-nya (paling besar 10 MB), lalu tekan **Save draft**. Versi baru selalu berstatus Draf dan belum terlihat oleh Sivitas.

   ![Formulir versi baru](panduan/unggah-versi.png)

3. Bila perlu, catat butir perubahannya: tekan titik tiga di baris versi itu, lalu **Changes**.
4. Tekan **Sahkan** di baris versi itu, periksa ringkasannya, lalu tekan **Sahkan versi**. **Pengesahan tidak bisa dibatalkan**, dan versi yang sudah sah tidak bisa diubah atau dihapus.

   ![Halaman pengesahan versi](panduan/sahkan-versi.png)

![Daftar versi beserta statusnya](panduan/kelola-versi.png)

Begitu disahkan, versi itu masuk antrean indeks asisten. Keterangan "Indeks" berubah dari menunggu, diproses, sampai selesai. Setelah selesai, isinya bisa ditanyakan. Bila gagal, alasannya tampil di tempat yang sama.

Draf yang batal dipakai punya dua pilihan di titik tiga: **Batalkan versi** menyimpannya sebagai jejak, sedangkan **Delete** menghapusnya permanen.

### Membandingkan dua versi

Buka regulasinya di **Regulations**, lalu turun ke **Bandingkan versi** dan pilih versi lama serta versi barunya, lalu tekan **Compare**. Yang tampil adalah butir perubahan yang dicatat Admin di **Changes** beserta sumbernya, bukan hasil perbandingan otomatis. Bagian ini tidak terlihat oleh Sivitas.

### Memeriksa keaslian PDF

![Hasil pemeriksaan berkas](panduan/periksa-berkas.png)

Buka **Verify file**, pilih PDF-nya, lalu tekan **Verify**. Berkasnya tidak disimpan.

| Hasil | Arti |
|---|---|
| Asli dan sah | Sama persis dengan versi yang disahkan dan belum digantikan |
| Asli tetapi digantikan | Sama persis dengan versi yang disahkan, tetapi sudah ada versi yang lebih baru |
| Tidak cocok | Berkasnya tidak dikenal atau sudah berubah, atau tanda tangannya tidak sah |

### Membaca percakapan dan log audit

Di **User chats**, Admin harus menulis alasan sebelum membuka isi percakapan pengguna. Pembukaannya tercatat di log audit. **Hide from Admins** di titik tiga menyembunyikan sebuah percakapan dari semua Admin; pemiliknya tetap melihatnya.

![Log audit](panduan/log-audit.png)

**Audit log** hanya bisa dibaca. Isinya siapa melakukan apa, kapan, dan pada objek mana. Waktunya dalam WIB. **Details** memuat waktu sampai detik dalam WIB dan UTC, serta kode aslinya.

## Bila ada masalah

| Yang terjadi | Yang bisa dilakukan |
|---|---|
| Kode tidak sampai | Periksa folder spam. Setelah 60 detik, tekan **Resend code** dan pakai kode yang terakhir masuk |
| Email ditolak | Pastikan memakai salah satu dari dua alamat email kampus di atas |
| "Batas pertanyaan tercapai" atau "Kuota harian asisten untuk semua pengguna sudah habis" | Tunggu sesuai waktu yang ditulis di pesannya |
| "Asisten sedang tidak tersedia" | Halaman lain tetap bisa dipakai. Coba bertanya lagi nanti |
| "Server tidak menjawab" saat menyimpan | Isiannya tidak hilang. Periksa koneksi, lalu simpan lagi |
| Halaman tidak ditemukan | Alamatnya salah, atau halaman itu hanya untuk Admin |
