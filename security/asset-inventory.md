# Inventaris Aset

> Keadaan terbaru ada di [Pembaruan v1.0](#pembaruan-v10). Bagian sebelumnya adalah catatan pada tanggal penulisannya.

Daftar aset sistem beserta klasifikasi C/I/A, status, dan penggunaan kriptografi.

Skala C/I/A: Rendah / Sedang / Tinggi
Status: Berjalan / Berjalan (mock) / Rancangan

| ID | Aset | Jenis | Lokasi | Pemilik | C | I | A | Status | Kripto | Alasan C/I/A |
|----|------|-------|--------|---------|---|---|---|--------|--------|--------------|
| A-01 | Kode sumber Kyrion (repositori publik) | Software | GitHub repo publik arifmuftitharsa/kyrion | Arif | Rendah | Tinggi | Sedang | Berjalan | – | Reponya memang publik, tetapi perubahan kode yang disusupi diam-diam bisa langsung merusak keamanan seluruh aplikasi. |
| A-02 | Modul kalkulasi sidik berkas SHA-256 (F-30) | Software / Kriptografi | apps/web/lib/crypto/fingerprint.ts | Arif | Rendah | Tinggi | Tinggi | Berjalan | ✔ (SHA-256 & timingSafeEqual) | Modul logika verifikasi berada di repositori publik, tetapi jika fungsinya diutak-atik atau rusak, sistem kehilangan kemampuan mendeteksi perubahan berkas. |
| A-03 | Penyimpanan berkas PDF regulasi | Data / Penyimpanan | Rencana: penyimpanan berkas server | Arif | Rendah | Tinggi | Sedang | Rancangan | ✔ (sidik berkas SHA-256 / F-30) | Isi regulasi adalah dokumen publik, namun integritasnya krusial agar pengguna tidak mengunduh aturan yang telah diubah diam-diam. |
| A-04 | Metadata regulasi dan status versi aktif | Data | apps/web/lib/data/regulations.ts | Arif | Rendah | Tinggi | Tinggi | Berjalan (mock) | ✔ (rencana, dikoordinasikan dengan Kripto T2) | Metadata bersifat terbuka, tetapi jika status versi aktif dipalsukan, pengguna memverifikasi kepatuhan terhadap aturan yang keliru atau usang. |
| A-05 | Riwayat status versi dan log audit perubahan | Data | Rencana: tabel audit log di basis data | Arif | Sedang | Tinggi | Sedang | Rancangan | ✔ (rencana, dikoordinasikan dengan Kripto T2) | Memuat identitas admin dan jejak waktu aktivitas internal yang sensitif jika terekspos, serta integritasnya harus mutlak agar riwayat perubahan tidak bisa dimanipulasi atau dihapus. |
| A-06 | Formulir verifikasi publik dan validasi sisi klien | Komponen aplikasi | apps/web/app/verifikasi/page.tsx, apps/web/components/VerifyForm.tsx, apps/web/lib/validation/verify-form.ts | Arif | Rendah | Sedang | Tinggi | Berjalan | – | Formulir publik ini menjadi pintu masuk utama interaksi pengguna, sehingga jika halamannya tidak bisa diakses, fungsi verifikasi langsung terhenti di sisi pengguna. |
| A-07 | Server Actions dan endpoint pemrosesan server | Komponen aplikasi | Rencana: Server Actions / route handler server (apps/web/) | Arif | Rendah | Tinggi | Tinggi | Rancangan | – | Titik eksekusi logika di server yang berbahaya jika validasi dan kontrol aksesnya dilewati penyerang untuk menyuntikkan data tidak sah. |
| A-08 | Basis data utama penyimpan relasi dan metadata | Infrastruktur | Rencana: server basis data utama | Arif | Sedang | Tinggi | Tinggi | Rancangan | ✔ (rencana, dikoordinasikan dengan Kripto T2) | Basis data memegang kebenaran tunggal relasi sistem; jika integritasnya dirusak atau layanannya padam, seluruh katalog dan verifikasi Kyrion lumpuh. |
| A-09 | Kredensial login admin dan token sesi | Kredensial / Rahasia | Rencana: tabel kredensial di basis data dan mekanisme sesi mengikuti PRD | Arif | Tinggi | Tinggi | Sedang | Rancangan | ✔ (rencana, dikoordinasikan dengan Kripto T2) | Kebocoran kredensial admin memungkinkan penyerang mengambil alih sistem dan mengubah regulasi secara bebas. |
| A-10 | Kunci rahasia lingkungan (.env) dan API key AI | Kredensial / Rahasia | Rencana: berkas .env.local di server/lokal (diabaikan oleh .gitignore) | Arif | Tinggi | Tinggi | Sedang | Rancangan | – | Kunci lingkungan dan API key AI harus dirahasiakan agar tidak disalahgunakan untuk menguras kuota layanan luar atau membobol konfigurasi sistem. |
| A-11 | Layanan LLM / AI eksternal | Layanan luar | Rencana: endpoint API penyedia AI eksternal | Penyedia layanan AI eksternal (tanggung jawab integrasi: Arif) | Sedang | Sedang | Rendah | Rancangan | – | Teks pertanyaan atau dokumen yang dikirim ke pihak ketiga berisiko terekspos, dan jika respons LLM termanipulasi (prompt injection), pengguna mendapat penjelasan hukum yang keliru meski verifikasi inti tetap jalan. |
| A-12 | Dependensi pihak ketiga (paket npm / node_modules) | Rantai pasok | package.json, package-lock.json, node_modules | Pembuat/maintainer masing-masing paket (tanggung jawab audit: Arif) | Rendah | Tinggi | Sedang | Berjalan | ✔ (integritas SHA-512 di package-lock.json) | Kodenya sendiri bersifat open-source publik, namun integritasnya krusial karena paket yang disusupi akan dieksekusi langsung di lingkungan aplikasi. |
| A-13 | VM staging Kyrion (Ubuntu Server 24.04 LTS di VirtualBox, menjalankan Docker) | Infrastruktur | Laptop Arif (VirtualBox), alamat host-only 192.168.56.101 | Arif | Sedang | Tinggi | Sedang | Berjalan | ✔ (SSH dengan kunci publik) | VM menjalankan container aplikasi dan basis data, sehingga pengambilalihan VM membuka akses ke semua aset di dalamnya (integritas Tinggi); datanya sintetis sehingga kerahasiaan dan ketersediaan Sedang. |
| A-14 | Kunci privat SSH untuk akses ke VM (kyrion_staging) | Kredensial / Rahasia | Laptop Arif, folder .ssh milik pengguna | Arif | Tinggi | Tinggi | Sedang | Berjalan | ✔ (kunci asimetris dengan passphrase) | Satu-satunya jalan masuk ke VM; jika bocor penyerang dapat login sebagai akun arif, dan passphrase hanya memperlambat penyalahgunaannya. |
| A-15 | Image container kyrion-web:hardened dan kyrion-web:tools | Software / Rantai pasok | Docker daemon di VM; definisi di apps/web/Dockerfile | Arif | Rendah | Tinggi | Sedang | Berjalan | ✔ (digest image dasar di-pin) | Kodenya publik, tetapi image yang disusupi atau berisi paket rentan dieksekusi langsung di server, sehingga integritasnya krusial. |
| A-16 | Berkas kunci induk HMAC (kyrion_master_key) | Kredensial / Rahasia | VM: /srv/kyrion/secrets/kyrion_master_key, dipasang ke container app sebagai secret hanya-baca | Arif | Tinggi | Tinggi | Sedang | Berjalan | ✔ (kunci HMAC dari Kriptografi) | Kunci yang bocor memungkinkan pemalsuan sidik berbasis HMAC (T-09), sehingga berkas ini tidak boleh masuk repositori maupun image. |

## Pembaruan sec-0.2

Baris A-01 sampai A-12 di atas tidak diubah (menggambarkan kondisi sec-0.1). Perubahan sejak itu:

- A-03 (penyimpanan berkas PDF regulasi): kini berjalan di VM sebagai volume Docker kyrion-storage yang dapat ditulis container app (UID 10001).
- A-08 (basis data utama): kini PostgreSQL 18.6 di container kyrion-vm-db-1 dengan volume kyrion-pgdata, tanpa port ke host, pada jaringan backend internal.
- A-09 (kredensial admin dan token sesi): kata sandi disimpan sebagai hash scrypt (bukti: security/bukti/hash-kata-sandi.txt); sesi disimpan di memori proses aplikasi sehingga hilang saat restart (bukti: security/bukti/access-admin-restart.txt).
- A-10 (kunci rahasia lingkungan): di VM, nilai konfigurasi rahasia disimpan di /srv/kyrion/env/ dan /srv/kyrion/secrets/, di luar repositori dan di luar image.

## Pembaruan sec-0.3

Baris A-01 sampai A-16 di atas tidak diubah. Kondisi per 21 Nov 2026 (rilis v0.3, merge main 16acfdb). Bukti keadaan VM: security/bukti/v0.3-deploy-vm.txt. Aset baru berstatus Rancangan sampai kontrolnya terpasang; status diperbarui lagi di akhir sec-0.3. Kolom Kripto pada aset baru memakai "Ya (...)" atau "Tidak".

### Perubahan pada aset lama

- A-04 (metadata regulasi dan status versi): kini berupa tabel versions di PostgreSQL, dengan integrity_tag (HMAC) dan tanda tangan Ed25519 pada versi Sah. Status Berjalan.
- A-05 (riwayat dan log audit): tabel audit_logs berjalan dan mencatat empat aksi (UNGGAH_BERKAS, PENGESAHAN, PEMBATALAN, PENGHAPUSAN) dalam transaksi yang sama dengan perubahannya. Login gagal, pembuatan akun, dan penolakan pengesahan tidak tercatat (lihat T-21 di threat-model.md).
- A-07 (Server Actions dan endpoint server): kini berjalan di container app; akses admin ditegakkan lewat wajibAdmin dan jagaRoute.
- A-09 (kredensial login admin dan token sesi): tidak ada kata sandi sejak v0.3 (kolom users.password_hash dihapus). Kredensial kini kode OTP (disimpan sebagai hash di tabel verifications) dan sesi di tabel sessions (berlaku 7 hari). Keterangan hash scrypt pada pembaruan sec-0.2 tidak berlaku lagi sejak v0.3.
- A-10 (kunci rahasia lingkungan): di VM, nilai konfigurasi rahasia ada di /srv/kyrion/env/kyrion.env (izin 0600) dan masuk ke container lewat environment compose. Ini kondisi awal sec-0.3 yang diubah pada tahap kontrol (lihat R-11 di risk-register.md).
- A-13 (VM staging): belum ada firewall host (UFW nonaktif) pada kondisi awal sec-0.3.
- A-15 (image container): kyrion-web:hardened (4dfad4f15693) dan kyrion-web:tools (d406c2879e62) dibangun ulang untuk v0.3; tag cadangan v0.2-hardened dan v0.2-tools.

### Aset baru

| ID | Aset | Jenis | Lokasi | Pemilik | C | I | A | Status | Kripto | Alasan C/I/A |
|----|------|-------|--------|---------|---|---|---|--------|--------|--------------|
| A-17 | Kunci penandatangan Ed25519 dan keyring (kunci-1.pem, keyring.json) | Kredensial / Rahasia | VM: /srv/kyrion/keys/ (folder 0700, berkas 0600, pemilik UID 10001), dipasang ke container app sebagai /keys hanya-baca | Arif | Tinggi | Tinggi | Sedang | Berjalan | Ya (Ed25519 lewat node:crypto; kunci publik di tabel signing_keys dan keyring) | Kunci privat yang bocor memungkinkan pemalsuan tanda tangan pengesahan (T-19), sehingga kerahasiaan dan integritas Tinggi. Kehilangan kunci hanya menghentikan pengesahan baru sampai rotasi karena kunci publik tetap ada untuk verifikasi, sehingga ketersediaan Sedang. Tidak pernah masuk repositori atau image. |
| A-18 | Akun pengguna, kode OTP, dan sesi login (tabel users, verifications, sessions, accounts) | Data / Kredensial | Tabel di container db (PostgreSQL, volume kyrion-pgdata) | Arif | Sedang | Tinggi | Sedang | Berjalan | Ya (OTP disimpan sebagai hash; token sesi unik) | Memuat email kampus (data pribadi) dan, pada sessions, ip_address dan user_agent. Integritas Tinggi karena kolom role dan is_active menentukan akses Admin, dan sesi yang dibajak memberi akses atas nama pengguna. Data uji sintetis sehingga ketersediaan Sedang. |
| A-19 | Log operasional (log akses Nginx, stdout aplikasi, log UFW dan kernel) | Data / Log | Saat ini: stdout container app (docker logs). Rencana: log akses Nginx dan log UFW di VM | Arif | Sedang | Tinggi | Sedang | Berjalan (stdout app); Rancangan (Nginx, UFW) | Tidak | Log Nginx akan memuat IP klien dan jalur yang diakses, sedangkan stdout aplikasi memuat nama galat dan sebagian objek galat (T-22). Integritas Tinggi karena menjadi dasar deteksi dan forensik (T-21). Ketersediaan Sedang. |
| A-20 | Cadangan (dump PostgreSQL, arsip volume kyrion-storage, kunci A-16 dan A-17) | Data / Cadangan | Rencana: terenkripsi age, salinan lokal dan salinan di luar VM. Kondisi awal: belum ada backup terjadwal; hanya dump pra-migrasi di ~/kyrion-pra-sec-0.3.dump (izin 0600, tidak terenkripsi) | Arif | Tinggi | Tinggi | Tinggi | Rancangan | Ya (rencana: enkripsi age) | Menggabungkan semua data dan kunci, sehingga cadangan yang bocor berarti semuanya bocor (T-26). Cadangan yang rusak membuat pemulihan gagal. Ketersediaan Tinggi karena satu-satunya jalan pulih bila volume atau VM hilang (T-20). |
| A-21 | Konfigurasi firewall host dan reverse proxy (UFW, aturan DOCKER-USER, konfigurasi Nginx) | Konfigurasi | Rencana: VM kyrion-staging; salinan berkas di security/config/ | Arif | Rendah | Tinggi | Tinggi | Rancangan | Tidak | Isinya tidak rahasia dan masuk repositori, tetapi salah konfigurasi langsung membuka layanan internal atau memutus akses (T-23, T-12). |
| A-22 | Layanan email Mailtrap Email Sandbox (pengirim OTP) | Layanan luar | Penyedia eksternal (API Mailtrap); token di /srv/kyrion/env/kyrion.env | Penyedia layanan email (tanggung jawab integrasi: Arif) | Sedang | Sedang | Tinggi | Berjalan | Tidak | OTP dan alamat sivitas lewat pihak ketiga. Sandbox menangkap semua surat sehingga kepemilikan alamat tidak terbukti (PRD bagian 14, T-14). Ketersediaan Tinggi karena login semua pengguna bergantung pada pengiriman OTP dan kuota paket gratis kecil (T-13). |
| A-23 | Sertifikat TLS server, kunci privat server, dan CA lokal kyrion.test | Kredensial / Rahasia | Rencana: kunci privat server di VM di luar repositori dan image; CA lokal di laptop | Arif | Tinggi | Tinggi | Sedang | Rancangan | Ya (TLS 1.2 dan 1.3) | Kunci privat server yang bocor memungkinkan penyamaran server dan penyadapan (T-15), dan sertifikat yang dipalsukan merusak kepercayaan klien. Ketersediaan Sedang karena sertifikat dapat diterbitkan ulang. |
| A-24 | Stack log terpusat (Grafana Alloy, Loki, Grafana) beserta kredensial dan data log tersimpan | Infrastruktur / Data | Rencana: container di VM kyrion-staging dengan volume untuk data Loki | Arif | Sedang | Tinggi | Sedang | Rancangan | Tidak | Menyimpan salinan log sehingga ikut memuat IP dan jalur. Integritas Tinggi karena menjadi dasar peringatan. Loki tidak memakai autentikasi secara bawaan dan Alloy butuh akses ke log container (T-25). |

## Pembaruan v1.0

Baris sebelumnya tidak diubah. Kondisi 25 Desember 2026, kandidat rilis v1.0 (`45eec74`).

### Perubahan pada aset lama

- A-10 (kunci rahasia lingkungan dan API key AI): kunci Gemini kini dipakai di produksi. Bertambah token layanan asisten dan URL peran basis data `kyrion_agent` dan `kyrion_indexer`. Semuanya berkas secret di luar repository dan image. Kunci Gemini tidak ada di staging.
- A-11 (layanan AI eksternal): berjalan di produksi, yaitu Google Gemini API. Data yang dikirim ada di `dfd.md`, DF-38.
- A-16 (kunci induk HMAC): di produksi dibaca dua proses, yaitu aplikasi web dan pengindeks yang berjalan terus. Kunci privat tanda tangan (A-17) tetap hanya di aplikasi web; pengindeks hanya menerima `keyring.json`.
- A-19 (log operasional): di produksi paling banyak 100 MB per container untuk Nginx dan aplikasi, lalu yang terlama terhapus (`../compose.prod.yaml`). Tidak ada log terpusat di produksi. Galat yang ditangkap kode aplikasi hanya dicatat nama kelas dan kodenya (T-22).
- A-20 (cadangan): dijadwalkan harian di staging dan produksi, terenkripsi `age`.
- A-22 (Mailtrap): di produksi mengirim email sungguhan. Sandbox hanya di staging.
- A-23 (TLS): di produksi memakai sertifikat Let's Encrypt. CA lokal hanya untuk `kyrion.test`.

### Aset baru

| ID | Aset | Jenis | Lokasi | Pemilik | C | I | A | Status | Kripto | Alasan C/I/A |
|----|------|-------|--------|---------|---|---|---|--------|--------|--------------|
| A-25 | Layanan asisten dan pengindeks (image kyrion-ai:hardened) | Software | Server produksi; di staging image-nya hanya dibangun dan dipindai | Arif | Rendah | Tinggi | Sedang | Berjalan (produksi) | Ya (verifikasi HMAC dan Ed25519 sebelum mengindeks) | Kodenya publik. Layanan yang dikuasai penyerang dapat menyesatkan pengguna, dan pengindeks membaca A-16. Inti aplikasi tetap jalan bila layanan ini mati. Rahasianya dicatat di A-10 dan A-16. |
| A-26 | Percakapan asisten (tabel conversations dan messages) | Data | PostgreSQL produksi | Arif | Tinggi | Sedang | Rendah | Berjalan (produksi); kosong di staging | Tidak (terlindung hak peran basis data dan enkripsi disk) | Teks bebas pengguna dapat memuat data pribadi; hanya pemilik dan Admin dengan alasan yang diaudit yang membacanya lewat aplikasi. |
| A-27 | Server produksi kyrion.app (VM di Oracle Cloud, menjalankan Docker) | Infrastruktur | Oracle Cloud; alamat IP dan nama host sengaja tidak ditulis | Arif | Tinggi | Tinggi | Tinggi | Berjalan | Ya (TLS Let's Encrypt; disk dienkripsi penyedia) | Satu-satunya tempat akun, percakapan, dan kunci produksi yang hidup. Penyedia boleh menarik server gratis yang dianggap menganggur (`../docs/keamanan.md` bagian 6 nomor 15). |
| A-28 | Dokumen kampus asli (tujuh PDF) | Data | Penyimpanan PDF server produksi dan cadangannya; tidak ada di repository | Universitas Pertamina; dipakai dengan izin (`../ATTRIBUTION.md`) | Sedang | Tinggi | Sedang | Berjalan (produksi) | Ya (SHA-256, HMAC, dan Ed25519) | PDF hanya boleh dibuka Admin dan tidak disertakan di repository; dokumen yang diubah diam-diam menyesatkan pembacanya. |
