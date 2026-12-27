# Log penggunaan AI

Kyrion dikembangkan dengan bantuan Claude (Anthropic). Pembagian perannya ada di [docs/penggunaan-ai.md](docs/penggunaan-ai.md), dan rincian tiap sesi ada di [versi lengkap log ini](https://github.com/arifmuftitharsa/kyrion/blob/4db30c0/AI_LOG.md).

- **Mata kuliah:** `[PAW]` Pengembangan Aplikasi Web, `[PRAK]` Praktikum PAW, `[KRIP]` Kriptografi, `[KKS]` Keamanan Komputasi dan Siber.
- **Verifikasi:** "saya" berarti Arif Mufti Tharsa. Uji yang dijalankan Claude ditandai "di lingkungan AI". Pada v1.0 tidak semua kode saya baca baris per baris.
- **Jalur berkas** web dihitung dari `apps/web`.

## v0.1

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-13 | Claude | [PAW] Antarmuka awal | Buat tiga halaman, komponen, data sintetis, dan formulir yang aksesibel | `app/`, `components/`, `lib/` | Saya menguji formulir, papan ketik, dan zoom; Lighthouse Accessibility 100 di tiga halaman |
| 2026-10-13 | Claude | [KRIP] Sidik berkas SHA-256 | Buat komponen sidik beserta ujinya | `lib/crypto/fingerprint.ts` | 11 uji saya jalankan sendiri; tabel kebutuhan saya tulis sendiri, lalu dikoreksi AI |
| 2026-10-13 | Claude | [KKS] Model ancaman dan analisis risiko | Koreksi aset, DFD, STRIDE, dan skor risiko yang saya tulis | `security/` | Analisisnya saya tulis sendiri dan saya periksa ke kode |

## v0.2

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-24 sampai 2026-10-25 | Claude | [PAW] Basis data dan CRUD regulasi, versi, kategori, serta perubahan | Rancang skema dan migrasi; hanya versi Draf yang boleh diubah | `prisma/`, `app/admin/`, `lib/domain/`, `lib/data/` | 20 skenario dan 4 penolakan Zod saya uji sendiri; saya menemukan bug slug dan format tanggal, lalu keduanya diperbaiki |
| 2026-10-25 | Claude | [PAW] [KRIP] [KKS] Akun Admin dan berkas PDF | Hash kata sandi, validasi PDF, dan pencocokan sidik saat unduh | `lib/crypto/`, `lib/penyimpanan.ts`, `lib/sesi.ts` | Tujuh skenario unggah dan unduh saya uji sendiri; dua bug diperbaiki sebelum commit |
| 2026-11-01 | Claude | [KRIP] Tag HMAC untuk catatan versi | Bandingkan pilihan mekanisme, lalu bangun rancangan yang saya setujui | `lib/crypto/`, `lib/integritas-versi.ts`, `KEPUTUSAN.md` | Setiap perubahan saya setujui; migrasi dan delapan uji manual saya jalankan sendiri |
| 2026-11-01 | Claude | [KKS] VM staging, container, dan uji akses | Pandu pengerasan dan pemindaian satu langkah per pesan | `Dockerfile`, `compose.vm.yaml`, `security/` | Semua perintah saya jalankan sendiri; Lynis 63 ke 77; tautan ISO dan perintah VirtualBox dari AI keliru dan saya minta diganti |

## v0.3

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-11-12 sampai 2026-11-13 | Claude | [PAW] API baca, pengesahan versi, dan log audit | Endpoint tipis dengan validasi ketat; aksi dan auditnya dalam satu transaksi | `app/api/v1/`, `lib/api/`, `lib/domain/`, `docs/api/` | Rencana saya telaah dan revisi sebelum disetujui; API saya periksa dengan `curl` dan auditnya dengan `psql` |
| 2026-11-13 sampai 2026-11-15 | Claude | [PAW] Login OTP dan hak akses menurut peran | Batasi domain, percobaan, dan rute; uji objek milik orang lain | `lib/auth/`, `lib/akses/`, `proxy.ts`, `docs/keamanan.md` | Lima tahap uji akses saya jalankan sendiri tanpa kegagalan; 892 uji lulus |
| 2026-11-15 sampai 2026-11-26 | Claude | [KRIP] Tanda tangan Ed25519, siklus kunci, dan verifikasi berkas | Bangun dari rancangan yang saya tetapkan; semua kegagalan harus menolak | `lib/crypto/`, `app/admin/verifikasi/`, `KEPUTUSAN.md` | 14 pemeriksaan `psql`, siklus kunci, dan PDF yang diubah satu byte saya uji sendiri |
| 2026-11-21 sampai 2026-11-22 | Claude | [KKS] Firewall, TLS, rahasia, peran basis data, dan cadangan | Pasang kontrol satu per satu, dengan uji negatif | `deploy/`, `compose.vm.yaml`, `security/` | Semua perintah saya jalankan sendiri; hanya port 22, 80, dan 443 terbuka; temuan gitleaks dari 3 menjadi 0 |
| 2026-11-25 sampai 2026-11-26 | Claude | [KKS] Deteksi, respons insiden, dan pemulihan | Tulis aturan deteksi dan playbook hanya dari bukti | `security/`, `deploy/backup/` | Simulasi serangan, latihan, dan pemulihan saya jalankan sendiri; PB-02 dan PB-03 belum dilatih saat dicatat |
| 2026-11-26 | Claude | [PAW] [KKS] Pembaruan dependensi dan bukti v0.3 | Selaraskan dokumen dengan hasil audit | `package.json`, `docs/`, `security/bukti/` | Uji, build, dan audit saya jalankan sendiri; sebagian dokumen belum saya tinjau saat dicatat |

## v1.0

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-12-10 sampai 2026-12-23 | Claude | [PAW] [KKS] Skema v1.0 dan pengindeks dokumen | Verifikasi dokumen sebelum diindeks; baca juga tabel dan gambar | `prisma/`, `deploy/db/`, `services/ai/kyrion_indexer/` | 73 uji peran dan 48 uji integrasi PostgreSQL saya jalankan sendiri; di lingkungan AI: 364 baris jadwal terbaca benar |
| 2026-12-17 sampai 2026-12-23 | Claude | [PAW] Asisten tanya-jawab | Versi dipilih kode, kutipan diperiksa, dan pertanyaan dibatasi | `services/ai/kyrion_asisten/`, `app/tanya/`, `lib/asisten/`, `docs/adr/` | Uji dengan Gemini nyata dan uji di browser saya jalankan sendiri; ambang kemiripan diukur di produksi |
| 2026-12-18 | Claude | [PAW] [KKS] Red team asisten | Tulis 40 kasus dan penilainya sebelum model dijalankan | `security/ai-red-team/`, `services/ai/tests/redteam/` | Putaran pertama saya jalankan sendiri: 1 dari 40 serangan berhasil; isi kasusnya belum saya baca satu per satu saat dicatat |
| 2026-12-20 | Claude | [PAW] Riwayat percakapan dan log audit untuk Admin | Admin wajib menulis alasan sebelum membaca | `app/tanya/`, `app/admin/percakapan/`, `app/admin/audit/` | 11 uji integrasi dan 59 uji akses saya jalankan sendiri; kodenya belum saya baca baris per baris saat dicatat |
| 2026-12-18 sampai 2026-12-24 | Claude | [PAW] [KKS] Server produksi, cadangan, dan pemasangan satu perintah | Batasi akses keluar; kembali ke versi sebelumnya bila gagal | `deploy/`, `compose.prod.yaml`, `lib/email/` | Pemasangan dan 78 uji peran saya jalankan di server; di lingkungan AI: tujuh keadaan pemasangan diuji |
| 2026-12-20 sampai 2026-12-25 | Claude | [PAW] [KKS] Evaluasi asisten, performa, dan keamanan | Tetapkan metode dan ambang sebelum mengukur; tulis juga yang meleset | `docs/evaluasi/`, `services/ai/tests/evaluasi/` | Semua pengukuran saya jalankan sendiri; 57 dari 60 soal sesuai; soal dan nilainya disusun AI, dan saya memeriksa sampelnya |
| 2026-12-24 | Claude | [PAW] Tampilan v1.0 dan logo | Bangun arah rancangan dan logo yang saya pilih | `app/`, `components/`, `docs/merek/` | Di lingkungan AI: semua uji unit dan peramban lulus, dan tampilan diukur pada lebar 320 sampai 2560 piksel |
| 2026-12-18 sampai 2026-12-25 | Claude | [PAW] [KRIP] [KKS] CI, keterlacakan, dependensi, dan dokumen rilis | Buat uji untuk kriteria yang baru punya bukti manual | `ci.yml`, `e2e/`, `docs/`, `package-lock.json` | Semua uji dijalankan CI di setiap pull request; audit dependensi saya jalankan sendiri |
| 2026-12-25 sampai 2026-12-26 | Claude | [KKS] Asesmen keamanan di staging | Tulis izin dan lingkup sebelum menguji | `security/` | Semua uji saya jalankan sendiri; skor risiko diusulkan AI dan saya tinjau |
| 2026-12-26 | Claude | [KRIP] Evaluasi kriptografi | Susun 16 skenario dan satu perintah uji | `EVALUASI.md`, `KEPUTUSAN.md`, `lib/crypto/sapuan-bit.test.ts` | Skenarionya saya revisi; 309 uji lulus di komputer saya dari klon bersih |
| 2026-12-26 | Claude | [PAW] [KRIP] [KKS] Perapian kode, log galat, dan dokumen | Perilaku tidak boleh berubah; log tidak memuat isi galat | `apps/web/`, `services/ai/`, `README.md`, `AI_LOG.md`, `security/` | Di lingkungan AI: kode lama dan baru memberi hasil yang sama, dan semua uji lulus |
| 2026-12-26 | Claude | [PAW] Bilah sisi yang bisa dilipat, dan waktu di log audit | Tambah tombol lipat, dan perjelas waktu UTC yang membingungkan | `components/TombolBilah.tsx`, `app/layout.tsx`, `app/globals.css`, `app/admin/audit/page.tsx` | Di lingkungan AI: uji ditulis lebih dulu, lalu semua uji lulus |
| 2026-12-26 sampai 2026-12-27 | Claude | [PAW] [KRIP] [KKS] Pengukuran akhir dan dokumen rilis v1.0 | Ukur ulang versi yang terpasang; tulis juga hasil yang janggal | `docs/`, `security/`, `README.md`, `CHANGELOG.md`, `EVALUASI.md` | Lighthouse, INP, uji keamanan, dan pertanyaan ke asisten saya jalankan sendiri di produksi; dokumennya disusun AI |
| 2026-12-27 | Claude | [PAW] [KRIP] README dan gambar panduan sesudah rilis | Cocokkan setiap klaim README dengan kode; ganti contoh percakapan | `README.md`, `README.id.md`, `docs/ciptaan/`, `docs/kriptografi/README.md` | Di lingkungan AI: langkah pemasangan dijalankan dari klon bersih sampai masuk sebagai Admin |
| 2026-12-27 | Claude | [KKS] Uji ulang kontrol dan deteksi pada rilis v1.0 di staging | Tulis skrip uji tanpa mengubah aplikasi; simpan keluaran apa adanya | `deploy/uji/`, `security/bukti/v1.0-rilis/` | Skrip saya jalankan sendiri di staging dan semua pemeriksaannya lulus; hak akses per peran dan unggahan tidak diulang; kalimat keputusan PB-01 mengikuti contoh AI |
| 2026-12-28 | Claude | [KKS] Selaraskan asesmen dan indeks bukti dengan uji ulang rilis | Perbarui bagian 8 asesmen; catat yang tidak diulang | `security/asesmen-v1.0.md`, `security/bukti/README.md` | Saya periksa diff dokumen terhadap ringkasan bukti |

## Praktikum

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-20 sampai 2026-10-30 | Claude | [PRAK] Modul 4 sampai 6: App Router, formulir, sesi, dan basis data | Pandu langkah kecil dan terapkan ke Kyrion | `docs/praktikum/modul-04.md` sampai `modul-06.md` | Kode Modul 4 dan 5 saya pasang sendiri; ketiga modul saya jalankan dan uji sendiri |
| 2026-11-06 sampai 2026-12-06 | Claude | [PRAK] Modul 7 sampai 9: debugging, REST API, dan cache | Terapkan soal modul ke kategori regulasi | `docs/praktikum/modul-07.md` sampai `modul-09.md` | API saya periksa dengan `curl`; klaim berlebihan di draf Modul 8 saya koreksi |
| 2026-12-11 sampai 2026-12-22 | Claude | [PRAK] Modul 10 sampai 12: autentikasi, keamanan, dan pengujian | Uji sebelum dan sesudah perbaikan | `docs/praktikum/modul-10.md` sampai `modul-12.md` | Akses tidak sah, injeksi, dan semua uji otomatis saya jalankan sendiri |
| 2026-12-25 | Claude | [PRAK] Modul 13 dan 14: deployment dan performa | Ukur, perbaiki, lalu ukur lagi | `docs/praktikum/modul-13.md`, `modul-14.md` | Image dan pengukuran saya jalankan sendiri; dua kesalahan kode AI ditemukan uji dan diperbaiki |
