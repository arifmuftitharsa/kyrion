# Asesmen kerentanan dan uji penetrasi terbatas Kyrion v1.0

Mata kuliah Keamanan Komputasi dan Siber (052353). Dokumen ini di-commit **sebelum** pengujian asesmen pertama. Temuan ditambahkan sesudahnya, di bawah bagian 7.

## 1. Izin

Saya, Arif Mufti Tharsa, pemilik produk Kyrion dan pemilik VM `kyrion-staging` yang berjalan di laptop saya sendiri, mengizinkan pengujian keamanan terhadap sasaran pada bagian 2 dengan batas pada bagian 2 sampai 5. Saya sendiri yang menjalankan pengujian. Claude (AI) membantu menyusun perintah dan membaca hasilnya.

- Pemberi izin dan penguji: Arif Mufti Tharsa
- Tanggal izin: 25 Desember 2026 (waktu pasti mengikuti commit dokumen ini)
- Masa berlaku: 25 Desember 2026 sampai 3 Januari 2027 pukul 23:59 WIB

## 2. Lingkup

| Unsur | Isi |
|---|---|
| Sasaran | VM `kyrion-staging`, `192.168.56.101` (`kyrion.test`), jaringan host-only VirtualBox |
| Sumber pengujian | Laptop penguji, `192.168.56.1`, dan pemindaian image di dalam VM |
| Versi | Kandidat rilis v1.0, commit `45eec74`. Perubahan sesudahnya ada di bagian 8 |
| Image | `kyrion-web:hardened`, `kyrion-web:tools`, `kyrion-ai:hardened` (dibangun saja, tidak dijalankan) |
| Akun | Akun uji dengan alamat fiktif. Satu akun di staging memakai alamat penguji sendiri (dibuat saat verifikasi pemasangan) |
| Data | Data sintetis. Berkas unggahan uji dibuat sendiri |

**Di luar lingkup:**

- `kyrion.app` dan server produksinya.
- Layanan pihak ketiga (Mailtrap, Gemini, Google, GitHub, Oracle, Grafana Labs) dan jaringan kampus atau jaringan lain.
- Serangan yang bertujuan melumpuhkan layanan (DoS) dan rekayasa sosial.
- Asisten tidak dipasang di staging. Hasil red team asisten ada di `security/ai-red-team/HASIL-run2.md` dan hanya dirujuk, tidak diulang.

## 3. Yang diuji

| No | Bagian | Uji | Alat |
|---|---|---|---|
| A-1 | Jaringan dan TLS | Port terbuka, protokol lama, HSTS, pengalihan HTTP | nmap, openssl, curl |
| A-2 | Masuk dan sesi | Tebakan kode, batas laju, `X-Forwarded-For` palsu, atribut cookie | `curl.exe` |
| A-3 | Hak akses | Halaman dan API tanpa login, dari situs lain, dan data milik pengguna lain | `docs/evaluasi/alat/uji-keamanan.mjs` |
| A-4 | Unggahan | Berkas bukan PDF, lebih dari 10 MB, nama berkas berisi jalur | Manual sebagai Admin uji |
| A-5 | Image dan paket | Kerentanan yang diketahui | Trivy 0.69.3 (tidak dinaikkan), `npm audit`, `pip-audit` |

## 4. Aturan pelaksanaan

- Waktu dicatat dalam UTC.
- Bukti adalah keluaran perintah apa adanya, disimpan di `security/bukti/v1.0/`.
- Rahasia, kode OTP, token, dan nilai cookie tidak ditulis ke bukti atau tangkapan layar.
- Pengujian dihentikan bila VM tidak stabil, data rusak, atau lalu lintas terlihat menuju alamat di luar lingkup.
- Snapshot VirtualBox `pra-v1.0` tersedia untuk memulihkan keadaan sebelum pemasangan.

## 5. Kejadian sebelum dokumen ini

Pada 25 Desember 2026, sebelum dokumen ini di-commit, sudah dijalankan uji ulang kontrol sec-0.3 (firewall, TLS, rahasia, peran basis data, cadangan dan pemulihan) serta simulasi deteksi D-1 sampai D-3. Itu verifikasi kontrol, bukan bagian asesmen ini, dan tidak dihitung sebagai hasil uji penetrasi. Uji A-1 dijalankan lagi sesudah dokumen ini di-commit.

## 6. Penilaian dan status temuan

- Nilai keparahan memakai CVSS v4.0, disertai satu kalimat tentang arti temuan itu bagi Kyrion.
- Status: **Diperbaiki** (dengan bukti uji ulang), **Diterima** (dengan alasan), **Ditunda** (dengan rencana), atau **Bukan temuan** (dengan alasan).
- Temuan High dan Critical harus ditutup atau diterima dengan alasan tertulis.
- Kode aplikasi v1.0 dibekukan. Bila ada temuan yang butuh perubahan kode, keputusannya dicatat di sini.

## 7. Temuan

Saat dokumen ini pertama di-commit (`cdd917d`), belum ada pengujian asesmen yang dijalankan. Bagian ini ditambahkan sesudah A-1 sampai A-5 selesai pada 25 Desember 2026. Berkas bukti relatif terhadap `security/bukti/v1.0/`.

### 7.1 Hasil per uji

| Uji | Hasil | Bukti |
|---|---|---|
| A-1 Jaringan dan TLS | Dari 65.535 port TCP hanya 22, 80, 443 terbuka; TLS 1.2 dan 1.3 diterima, 1.0 dan 1.1 ditolak; tiga cipher ECDHE-ECDSA bernilai A; HTTP dialihkan 301; HSTS `max-age=300`. Satu pengamatan: CSP memakai `'unsafe-inline'` (F-06) | `29-a1-jaringan-tls.txt` |
| A-2 Masuk dan sesi | Sepuluh `X-Forwarded-For` palsu tidak membuka batas laju (3x 400, lalu 429). Permintaan kode ke-4 ditahan. Tidak ada temuan | `30-a2-batas-laju.txt`, `33-a3-batas-kirim-kode-ulang.txt` |
| A-3 Hak akses | Anonim dialihkan atau ditolak, tulis lintas situs 403, Sivitas dijawab 404 pada halaman Admin, cookie `HttpOnly`, `Lax`, `Secure`. 16 dari 18 pemeriksaan; dua sisanya bukan temuan (7.3) | `31-a3-hak-akses*/`, `32-peran-akun.txt` |
| A-4 Unggahan | Berkas bukan PDF dan berkas 12 MB ditolak, jumlah versi tidak bertambah, Nginx menjawab 413, uji unit 18 dari 18. Tidak ada temuan | `34-a4-unggahan.txt`, `35` sampai `37` |
| A-5 Image dan paket | Kerentanan diketahui pada image dan paket (F-01 sampai F-05) | `38-a5-citra.txt`, `39-a5-trivy.txt`, `40-a5-paket.txt`, `41-openssl-node.txt`, `44-node-versi.txt` |

### 7.2 Temuan

Kolom CVSS memuat dua angka bila CVE-nya punya nilai resmi:

- **Resmi** adalah nilai dasar (CVSS-B) dari penerbit CVE.
- **Di Kyrion** adalah nilai resmi itu ditambah metrik lingkungan (CVSS-BE), yang dipilih penulis menurut pemakaiannya di Kyrion.

F-01, F-03, dan F-04 berisi banyak CVE. Angkanya **penilaian penulis untuk satu kelompok, bukan nilai CVSS sebuah CVE**. F-06 bukan CVE, jadi nilainya juga penilaian penulis. Semua nilai dihitung dengan pustaka `cvss` (Python). Kolom vendor adalah tingkat keparahan menurut Trivy.

| ID | Temuan | Vendor | CVSS v4.0 | Konteks | Status |
|---|---|---|---|---|---|
| F-01 | `kyrion-web:hardened`: 13 CVE unik pada paket Alpine (5 High: `busybox` CVE-2026-124747, CVE-2026-140044, CVE-2026-38754; OpenSSL CVE-2026-107494, CVE-2026-124709). Versi perbaikan tersedia. Runtime Node 24.22.2 di image yang sama juga belum ditambal (lihat 7.4; tidak dilaporkan Trivy, tidak ikut dinilai pada kolom CVSS) | 5 High | Penilaian kelompok: 6.3 Medium `AV:N/AC:H/AT:P/PR:N/UI:N/VC:N/VI:N/VA:L/SC:N/SI:N/SA:N` | Menurut judul Trivy: cacat `wget` ada pada FTP resume (healthcheck hanya HTTP ke `127.0.0.1`), cacat HTTP daemon pada `httpd` yang tidak dijalankan, cacat `ash` pada shell yang di container ini hanya menjalankan entrypoint dan healthcheck tetap, dan cacat OpenSSL pada QUIC yang tidak dipakai (TLS diakhiri di Nginx). Keterjangkauannya tidak diuji | **Diterima** untuk v1.0, lihat 7.4 |
| F-02 | `effect` 3.20.0, CVE-2026-121707 (ReDoS), di `kyrion-web:tools` dan rantai `prisma` | High | Resmi: [8.7 High](https://cve.threatint.com/CVE/CVE-2026-121707) `AV:N/AC:L/AT:N/PR:N/UI:N/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N`. Di Kyrion: 1.8 Low, dengan `MAV:L/MAT:P/MPR:H/MVA:L` | Image runtime sudah tidak memuatnya (Trivy: tanpa temuan paket Node, dibandingkan dengan `../image-scan-v0.3-before.txt`). Sisanya di alat migrasi sekali jalan, tanpa port | **Diperbaiki** di image runtime; **Diterima** di image tools |
| F-03 | Paket Node lain di `kyrion-web:tools` (`npm` bawaan image: `tar`, `undici`, `brace-expansion`, `http-cache-semantics`, `promzard`, dan lainnya) | High dan Medium | Penilaian kelompok: 1.8 Low `AV:L/AC:H/AT:P/PR:H/UI:N/VC:L/VI:L/VA:L/SC:N/SI:N/SA:N` | Container `tools` hanya dijalankan operator untuk migrasi dan seed, tidak menerima lalu lintas. Masukannya dari repository. `npm` sudah dihapus dari image runtime | **Diterima** |
| F-04 | `kyrion-ai:hardened`: paket Debian dengan 17 CVE High unik; sebagian besar belum punya versi perbaikan (`shadow-utils` CVE-2026-150246 sudah) | High dan Medium | Penilaian kelompok: 2.0 Low `AV:L/AC:H/AT:P/PR:L/UI:N/VC:L/VI:L/VA:L/SC:N/SI:N/SA:N` | Eksploitasi butuh eksekusi di dalam container lebih dulu. Konfigurasi: non-root, `read_only`, `cap_drop: ALL`, `no-new-privileges`, tanpa port (`compose.vm.yaml`, konfigurasi). Tidak dijalankan di staging | **Diterima** untuk v1.0; base image diperbarui sesudah rilis |
| F-05 | `pillow` 13.0.0, CVE-2026-137940, di image asisten | Medium | Resmi: [5.7 Medium](https://cve.threatint.com/CVE/CVE-2026-137940) `AV:L/AC:H/AT:P/PR:N/UI:P/VC:N/VI:N/VA:H/SC:N/SI:N/SA:N`. Di Kyrion: 2.1 Low, dengan `MAV:N/MAC:L/MPR:H/MUI:N/MVA:L` | Fungsi bermasalah (ImageMath) tidak dipakai; PDF hanya diunggah Admin; rilis perbaikannya (13.1.0) belum terbit pada 25 Desember 2026 (`../docs/keamanan.md` bagian 6 nomor 6) | **Diterima** |
| F-06 | CSP `script-src` memuat `'unsafe-inline'` | - | Penilaian penulis: 2.3 Low `AV:N/AC:H/AT:P/PR:N/UI:P/VC:L/VI:L/VA:N/SC:N/SI:N/SA:N` | Baru berdampak bila ada celah penyisipan skrip; tidak ditemukan pada uji ini, dan semua teks dirender sebagai teks biasa | **Diterima**; CSP nonce ditunda (butuh perubahan kode) |

Dependensi pengembangan: `npm audit` penuh menambah temuan moderate (`minimatch` pada rantai `typescript-eslint`). Paket itu tidak masuk image runtime; diterima.

### 7.3 Bukan temuan dan keterbatasan uji

- HSTS `max-age=300` ditandai "GAGAL" oleh alat uji karena mengharapkan nilai produksi. Di staging nilainya sengaja pendek; produksi memakai satu tahun (`../deploy/nginx/kyrion.app.conf`).
- "Email di luar kampus ditolak" terbaca 429 karena batas laju masih aktif dari uji sebelumnya. Diulang sesudah jeda: tiga kali 400, lalu 429.
- **Kelemahan alat uji:** tanpa sesi yang sah, pemeriksaan "Halaman Admin sebagai Admin" tetap "Lulus" karena skrip mengikuti pengalihan ke `/masuk` yang menjawab 200 (`31-a3-hak-akses/`). Hasil yang dipakai adalah run sesudah login.
- Kepemilikan percakapan milik pengguna lain tidak dapat diuji di staging karena asisten tidak dipasang. Buktinya hanya uji CI (`apps/web/e2e/matriks-akses.spec.ts`).
- Nama berkas berisi jalur hanya diuji lewat uji unit.
- Trivy tidak melaporkan kerentanan runtime Node maupun pustaka yang dibundelnya (OpenSSL, `llhttp`, `undici`). Keduanya diperiksa terpisah dengan `node -v` dan `process.versions` (`41-openssl-node.txt`, `44-node-versi.txt`).
- `pip-audit` tidak dapat dijalankan pada sesi ini (perintah tidak ditemukan, `40-a5-paket.txt`). Paket Python diperiksa oleh Trivy pada image asisten.
- Tidak diuji: IPv6, UDP, DoS, image `nginx`, `postgres`, dan pemantauan (tidak dipindai ulang pada v1.0).

### 7.4 Keputusan atas High dan Critical

Tidak ada temuan Critical. Semua temuan High vendor ada di F-01 sampai F-04.

- F-02 ditutup di image yang melayani pengguna; F-02 (tools), F-03, F-04 diterima dengan alasan pada tabel.
- F-01 punya perbaikan (memperbarui digest base image `node:24-alpine` di `apps/web/Dockerfile`), tetapi **diterima untuk v1.0** (keputusan 25 Desember 2026). Batas: digest diperbarui dan image dipindai ulang paling lambat 24 Januari 2027 (30 hari, sesuai P-K7).
  - Fungsi yang cacat tidak dipakai menurut konteks pada tabel, dan penilaian kelompoknya Medium.
  - OpenSSL sendiri menilai CVE-2026-107494 dan CVE-2026-124709 sebagai Low ([daftar kerentanan OpenSSL 3.5](https://openssl-library.org/news/vulnerabilities-3.5/)). Label High berasal dari Trivy.
  - Keduanya ada pada QUIC. TLS dari pengguna diakhiri di Nginx, dan koneksi HTTPS keluar dari aplikasi ke Mailtrap (`apps/web/lib/email/mailtrap.ts`) tidak memakai QUIC.
  - CVE-2026-38754 butuh masukan yang dirancang penyerang. Entrypoint (`apps/web/docker-entrypoint.sh`) hanya membaca berkas rahasia, healthcheck memakai perintah tetap, dan kode aplikasi tidak menjalankan shell, jadi tidak ada masukan pengguna yang sampai ke sana.
  - Mengganti base image sesudah kode dibekukan berarti membangun, memasang, dan menguji ulang seluruh rilis.
  - Kelemahan alasan ini: keterjangkauan celahnya tidak diuji. Produksi dibangun dari Dockerfile yang sama, jadi kemungkinan besar memuat paket yang sama; image produksi tidak dipindai.

**Tambahan F-01: runtime Node (ditemukan 25 Desember 2026, sesudah keputusan di atas; Arif memutuskan tetap menerima pada hari yang sama).**

- Container app menjalankan Node 24.22.2 dengan OpenSSL bawaan 3.5.9, `llhttp` 9.4.3, dan `undici` 7.30.1 (`41-openssl-node.txt`, `44-node-versi.txt`). Node memakai OpenSSL bawaannya sendiri, bukan paket Alpine.
- Versi itu ketinggalan dua rilis keamanan: [11 November 2026](https://nodejs.org/en/blog/vulnerability/november-2026-security-releases) (diperbaiki di 24.22.3) dan [9 Desember 2026](https://nodejs.org/en/blog/vulnerability/december-2026-security-releases) (diperbaiki di 24.24.0). Keduanya memuat CVE berlabel High.
- Syarat yang disebut advisori dicocokkan dengan kode dan compose: tidak ada server HTTP/2 atau TLS di Node (Nginx yang melayaninya), `createPublicKey` hanya membaca DER milik aplikasi (`apps/web/lib/crypto/`), dan tidak ditemukan `https.Agent` khusus, proxy lewat environment, atau `blockList`. Tidak ditemukan syarat yang terpenuhi.
- `undici` (dipakai `fetch`): [catatan rilis 7.30.2](https://github.com/nodejs/undici/releases/tag/v7.30.2) memuat enam perbaikan keamanan pada cache, pengalihan, dan pemeriksaan SRI, satu di antaranya High. Server aplikasi punya dua `fetch` keluar (`apps/web/lib/asisten/klien.ts` dan `apps/web/lib/email/mailtrap.ts`). Keduanya menolak pengalihan dan tidak memakai cache `undici` atau SRI.
- **Yang tidak dapat dipastikan:** kedua rilis juga memperbarui `llhttp` (mengurai setiap permintaan HTTP yang diteruskan Nginx) tanpa menyebut CVE atau perilaku yang diperbaiki. Pemetaan ini hasil membaca advisori dan kode, **tidak diuji**.
- Batas yang sama, 24 Januari 2027, dengan syarat tambahan: image baru memuat Node 24.24.0 atau lebih baru dan OpenSSL 3.5.10 atau lebih baru, diperiksa dengan `node -v` dan `node -p process.versions.openssl`. Memperbarui paket Alpine saja tidak cukup.

Pemilik seluruh tindakan: Arif Mufti Tharsa.

## 8. Perubahan sesudah asesmen

Asesmen ini (A-1 sampai A-5) berlaku untuk commit `45eec74`. Aplikasi v1.0 yang terpasang di produksi adalah commit `37a518b`; tag `v1.0` (`4481b18`) hanya menambah perubahan dokumen di atasnya. Perbedaan `37a518b` terhadap `45eec74`:

| Bagian | Yang berubah |
|---|---|
| Kode web dan layanan AI | Dirapikan tanpa perubahan perilaku yang disengaja, dan log galat tidak lagi memuat isi galat |
| Tampilan | Bilah sisi bisa dilipat, dengan cookie pilihan tampilan `kyrion_bilah`. Rincian log audit menulis waktu WIB dan UTC |
| Skema dan migrasi, peran basis data, Dockerfile, compose, dan Nginx | Tidak ada, selain komentar |

Yang diulang pada `37a518b`: semua uji di CI, dan 19 pemeriksaan akses, header, sesi, serta batas laju di produksi (`bukti/uji-keamanan-rilis-2026-12-26.txt`). Yang diulang pada tag `v1.0` di staging pada 27 Desember 2026 (`bukti/v1.0-rilis/`): pemasangan, simulasi D-1 sampai D-3, penanganan PB-01, firewall, TLS dan HSTS, pemindaian port, rahasia, uji negatif peran basis data, cadangan, salinan luar VM, pemulihan, dan gitleaks. Semua pemeriksaannya lulus.

Yang tidak diulang: uji akses per peran lewat aplikasi di staging, unggahan, pengerasan container, rotasi rahasia, dan pemindaian image. Temuan F-01 sampai F-06 dianggap tetap berlaku.
