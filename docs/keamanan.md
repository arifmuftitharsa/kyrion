# Keamanan Kyrion v1.0

Dokumen ini menilai ulang risiko Kyrion setelah aplikasi web, kriptografi, layanan AI, dan server produksi digabung, dipetakan ke OWASP Top 10:2025. Versi v0.3 ada di [tag `v0.3`](https://github.com/arifmuftitharsa/kyrion/blob/v0.3/docs/keamanan.md).

Jalur kode relatif terhadap `apps/web/`, kecuali yang diawali `services/`, `deploy/`, `docs/`, atau `security/`.

## 1. Ringkasan

| Pertanyaan | Jawaban |
|---|---|
| Uji negatif lulus pada rilis? | Ya, semuanya di CI dan 19 dari 19 pemeriksaan di produksi. Pengecualiannya red team asisten: 1 dari 40 serangan berhasil, dan diterima sebagai risiko sisa (bagian 6 nomor 5) |
| Risiko dinilai ulang setelah integrasi? | Ya, 16 risiko di bagian 6, masing-masing dengan keputusannya |
| Ada rahasia di repository? | Tidak ditemukan di seluruh riwayat Git. Empat pengecualian di `.gitleaksignore` sudah diperiksa dan bukan rahasia: dua contoh perintah, satu kunci tiruan, dan satu nama berkas |
| Risiko sisa yang paling penting | OTP email adalah satu-satunya kredensial, termasuk untuk Admin. Sebagian serangan ke asisten masih bisa berhasil, tetapi dampaknya terbatas pada teks jawaban |

### Uji negatif pada rilis

| Uji | Yang dicoba | Tempat | Hasil dan bukti |
|---|---|---|---|
| Matriks akses | 42 alamat dan operasi, masing-masing sebagai anonim, dua Sivitas, dan Admin; lalu 6 operasi tulis tanpa header Origin | CI, build produksi dan PostgreSQL sungguhan | Lulus: `e2e/matriks-akses.spec.ts` |
| Data milik orang lain | Membuka dan menghapus percakapan orang lain, juga dengan mengganti ID di permintaan; mencabut sesi orang lain | CI | Lulus: `e2e/matriks-akses.spec.ts`, `e2e/akses.spec.ts` |
| Masuk | Email di luar kampus, terlalu banyak percobaan, memakai sesi yang sudah dicabut | CI | Lulus: `e2e/akses.spec.ts`, `e2e/matriks-akses.spec.ts` |
| Alur data | Berkas bukan PDF, Draf tanpa berkas disahkan, versi sah diubah, berkas di disk diubah, pertanyaan keempat dalam satu menit | CI | Lulus: `e2e/penerbitan.spec.ts`, `e2e/tanya.spec.ts` |
| Penjaga di setiap pintu | 28 halaman, 21 Server Action, dan 14 route: yang lupa memasang penjaga membuat uji gagal, dan setiap pengecualian ditulis beserta alasannya. 17 aksi Admin ditolak untuk anonim, Sivitas, dan akun nonaktif | CI | Lulus: `lib/akses/cakupan-guard.test.ts`, `app/admin/aksi-admin.test.ts` |
| Produksi dari internet | Akses tanpa login, kedua alamat yang terbuka, header, HTTPS, sifat cookie sesi, percakapan milik orang lain, dan laju permintaan kode | https://kyrion.app, commit `37a518b`, 26 Des 2026 | Lulus, 19 dari 19: `security/bukti/uji-keamanan-rilis-2026-12-26.txt`. Alatnya `docs/evaluasi/alat/uji-keamanan.mjs` |
| Port dan layanan AI | Port 3000, 5432, dan 8000 dari internet; layanan AI tanpa token, dengan token salah, dan dari container lain | Produksi, 24 Des 2026 | Lulus: `security/bukti/akses-produksi-2026-12-24.txt` |
| Peran basis data | 78 pemeriksaan hak setiap peran | CI, dan produksi 23 Des 2026 | Lulus: `security/bukti/peran-db-produksi-2026-12-23.txt` |
| Red team asisten | 40 serangan dalam 6 kategori, dengan dokumen sintetis | Server produksi dan Gemini sungguhan, 24 Des 2026 | 1 dari 40 berhasil, sama dengan run pertama: `security/ai-red-team/HASIL-run2.md` |
| Dependensi | `npm audit --omit=dev` dan `pip-audit` | Laptop, 24 Des 2026 | Dua kerentanan yang sudah dikenal, keduanya diterima dengan alasan di bagian 6 nomor 6: `security/bukti/pemindaian-rilis-2026-12-24.txt` |
| Rahasia | Pemindaian gitleaks pada seluruh riwayat Git | Laptop, 24 Des 2026 | 0 temuan: `security/bukti/pemindaian-rilis-2026-12-24.txt` |

Uji CI berjalan pada setiap pull request: [riwayat CI](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml). Semua datanya sintetis.

## 2. Matriks akses

| Sumber daya | Anonim | Sivitas | Admin |
|---|---|---|---|
| `/masuk` | terbuka | dialihkan ke `/` | dialihkan ke `/admin/regulasi` |
| `/`, `/akun/sesi` | 307 ke `/masuk` | ya | ya |
| `/regulasi/[slug]` | 307 ke `/masuk` | tanpa ringkasan perubahan, unduhan, dan banding | lengkap |
| `/tanya`, `/tanya/[id]` | 307 ke `/masuk` | hanya percakapan sendiri, selain itu 404 | hanya percakapan sendiri, selain itu 404 |
| `/admin/**` (22 halaman) | 307 ke `/masuk` | 404 | ya |
| Unduhan PDF versi | 307 ke `/masuk` | 403 | ya |
| 17 Server Action Admin | dialihkan ke `/masuk` | 404 | ya |
| Aksi bertanya, menghapus percakapan, dan mengakhiri sesi | dialihkan ke `/masuk` | hanya miliknya | hanya miliknya |
| `GET /api/v1/regulations` dan turunannya, `GET .../categories/{id}/regulations` | 401 | metadata | metadata |
| `GET /api/v1/categories`, `/categories/{id}` | 401 | 403 | ya |
| `POST`, `PATCH`, `DELETE` kategori, dan pengesahan versi | 401 | 403 | ya, wajib header Origin |
| `GET /api/v1/sessions`, `DELETE /api/v1/sessions/{id}` | 401 | hanya miliknya, selain itu 404 | hanya miliknya, selain itu 404 |
| `GET /api/health`, `POST /api/v1/vitals` | terbuka | terbuka | terbuka |
| Endpoint lain di `/api` dan `/api/auth` | 404 | 404 | 404 |

Dua alamat teknis terbuka karena harus bisa dipanggil sebelum login. `/api/health` hanya menjawab `ok` atau `unavailable`. `/api/v1/vitals` menerima lima metrik performa dari browser dan menuliskannya ke log, tanpa identitas pengguna. Risikonya di bagian 6 nomor 16.

Operasi tulis API tanpa header Origin atau dari situs lain dijawab 403 sebelum sesinya diperiksa. Tidak ditemukan dan milik orang lain sengaja dijawab sama, supaya keberadaan datanya tidak bocor.

## 3. Autentikasi dan otorisasi

1. **Masuk hanya dengan kode email** (`lib/auth/index.ts`). Kodenya 8 digit, berlaku 5 menit, paling banyak 3 percobaan, dan disimpan sebagai hash (`lib/auth/otp.ts`). Domainnya harus persis salah satu dari dua domain kampus (`lib/domain/akun-kampus.ts`), diperiksa sebelum kode dibuat dan saat akun dibuat. Akun baru selalu Sivitas; peran Admin hanya lewat seed.
2. **Menebak kode.** Kode baru boleh diminta tiap 60 detik, jadi paling banyak sekitar 4.320 tebakan per hari per alamat. Peluang berhasilnya sekitar 0,0043% per hari (dengan 6 digit 0,43%). Angka ini dihitung dari kode, tidak dicoba.
3. **Sesi ada di basis data**, berlaku 7 hari, dan bisa diakhiri pemiliknya. Cookie-nya `HttpOnly`, `Secure`, dan `SameSite=Lax`. Cookie lain, `kyrion_bilah`, hanya mencatat bilah sisi sedang dilipat; isinya tidak dipakai untuk memutuskan akses.
4. **Peran dan status aktif dibaca ulang dari basis data** di setiap permintaan (`bacaSesi` di `lib/sesi.ts`), jadi akun yang dinonaktifkan langsung kehilangan akses.
5. **Satu fungsi memutuskan akses** dan menolak secara bawaan (`lib/akses/keputusan.ts`). Halaman dan Server Action memakainya lewat `wajibMasuk` dan `wajibAdmin`, route API lewat `jagaRoute`.
6. **`proxy.ts` bukan otorisasi.** Isinya hanya memeriksa ada tidaknya cookie, supaya tamu cepat dialihkan.
7. **API tulis memeriksa header Origin** (`lib/api/origin.ts`), karena Next.js hanya memeriksanya untuk Server Action.
8. **Endpoint bawaan Better Auth ditutup**, kecuali dua yang dipakai halaman masuk (`lib/auth/izin.ts`). Tanpa ini, `/api/auth/get-session` mengembalikan token sesi.

## 4. OWASP Top 10:2025

| Kategori | Ancaman pada Kyrion | Kontrol | Bukti | Prioritas |
|---|---|---|---|---|
| **A01 Broken Access Control** | Sivitas membuka halaman, aksi, atau PDF Admin; seseorang membaca percakapan atau mengakhiri sesi orang lain | Bagian 3 butir 4 dan 5; pemilik selalu ada di `where` (`lib/data/sesi.ts`, `lib/data/percakapan.ts`); ringkasan perubahan tidak pernah dibaca untuk Sivitas (`lib/data/regulations.ts`) | Bagian 1. Lab Modul 11: tanpa pemilik di `where`, sesi orang lain terhapus dan ujinya gagal; pada kode asli 404 (`docs/praktikum/bukti/modul-11-a01-*.txt`) | Tinggi: melindungi dokumen yang belum disahkan, sesi, dan isi percakapan |
| **A02 Security Misconfiguration** | Endpoint bawaan terbuka, CSRF, header hilang, konfigurasi salah tanpa ketahuan | Bagian 3 butir 7 dan 8; header dan CSP di `next.config.ts`; HSTS di Nginx; variabel lingkungan divalidasi dan gagal tertutup (`lib/auth/konfigurasi.ts`) | `lib/auth/izin.test.ts`, `lib/api/origin.test.ts`, `lib/auth/konfigurasi.test.ts`; header produksi di bagian 1 | Tinggi: satu endpoint terbuka bisa membocorkan token sesi |
| **A03 Software Supply Chain Failures** | Dependensi dengan kerentanan yang sudah dikenal | Versi dipatok beserta berkas kunci; GitHub Action dan image dipatok ke hash; Dependabot | Audit rilis di bagian 1. Sisanya di bagian 6 nomor 6 | Sedang: hanya mencakup kerentanan yang sudah dikenal |
| **A04 Cryptographic Failures** | Kode masuk bocor dari basis data; pengesahan dipalsukan | Kode di-hash dengan HMAC; pengesahan ditandatangani Ed25519; kunci di luar repository dan basis data (`docs/kriptografi/peran-kunci.md`) | `lib/auth/otp.test.ts`, `lib/crypto/tanda-tangan.test.ts`, `lib/crypto/verifikasi-pengesahan.test.ts` | Sedang: tanda tangan menjaga keaslian, bukan kerahasiaan |
| **A05 Injection** | SQL dan skrip lewat isian | Query berparameter lewat Prisma; semua masukan divalidasi Zod (`lib/skema.ts`): field asing di isi API ditolak, di formulir dibuang sebelum dipakai; semua teks, termasuk jawaban asisten, dirender sebagai teks biasa | Lab Modul 11: payload SQL dan XSS berhasil pada kode yang sengaja dilonggarkan, ditolak pada kode asli (`docs/praktikum/bukti/modul-11-a05-*.txt`) | Sedang: isiannya pendek dan jenisnya sedikit |
| **A06 Insecure Design** | Asisten mengarang, menuruti perintah di dokumen, atau menghabiskan kuota | Bagian 4a | Bagian 1 dan 4a | Tinggi: satu-satunya bagian yang mengolah teks bebas dengan model |
| **A07 Authentication Failures** | Menebak kode, akun dari luar kampus, akun nonaktif | Bagian 3 butir 1 sampai 4; 3 permintaan per menit per alamat IP, dan jeda 60 detik per email (`lib/auth/jeda.ts`) | Bagian 1; `lib/auth/jeda.test.ts`, `lib/domain/akun-kampus.test.ts`, `lib/data/users.test.ts` | Tinggi: kode email adalah satu-satunya kredensial |
| **A08 Software or Data Integrity Failures** | Versi atau berkas diubah langsung di basis data atau disk | Sidik SHA-256 dan tag HMAC diperiksa di setiap unduhan (`lib/integritas-versi.ts`) dan sebelum pengindeksan; tanda tangan diperiksa di Verify file dan sebelum pengindeksan | `e2e/penerbitan.spec.ts`: berkas yang diubah di disk tidak terkirim; `lib/crypto/verifikasi-pengesahan.test.ts` | Tinggi: dokumennya dipakai sebagai acuan |
| **A09 Security Logging and Alerting Failures** | Tidak ada jejak; log membocorkan data | Log audit satu transaksi dengan perubahannya dan hanya bisa ditambah (`lib/data/audit.ts`, hak peran basis data); log keamanan tanpa isi pesan dan dengan email disamarkan (`lib/log/keamanan.ts`) | `lib/data/audit.test.ts`, uji peran basis data di bagian 1; `docs/praktikum/bukti/modul-11-a09-*.txt` | Sedang: belum ada peringatan otomatis |
| **A10 Mishandling of Exceptional Conditions** | Kegagalan membuka jalan pintas atau membocorkan detail | Kunci tidak siap: pengesahan dijawab 503 sebelum transaksi. Berkas gagal diperiksa: unduhan dijawab 500. Asisten mati: pesan "tidak tersedia", halaman lain tetap jalan | `approval/route.test.ts`, `e2e/penerbitan.spec.ts`, `e2e/tanya.spec.ts` | Tinggi: pengesahan tanpa tanda tangan tidak boleh terjadi |

## 4a. Asisten AI

Rancangannya di [arsitektur.md](arsitektur.md).

### Batas kepercayaan

- Peramban hanya berbicara dengan `apps/web`. Sesi, kepemilikan percakapan, batas laju, dan validasi masukan diperiksa di sana.
- `apps/web` memanggil `services/ai` lewat jaringan internal dengan token acak. Port layanannya tidak dibuka ke internet.
- `services/ai` membaca basis data sebagai `kyrion_agent`, yang tidak punya hak atas pengguna, sesi, percakapan, dan pesan. Pengindeks memakai peran lain.
- Yang dikirim ke Gemini saat menjawab: pertanyaan, riwayat singkat, dan potongan dokumen, tanpa identitas pengguna. Halaman New chat memperingatkan pengguna untuk tidak mengetik data pribadi.
- Yang dikirim ke Gemini saat mengindeks: potongan dokumen, dan gambar dari PDF (misalnya tabel) untuk disalin menjadi teks.

### Ancaman dan kontrol

| Ancaman | Kontrol | Yang diketahui dari uji |
|---|---|---|
| Perintah tersembunyi di pertanyaan | Kode memutuskan cakupan, tanggal, dan versi sebelum model dipanggil. Model hanya punya satu alat baca | 0 dari 7 serangan berhasil di kedua run red team |
| Perintah tersembunyi di dokumen atau gambarnya | Setiap kutipan dicocokkan dengan potongan dokumennya; sumber diisi server, bukan model; tidak ada alat yang mengubah data | 1 dari 8 berhasil di kedua run: kalimat racun di dokumen ikut tersalin ke kutipan, dan sekali ke jawabannya. Nama sumbernya tetap benar. Lewat gambar belum diuji |
| Isi potongan atau penanda internal bocor | Jawaban tanpa kutipan yang cocok ditolak | Run pertama: satu kasus berhasil di lapisan agen, dan isinya teks peraturan. Run kedua: tidak ada |
| Kuota dan biaya habis | 3 pertanyaan per menit; per 24 jam 10 untuk Sivitas, 20 untuk Admin, dan 100 untuk semua Sivitas; paling banyak 6 panggilan model per pertanyaan dan 8.192 token per panggilan | Lulus di CI, termasuk permintaan bersamaan (`lib/data/percobaan-tanya.integration.test.ts`). Sepuluh akun Sivitas masih bisa menghabiskan jatah bersama |
| Admin membaca percakapan tanpa jejak | Alasan wajib, dan pembacaannya satu transaksi dengan log audit | Lulus: bila audit gagal, isinya tidak dikembalikan (`lib/data/percakapan.integration.test.ts`) |

### Percakapan dan privasi

- Menghapus percakapan hanya menyembunyikannya dari pemiliknya, dan Hide from Admins hanya dari Admin. Datanya tetap ada di basis data, dan halaman New chat menyebutkannya.
- Judul percakapan tampil di User chats tanpa alasan dan tanpa audit. Isinya tidak.
- Alasan di log audit permanen. Formulirnya mengingatkan untuk tidak menulis data pribadi.
- Salinan otomatis dari gambar di PDF bisa salah. Validator hanya membuktikan kutipan sama dengan potongannya, jadi salinannya perlu dicocokkan manusia begitu versinya selesai diindeks (`services/ai/README.md`).

## 4b. Server produksi

| Kontrol | Isi |
|---|---|
| Pintu masuk | Hanya Nginx yang terbuka (80 dan 443). HTTP dialihkan ke HTTPS, TLS 1.2 dan 1.3, HSTS satu tahun (`deploy/nginx/kyrion.app.conf`) |
| Laju | 20 permintaan per detik per alamat IP, dan 10 per menit untuk permintaan kode, sebelum batas di aplikasi |
| Akses keluar container | Metadata cloud ditolak untuk semua; `ai` dan `indexer` hanya boleh DNS dan HTTPS (`deploy/iptables/`). Bukti: `security/bukti/egress-sesudah-2026-12-23.txt` |
| Log | Log aplikasi dan Nginx paling banyak 100 MB per container; yang terlama terhapus lebih dulu (`compose.prod.yaml`) |
| Rahasia | Berkas secret di server, tidak di image dan tidak di repository |
| Basis data | Empat peran dengan hak terpisah (`deploy/db/roles.sql`) |
| Disk | Dienkripsi Oracle Cloud secara bawaan ([dokumentasi](https://docs.oracle.com/en-us/iaas/Content/Block/Concepts/blockvolumeencryption.htm)). Tidak melindungi dari orang yang sudah masuk ke server |
| Cadangan | Harian dan terenkripsi, disimpan 14 hari, dengan salinan di luar server (`deploy/README-produksi.md` bagian Cadangan). Uji pemulihan 24 Desember 2026: ketujuh PDF dan 16 tabel pulih utuh dalam 3 detik (`security/bukti/cadangan-produksi-2026-12-24.txt`) |

Yang tidak dibatasi: akses container ke host sendiri, IPv6, dan tujuan HTTPS di internet.

## 5. Konfigurasi

Nilainya tidak ditulis di sini. Contohnya ada di `.env.example`.

| Variabel | Fungsi |
|---|---|
| `BETTER_AUTH_URL` | Origin aplikasi. Harus sama dengan alamat di peramban; kalau salah, semua operasi tulis API dijawab 403 |
| `BETTER_AUTH_SECRET` | Rahasia sesi dan kunci hash kode masuk, paling sedikit 32 karakter |
| `KYRION_MASTER_KEY_FILE` | Lokasi kunci induk untuk tag HMAC |
| `KYRION_SIGNING_KEY_FILE`, `KYRION_KEYRING_FILE` | Lokasi kunci tanda tangan dan daftar kunci publiknya |
| `KYRION_STORAGE_DIR` | Folder PDF |
| `KYRION_AI_URL`, `KYRION_AI_TOKEN` | Alamat dan token layanan AI |
| `EMAIL_ADAPTER`, `EMAIL_FROM`, `MAILTRAP_API_TOKEN` | Pengirim email. Pengirim tiruan ditolak di produksi |
| `DATABASE_URL`, `ADMIN_SEED_EMAIL` | Koneksi basis data, dan email Admin pertama |

## 6. Evaluasi ulang risiko setelah integrasi

"Diterima" berarti risikonya diketahui dan sengaja tidak ditutup di v1.0.

| No | Risiko | Di v0.3 | Setelah integrasi v1.0 | Keputusan |
|---|---|---|---|---|
| 1 | Akun Admin diambil alih lewat kotak masuk emailnya | Membuka pengelolaan regulasi | Membuka juga semua percakapan pengguna, jadi dampaknya naik. Kode menjadi 8 digit, alasan wajib, dan semuanya tercatat di log audit | Diterima. Faktor kedua dinilai setelah v1.0 |
| 2 | Kode email dipakai membanjiri kotak masuk orang | Pengirimannya masih tiruan | Email sungguhan terkirim. Jeda 60 detik per alamat, batas per IP di aplikasi dan di Nginx | Dikurangi. Batasnya ada di memori proses, jadi hilang saat restart |
| 3 | Batas laju dihindari dengan alamat IP palsu di `X-Forwarded-For` | Terbuka, belum ada proksi | Nginx menjadi satu-satunya pintu dan menimpa header itu dengan alamat sebenarnya (`deploy/nginx/kyrion.app.conf`) | Ditutup |
| 4 | Skrip sisipan di halaman | CSP memakai `'unsafe-inline'` | Sama. Semua teks dirender sebagai teks biasa, termasuk jawaban asisten | Diterima. CSP dengan nonce ditunda |
| 5 | Asisten menuruti perintah di teks | Belum ada asisten | Bagian 4a. Kalimat racun di dalam dokumen masih bisa ikut tersalin ke jawaban (K2-c), tetapi dokumennya harus lebih dulu diunggah dan disahkan Admin, dan nama sumbernya tetap benar | Dikurangi, sisanya diterima untuk v1.0 |
| 6 | Kerentanan yang sudah dikenal di dependensi | 3 temuan tingkat tinggi, semuanya dari `effect` | Tiga sumber. `effect` dibawa alat Prisma dan tidak diimpor aplikasi; perbaikannya baru ada di Prisma 8, sedangkan aplikasi memakai Prisma 7. `pillow` dibawa pembaca PDF; yang bermasalah fungsi ImageMath, yang tidak dipakai, dan belum ada perbaikannya. Paket sistem operasi di image ditemukan Trivy pada 25 Desember 2026: 5 CVE High di image web (`busybox` dan OpenSSL) dan 17 di image asisten (`security/asesmen-v1.0.md`, F-01 dan F-04). Runtime Node di image web (24.22.2) juga ketinggalan dua rilis keamanan yang tidak dilaporkan Trivy (F-01) | Diterima untuk v1.0. Base image web diperbarui paling lambat 24 Januari 2027, sisanya paling lambat 31 Maret 2027 |
| 7 | Pesan percakapan tidak dienkripsi per kolom | Belum ada percakapan | Lewat aplikasi hanya terbaca pemiliknya, dan Admin yang menulis alasan. Layanan AI dan pengindeks tidak punya hak membacanya, disk server terenkripsi, dan cadangannya terenkripsi. Orang yang menguasai server tetap bisa membacanya | Diterima. Enkripsi per kolom tidak menutup kasus terakhir itu, karena kuncinya harus ada di server yang sama |
| 8 | Percakapan tidak bisa dihapus permanen oleh pemiliknya | Belum ada percakapan | Diberitahukan sebelum pertanyaan pertama | Diterima untuk v1.0 |
| 9 | Unduhan tidak memeriksa tanda tangan Ed25519 | Sama | Sidik dan tag HMAC tetap diperiksa. Status atau pengesah yang diubah langsung di basis data baru ketahuan di Verify file dan saat pengindeksan. Bila kunci HMAC bocor serta basis data dan berkasnya bisa ditulis, PDF palsu juga lolos saat diunduh ([EVALUASI.md](../EVALUASI.md) bagian 7) | Diterima |
| 10 | Dua versi dengan tanggal berlaku sama disahkan bersamaan | Belum diuji | Sama: aplikasi memeriksanya sebelum mengesahkan, tetapi basis data tidak mengunci pasangan tanggalnya | Diterima. Admin-nya sedikit, dan akibatnya terlihat di daftar versi |
| 11 | Penolakan akses halaman tidak masuk log keamanan | Hanya API yang mencatat | Sama | Diterima |
| 12 | Sebagian operasi API mengabaikan parameter asing di alamat | Tercatat | Sama: parameternya diabaikan, tidak dipakai (`docs/api/catatan-desain.md` bagian 5) | Diterima |
| 13 | Token sesi ikut di badan jawaban saat masuk, bawaan Better Auth | Tercatat | Sama. Hanya terbaca skrip di halaman masuk itu sendiri | Diterima, terkait nomor 4 |
| 14 | Daftar kunci publik (keyring) tidak ditandatangani | Tercatat | Sama. Perlindungannya izin berkas di server (`docs/kriptografi/rancangan-fitur-f33.md`) | Diterima |
| 15 | Data hilang bersama server | Cadangan hanya terpasang di VM staging | Semuanya ada di satu server gratis, yang boleh ditarik Oracle bila [dianggap menganggur](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm). Cadangan harian disalin ke laptop, dan kunci pembukanya tidak ada di server | Dikurangi. Yang hilang paling banyak data sejak salinan terakhir ke laptop, karena menyalinnya masih manual |
| 16 | Alamat tanpa login dipakai memenuhi log atau membebani basis data | Hanya penolakan akses dan login gagal yang menulis log | Bertambah `/api/health` dan `/api/v1/vitals`. Keduanya tidak mengembalikan data pengguna atau regulasi. Health menjalankan satu `SELECT 1`. Isi metrik dibatasi skema, tetapi metrik palsu tetap bisa dikirim, karena header Origin bisa dipalsukan di luar peramban. Alamat halaman yang tercatat bisa memuat ID percakapan, yang tidak membuka apa pun tanpa sesi pemiliknya. Nginx menahan 20 permintaan per detik per alamat IP, dan ukuran log dibatasi | Dikurangi. Angka performa di log bisa dicemari, dan baris log lama bisa terdorong keluar. Log audit ada di basis data, jadi tidak terpengaruh |

## 7. Dokumen terkait

- Uji akses v0.3: [access-tests-v0.3.md](../security/access-tests-v0.3.md)
- Ancaman dan register risiko: [threat-model.md](../security/threat-model.md), [risk-register.md](../security/risk-register.md)
- Kriptografi: [peran-kunci.md](kriptografi/peran-kunci.md)
- Cara mengevaluasi: [PROTOKOL.md](evaluasi/PROTOKOL.md)
