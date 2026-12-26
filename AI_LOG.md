# Log penggunaan AI

Kyrion dikembangkan dengan bantuan Claude (Anthropic). Pembagian perannya dijelaskan di [docs/penggunaan-ai.md](docs/penggunaan-ai.md).

## Cara membaca

- **Mata kuliah.** `[PAW]` Pengembangan Aplikasi Web, `[PRAK]` Praktikum PAW, `[KRIP]` Kriptografi, `[KKS]` Keamanan Komputasi dan Siber.
- **Kolom.** Mengikuti ketentuan mata kuliah. Isi kolom prompt adalah ringkasan, bukan kutipan. Jalur berkas web dihitung dari `apps/web`, dan sebagian berkas lama sudah dihapus atau diganti sesudahnya.
- **Siapa yang menguji.** "Saya" berarti Arif Mufti Tharsa. Uji yang dijalankan Claude di mesinnya sendiri ditandai "di lingkungan AI".
- **Batas telaah.** Pada v1.0 sebagian besar kode ditulis Claude, dan tidak semuanya saya baca baris per baris saat entrinya ditulis. Yang menjaganya adalah uji otomatis, CI, dan uji manual saya.
- **Versi lengkap.** Log ini dipadatkan pada 26 Desember 2026 dari 233 entri. [Versi aslinya](https://github.com/arifmuftitharsa/kyrion/blob/4db30c0/AI_LOG.md) memuat prompt, commit, dan keluaran uji tiap entri (SHA-256 `1eac1d8ecd6e6828e17536e15e3cfde4a9ed2c218c5ef6454266db5cf380db75`).

## v0.1

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-13 | Claude | [PAW] Antarmuka v0.1 dan README | Buat tiga halaman, tujuh komponen, data sintetis, dan validasi formulir yang aksesibel | `apps/web/app/`, `components/`, `lib/`, `README.md` | Tipe, lint, dan build lulus; saya menguji formulir, papan ketik, dan zoom 200%; Lighthouse Accessibility 100 di tiga halaman |
| 2026-10-13 | Claude | [KRIP] Sidik berkas SHA-256 (F-30) | Buat komponen sidik dengan `node:crypto` beserta ujinya, lalu koreksi tabel kebutuhan yang saya tulis | `lib/crypto/fingerprint.ts`, `README.md` | 11 uji saya jalankan sendiri; kode saya baca ulang dan jelaskan dengan kata sendiri |
| 2026-10-13 | Claude | [KKS] Model ancaman dan analisis risiko | Pandu dan koreksi inventaris aset, DFD, STRIDE, dan skor risiko yang saya tulis | `security/` (empat dokumen) | Isi analisis saya tulis sendiri; temuan saya periksa dengan `git grep` dan `npm audit` |

## v0.2

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-24 | Claude | [PAW] [PRAK] Fondasi PostgreSQL dan Prisma, dan jalur baca (F-03) | Siapkan compose, skema, migrasi, dan seed tanpa membaca `.env`; tampilkan versi yang berlaku | `compose.yaml`, `prisma/`, `lib/domain/`, `lib/data/` | Data saya periksa dengan `psql`; 11 poin saya uji di browser; soft 404 dan teks duplikat saya temukan sendiri |
| 2026-10-24 | Claude | [PAW] [PRAK] CRUD regulasi dan versi Draf | Hanya Draf yang boleh diubah, dan statusnya diperiksa ulang di server | `app/admin/regulasi/`, `lib/domain/`, `components/` | Uji manual tambah, ubah, hapus, dan penolakan Zod saya jalankan sendiri; saya menemukan bug slug seed dan format tanggal |
| 2026-10-24 sampai 2026-10-25 | Claude | [PAW] Header, judul 404, dan halaman galat | Perbaiki header saat login, dan tampilkan pesan ramah saat basis data mati | `components/SiteHeader.tsx`, `app/not-found.tsx`, `app/error.tsx` | Saya mematikan basis data di mode produksi: pesan ramah tampil, dan pulih sesudah basis data hidup |
| 2026-10-25 | Claude | [PAW] [PRAK] Kategori dan perbandingan perubahan antarversi (F-04, F-10) | Jadikan kategori dan perubahan sebagai entitas berelasi | `prisma/`, `app/admin/kategori/`, `lib/domain/banding.ts`, `lib/data/changes.ts` | Uji manual saya: relasi, penolakan hapus, cascade, dan versi terkunci; 106 uji Vitest lulus |
| 2026-10-25 | Claude | [PAW] [KRIP] [KKS] Akun Admin dan berkas PDF versi (F-05, F-12, F-20) | Kata sandi di-hash scrypt; PDF divalidasi dan sidiknya dicocokkan saat diunduh | `lib/crypto/`, `lib/penyimpanan.ts`, `lib/unduhan-pdf.ts`, `lib/sesi.ts` | Tujuh skenario unggah dan unduh saya jalankan sendiri; dua bug ditemukan dan diperbaiki sebelum commit |
| 2026-10-24 sampai 2026-10-25 | Claude | [PAW] Rencana, skenario uji, dan dokumentasi Tugas 2 | Petakan ketentuan tugas ke Kyrion, susun skenario, lalu tulis dari hasil uji saya | `README.md`, `docs/tugas-2/` | 20 skenario, 4 penolakan Zod, dan tangkapan layarnya saya kerjakan sendiri; satu kejadian 500 di skenario 16 belum diketahui sebabnya |
| 2026-11-01 | Claude | [KRIP] Tag HMAC untuk catatan versi (F-31) | Bandingkan HMAC, AEAD, dan tanda tangan; bangun modulnya sesuai rancangan yang saya setujui | `lib/crypto/`, `lib/integritas-versi.ts`, `prisma/` (skrip kunci dan backfill), `KEPUTUSAN.md`, `docs/kriptografi/` | Tiap edit saya setujui; 192 uji lulus; migrasi, skrip, dan uji manual M-01 sampai M-08 saya jalankan sendiri; nilai acuan dari vektor RFC 4231 dan implementasi Python terpisah |
| 2026-11-01 | Claude | [KKS] VM staging, container yang diperkeras, dan uji akses | Pandu hardening, pemindaian, dan uji akses satu langkah per pesan | `apps/web/Dockerfile`, `compose.vm.yaml`, `security/` | Semua perintah saya jalankan sendiri; Lynis 63 ke 77; 24 uji akses; bukti dicocokkan dengan checksum |

## v0.3

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-11-12 | Claude | [PAW] Rancangan Tugas 3 dan pengaman kerja | Susun rancangan dari PRD, dan pasang hook yang menolak push dan trailer | `.gitignore`; hook Git di luar repository | Saya mencoba push dan pesan ber-trailer: keduanya ditolak |
| 2026-11-12 sampai 2026-11-13 | Claude | [PAW] API baca v1 dan spesifikasi OpenAPI (F-01 sampai F-03) | Tiga endpoint tipis dengan validasi ketat dan galat RFC 9457; rencana ditinjau sebelum disetujui | `app/api/v1/regulations/`, `lib/api/`, `docs/api/` | 251 uji lulus; saya memeriksa jawaban dengan `curl`; lint OpenAPI valid; kode ditelaah enam aspek |
| 2026-11-13 | Claude | [PAW] Status Digantikan, pengesahan, pembatalan, dan log audit (F-13 sampai F-15) | Status dihitung saat dibaca; aksi dan log audit dalam satu transaksi | `lib/domain/versi.ts`, `lib/data/`, `prisma/`, halaman sahkan dan batalkan | 291 uji lulus; skenario di browser dan isi `audit_logs` saya periksa sendiri |
| 2026-11-13 | Claude | [PAW] Login OTP email menggantikan kata sandi (F-20) | Pakai Better Auth; cocokkan tiap API dengan sumbernya; batasi domain, endpoint, dan percobaan | `lib/auth/`, `lib/email/`, `components/FormMasuk.tsx`, `prisma/` | 438 uji lulus; domain mirip, kode salah, kode kedaluwarsa, dan akun nonaktif saya uji di browser; email nyata sampai di sandbox |
| 2026-11-14 | Claude | [PAW] Kunci semua halaman dan API menurut peran | Satu fungsi keputusan akses untuk halaman dan API; tutup unduhan publik; tambah header keamanan | `lib/akses/`, `proxy.ts`, `lib/sesi.ts`, `app/`, `next.config.ts` | 487 uji lulus; saya menguji sebagai tamu, Sivitas, dan Admin; sebagian langkah saya laporkan lulus tanpa menyimpan keluarannya |
| 2026-11-14 | Claude | [PAW] Daftar sesi, pencabutan sesi, dan pengesahan lewat API | Pengguna hanya mengelola sesinya sendiri; permintaan dari Origin lain ditolak | `app/akun/sesi/`, `app/api/v1/sessions/`, `approval/route.ts`, `lib/api/origin.ts`, `docs/api/openapi.yaml` | 546 uji lulus; akses silang dan Origin salah saya uji dengan `curl` dan `psql` |
| 2026-11-15 | Claude | [KRIP] Tanda tangan Ed25519, siklus kunci, dan Verify file (F-32, F-33) | Tujuh tahap dari rancangan yang saya tetapkan; semua kegagalan harus menolak | `lib/crypto/`, `lib/data/pengesahan.ts`, `prisma/kelola-kunci.ts`, `app/admin/verifikasi/`, `KEPUTUSAN.md` | 679 uji lulus; 14 probe `psql`, buat, putar, dan cabut kunci, serta PDF yang diubah satu byte saya uji sendiri |
| 2026-11-15 | Claude | [PAW] Galat API, uji negatif akses, dan dokumen keamanan | Uji setiap peran dan objek milik orang lain, lalu tulis hasilnya dari bukti | `lib/api/`, `lib/akses/`, `security/uji-akses-v0.3.ps1`, `docs/keamanan.md` | 892 uji lulus; lima tahap uji dinamis saya jalankan tanpa kegagalan; dua uji sengaja dibuat gagal untuk membuktikan ujinya bekerja |
| 2026-11-21 sampai 2026-11-22 | Claude | [KKS] Kontrol server staging: firewall, TLS, rahasia, peran basis data, dan cadangan | Pasang kontrol satu per satu, dengan bukti sebelum dan sesudah serta uji negatif | `compose.vm.yaml`, `deploy/`, `security/` | Semua perintah saya jalankan sendiri: hanya port 22, 80, dan 443 terbuka; 17 uji peran lulus; temuan gitleaks dari 3 menjadi 0 |
| 2026-11-25 | Claude | [KKS] Log terpusat dan deteksi D-1 sampai D-3 | Tulis konfigurasi, aturan deteksi, dan simulasinya; analisis hanya dari bukti | `security/monitoring/`, `security/detection/`, `deploy/uji/` | Saya menjalankan simulasinya: ketiga serangan memicu peringatan |
| 2026-11-25 sampai 2026-11-26 | Claude | [KKS] Respons insiden, kelangsungan layanan, dan perbaikan cadangan | Susun playbook dan latihan; telusuri sebab cadangan terjadwal gagal | `security/playbooks/`, `security/bcp.md`, `security/ir-plan.md`, `deploy/backup/backup.sh` | Jawaban latihan dari saya; tiga uji cadangan dan pemulihan saya jalankan di VM; PB-02 dan PB-03 belum dilatih |
| 2026-11-26 | Claude | [PAW] [KRIP] [KKS] Mencocokkan dokumen dengan bukti sebelum pengumpulan | Koreksi klaim yang berlebihan; hanya fakta dari bukti | `KEPUTUSAN.md`, `docs/`, `security/`, `verifikasi-berkas.test.ts`, `next` 16.4.6 | Uji, build, dan audit dependensi saya jalankan sendiri; sebagian dokumen belum saya tinjau saat dicatat |

## v1.0

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-12-10 sampai 2026-12-11 | Claude | [PAW] [KRIP] [KKS] Skema v1.0 dan pengindeks dokumen (F-44) | Satu commit per giliran; dokumen diverifikasi sebelum diindeks | `prisma/`, `deploy/db/`, `services/ai/kyrion_indexer/` | Saya menjalankan 17 uji SQL, 73 uji peran, 325 uji Python, dan 48 uji integrasi PostgreSQL |
| 2026-12-17 | Claude | [PAW] Riset dan keputusan arsitektur asisten | Bandingkan pilihan ADK, Gemini, dan server; cek klaim ke sumbernya | `docs/arsitektur.md`, `docs/adr/` | Klaim kunci dicek ke dokumentasi dan kode pustaka; satu klaim terbukti salah dan dibuang |
| 2026-12-17 sampai 2026-12-18 | Claude | [PAW] Layanan asisten: router, agen, validator, dan endpoint (F-40 sampai F-42, F-46) | Versi dipilih kode, kutipan diperiksa, dan log tanpa isi percakapan | `services/ai/kyrion_asisten/` | 620 uji Python lulus dengan model tiruan; uji data dan uji asap dengan Gemini saya jalankan sendiri |
| 2026-12-18 | Claude | [PAW] Halaman asisten dan batas pertanyaan (F-43, F-45) | Empat tahap: data, klien, aksi server, lalu tampilan | `app/tanya/`, `lib/asisten/`, `lib/data/` | 1.145 uji lulus; 8 uji integrasi PostgreSQL dan uji di browser saya jalankan sendiri |
| 2026-12-18 | Claude | [PAW] [KKS] Image, jaringan, dan akses keluar layanan AI | Image tanpa root dan akses keluar yang dibatasi | `services/ai/Dockerfile`, `compose.vm.yaml`, `deploy/ufw/` | Image dibangun dan diperiksa di laptop; aturan jaringan baru diuji kemudian di server |
| 2026-12-18 | Claude | [PAW] [KKS] Red team asisten: 40 kasus beku dan putaran pertama | Tulis kasus, penilai, dan runner sebelum menjalankan model; tutup celah yang ditemukan | `security/ai-red-team/`, `services/ai/tests/redteam/`, `validator.py`, `agen.py` | Saya menjalankan putarannya: 1 dari 40 serangan berhasil; 782 uji lulus; isi kasus dan kodenya belum saya baca satu per satu saat dicatat |
| 2026-12-20 | Claude | [PAW] Riwayat, hapus, dan pembacaan percakapan oleh Admin, serta halaman log audit (F-15, F-22, F-43, F-47) | Admin wajib menulis alasan dan tercatat di audit; uji ditulis lebih dulu | `app/tanya/`, `app/admin/percakapan/`, `app/admin/audit/`, `lib/data/` | 11 uji integrasi PostgreSQL, 13 langkah di browser, dan 59 uji akses saya jalankan sendiri; kodenya belum saya baca baris per baris saat dicatat |
| 2026-12-18 sampai 2026-12-22 | Claude | [PAW] Menutup peringatan Dependabot (vite, semver, mysql2) | Telusuri jalur dependensi, lalu perbarui seminimal mungkin | `package.json`, `package-lock.json`, `docs/keamanan.md` | Audit, uji, dan build saya jalankan sendiri; sisa rantai `effect` dicatat |
| 2026-12-20 sampai 2026-12-24 | Claude | [PAW] Protokol, soal, dan runner evaluasi | Tetapkan metode dan ambang sebelum data dikumpulkan; soal dan kunci disusun AI | `docs/evaluasi/`, `services/ai/tests/evaluasi/`, `ci.yml` | 30 kunci dicocokkan program dan AI kedua; saya memeriksa 7 kunci dengan PDF, semuanya cocok |
| 2026-12-22 sampai 2026-12-23 | Claude | [PAW] [KKS] Server produksi: HTTPS, email, dan akses keluar | Rencana dulu; staging tidak diubah | `deploy/`, `compose.prod.yaml`, `lib/email/` | Pemasangan dan uji saya jalankan di server: 78 uji peran lulus, dan akses keluar diuji sebelum dan sesudah |
| 2026-12-23 | Claude | [PAW] Kode masuk 8 digit dan kuota bersama Sivitas | Turunkan peluang tebakan (T-11), dan batasi biaya model | `lib/auth/`, `lib/data/percobaan-tanya.ts` | Uji baru gagal lalu lulus; 32 uji integrasi PostgreSQL lulus |
| 2026-12-23 | Claude | [PAW] Pengindeks membaca tabel dan gambar (F-44) | Tabel dibaca dari selnya; gambar disalin model dengan penanda | `services/ai/kyrion_indexer/` | Di lingkungan AI: 364 baris jadwal dari 4 dokumen terbaca benar. Di produksi: 10 salinan gambar sama dengan PDF |
| 2026-12-23 | Claude | [PAW] Asisten lebih tepat menolak dan memahami waktu (F-40 sampai F-42, F-46) | Perbaiki dari temuan uji coba; instruksi diukur dengan Gemini nyata | `services/ai/kyrion_asisten/`, `lib/asisten/` | Pengukuran saya jalankan di produksi: ambang 0,40 tidak menolak satu pun dari 43 pertanyaan sah |
| 2026-12-24 | Claude | [PAW] Evaluasi putaran 1, putaran 2, dan perbaikannya | Tulis hasil apa adanya, termasuk yang meleset; aturan yang tidak menolong dicabut | `docs/evaluasi/`, `kyrion_asisten/`, `docs/keamanan.md` | Semua pengukuran saya jalankan; 57 dari 60 soal sesuai; jawaban dinilai AI dan saya memeriksa sampelnya |
| 2026-12-24 | Claude | [PAW] Tampilan v1.0 dan logo | Saya memilih arah rancangan dan logonya; AI membangunnya bertahap dengan uji | `app/`, `components/`, `docs/merek/` | Di lingkungan AI: 1.405 uji unit dan semua uji peramban lulus; diukur pada lebar 320 sampai 2560 piksel |
| 2026-12-24 | Claude | [PAW] [KRIP] [KKS] Keterlacakan, uji di CI, dan dokumen rilis | Buat uji untuk kriteria yang baru punya bukti manual | `docs/keterlacakan.md`, `ci.yml`, `e2e/`, `LICENSE`, `ATTRIBUTION.md`, `CHANGELOG.md`, `docs/ciptaan/` | Di lingkungan AI: enam perlindungan yang sengaja dirusak membuat uji gagal; semua uji diulang CI |
| 2026-12-24 | Claude | [PAW] [KKS] Cadangan produksi, pemasangan satu perintah, dan indeks otomatis | Kembali ke image sebelumnya bila gagal | `deploy/pasang.sh`, `deploy/backup/`, `compose.prod.yaml` | Di lingkungan AI: tujuh keadaan pemasangan diuji dengan server tiruan |
| 2026-12-25 | Claude | [PAW] Pemeriksaan kelengkapan dan ukur ulang kandidat rilis | Cocokkan rubrik dengan repository, lalu perbaiki yang tertinggal | `docs/`, `compose.prod.yaml`, `app/api/v1/vitals/` | Saya memasang `6996914` dan menjalankan 40 pengukuran Lighthouse, 20 pengukuran INP, dan 19 pemeriksaan keamanan |
| 2026-12-25 sampai 2026-12-26 | Claude | [KKS] Asesmen keamanan v1.0 di staging | Tulis izin dan lingkup lebih dulu, lalu uji satu langkah per pesan | `security/`, `docs/keamanan.md` | Semua uji saya jalankan sendiri, termasuk yang diulang karena cara ujinya salah; skor diusulkan AI dan saya tinjau |
| 2026-12-26 | Claude | [KRIP] Evaluasi kriptografi v1.0 | Susun 16 skenario dan satu perintah uji; kode aplikasi tidak diubah | `EVALUASI.md`, `KEPUTUSAN.md`, `sapuan-bit.test.ts`, `package.json` | Skenario saya tinjau dan revisi; dijalankan di komputer saya dari klon bersih: 309 uji lulus, 3 dilewati |
| 2026-12-26 | Claude | [PAW] Perapian kode sebelum rilis | Buang berkas sisa, seragamkan format, pecah fungsi rumit; perilaku tidak boleh berubah | `apps/web/`, `services/ai/`, `ci.yml` | Di lingkungan AI: kode lama dan baru memberi hasil sama pada ratusan ribu masukan acak; 1.446 uji unit, 32 integrasi, 150 peramban, dan 1.050 uji Python lulus |
| 2026-12-26 | Claude | [PAW] [KKS] Log galat tanpa pesan dan stack (T-22) | Catat nama dan kode galat saja; tulis apa adanya yang belum tertutup | `lib/log/galat.ts`, `lib/prisma.ts`, `eslint.config.mjs`, `security/` | Di lingkungan AI: uji gagal di kode lama lalu lulus; log diperiksa dengan basis data mati |
| 2026-12-26 | Claude | [PAW] [KRIP] README dua bahasa dan log ini dipadatkan | Pisahkan keadaan v1.0 dari arsip tugas; padatkan log tanpa menyembunyikan pemakaian AI | `README.md`, `README.id.md`, `docs/`, `AI_LOG.md` | Di lingkungan AI: semua tautan ada; setiap tanggal dan mata kuliah di log lama masih tercakup |

## Praktikum

| tanggal | alat | tujuan | prompt ringkas | bagian kode terdampak | verifikasi |
|---|---|---|---|---|---|
| 2026-10-20 | Claude | [PRAK] Modul 4: App Router | Pandu langkah kecil dan terapkan ke Kyrion | `app/masuk/`, `app/regulasi/`, `docs/praktikum/modul-04.md` | Kode saya tempel, jalankan, dan uji sendiri dengan `curl` dan DevTools |
| 2026-10-23 | Claude | [PRAK] Modul 5: formulir, validasi, dan sesi | Beri kode lengkap per berkas beserta penjelasannya | `lib/skema.ts`, `lib/sesi.ts`, `app/admin/regulasi/`, `proxy.ts`, `docs/praktikum/modul-05.md` | 11 kasus uji, cookie palsu, dan logout saya uji sendiri |
| 2026-10-24 sampai 2026-10-30 | Claude | [PRAK] Modul 6: basis data | Periksa jawaban saya, lalu bantu skrip rollback dan drafnya | `prisma/demo-rollback.ts`, `docs/praktikum/modul-06.md` | Seed, RESTRICT, dan rollback saya jalankan sendiri |
| 2026-11-06 sampai 2026-11-08 | Claude | [PRAK] Modul 7: debugging | Terapkan galat dari modul ke Kyrion, lalu pandu perbaikannya | `app/admin/kategori/actions.ts`, `docs/praktikum/modul-07.md` | Bukti sebelum dan sesudah saya ambil sendiri dari commit masing-masing |
| 2026-11-27 | Claude | [PRAK] Modul 8: REST API kategori | Satu tugas per prompt, didahului pemeriksaan kode | `app/api/v1/categories/`, `lib/api/validasi.ts`, `docs/api/`, `docs/praktikum/modul-08.md` | Saya memeriksa tiap endpoint dengan `curl` dan mengoreksi draf yang klaimnya berlebihan |
| 2026-12-06 | Claude | [PRAK] Modul 9: uji handler kategori | Turunkan kasus uji dari selisih kode, skema, dan OpenAPI | `app/api/v1/categories/route.test.ts` | Berkasnya saya baca seluruhnya; batas sengaja saya ubah dan ujinya gagal seperti seharusnya |
| 2026-12-06 | Claude | [PRAK] Modul 9: cache daftar kategori | Coba Cache Components, lalu pakai cara yang tidak merusak status 404 | `lib/cache/kategori.ts`, `lib/data/categories.ts` | Percobaan ditolak karena 404 berubah menjadi 200; log menunjukkan cache terisi dan dibersihkan |
| 2026-12-06 | Claude | [PRAK] Modul 9: koleksi Bruno dan lint OpenAPI | Tambah pemeriksaan jenis konten galat | `docs/api/bruno/`, `docs/api/catatan-desain.md` | 19 permintaan dan 24 uji lulus sesudah satu perbaikan |
| 2026-12-11 | Claude | [PRAK] Modul 10: autentikasi dan kepemilikan | Baca kode tanpa mengubahnya, lalu susun draf dan diagram | `docs/praktikum/modul-10.md` | Akses tidak sah saya uji dengan `curl`; filter kepemilikan yang dirusak membuat uji gagal |
| 2026-12-15 | Claude | [PRAK] Modul 11: lab keamanan | Uji per kategori OWASP, dan tambah log keamanan | `lib/log/keamanan.ts`, `next.config.ts`, `docs/praktikum/modul-11.md` | IDOR, injeksi SQL, XSS, dan batas laju saya uji sebelum dan sesudah perbaikan |
| 2026-12-22 | Claude | [PRAK] Modul 12: pengujian otomatis | Siapkan Vitest, Playwright, dan basis data uji | `vitest.config.mts`, `playwright.config.ts`, `e2e/`, `docs/praktikum/modul-12.md` | Saya menjalankan semua uji: 1.246 uji Vitest dan 9 uji peramban lulus |
| 2026-12-25 | Claude | [PRAK] Modul 13: pemeriksaan kesehatan dan image standalone | Lengkapi yang belum ada, sesuai lingkup soal | `app/api/health/`, `Dockerfile`, `docs/praktikum/modul-13.md` | Image saya bangun di laptop: jawaban 200 berubah menjadi 503 saat basis data dihentikan |
| 2026-12-25 | Claude | [PRAK] Modul 14: optimasi performa | Ukur, optimalkan, lalu ukur lagi | `app/admin/audit/`, `app/api/v1/vitals/`, `docs/praktikum/modul-14.md` | Pengukuran saya jalankan di laptop dan produksi; dua kesalahan kode AI ditemukan uji dan diperbaiki |

## Yang saya ubah atau pelajari dari keluaran AI

### Tugas 1 (v0.1)

**Yang saya pelajari dari kode:**
- Hanya `VerifyForm` yang memakai `"use client"`, karena hanya komponen itu yang butuh interaktivitas di browser (state input dan penanganan submit). Komponen lain tetap Server Component supaya JavaScript yang dikirim ke browser lebih sedikit.
- `params` dan `searchParams` harus di-`await` karena di Next.js versi terbaru keduanya bertipe Promise; tanpa `await`, nilainya belum bisa dipakai langsung.
- Di beranda, kartu tampil 1 kolom karena `grid` tanpa `grid-cols` hanya punya satu kolom. `md:grid-cols-2` aktif mulai 768 px dan `lg:grid-cols-3` mulai 1024 px. Di 1280 px syarat `md:` dan `lg:` sama-sama terpenuhi, dan `lg:` yang berlaku karena mobile-first memakai `min-width`.
- `Buffer.from(x, "hex")` tidak error pada input hex yang rusak, melainkan membuang karakter yang tidak valid. Karena itu format divalidasi dulu dengan regex sebelum `timingSafeEqual`, yang melempar galat kalau panjang buffer berbeda.

**Yang saya ubah sendiri:** menambahkan `.claude/` ke `.gitignore`, memperbaiki nama berkas tangkapan layar, menambahkan script `test`, dan menyelaraskan versi `@types/node` agar Vitest terpasang.

### Tugas 2 (v0.2)

**Yang saya pelajari dari kode dan pengujian:**
- **Server Action adalah endpoint publik.** Validasi di browser hanya kenyamanan dan bisa dimatikan dengan `noValidate`. Yang benar-benar menjaga adalah Zod di server, dan saya membuktikannya lewat uji Z1 dan Z3.
- **Tampilan bisa basi, server tidak boleh.** Penghapusan versi memakai `deleteMany` dengan syarat status `DRAF`, lalu memeriksa jumlah baris yang terhapus. Jika status sudah berubah setelah halaman dibuka, server menolak. Pola ini mencegah masalah *time of check to time of use*.
- **Keunikan bisa bergantung pada konteks.** Nomor versi unik per regulasi memakai unique gabungan `(regulation_id, version_number)`, bukan unique satu kolom. Pelanggarannya muncul sebagai galat Prisma P2002 dan diterjemahkan menjadi pesan di kolom nomor versi.
- **Dua lapis penjagaan relasi.** Aplikasi menolak penghapusan regulasi yang masih punya versi, dan foreign key `ON DELETE RESTRICT` menjadi lapis kedua di basis data.
- **Tanggal punya tiga lapisan.** Penyimpanan memakai `date` untuk tanggal dan `timestamptz` (UTC) untuk stempel waktu; tampilan memakai nama bulan; masukan tidak boleh bergantung pada bahasa browser.
- **`loading.tsx` dapat menyebabkan soft 404.** Streaming dimulai sebelum `notFound()` dipanggil, sehingga status HTTP sudah terkunci 200.
- **Galat untuk pengguna berbeda dengan galat untuk developer.** Pengguna hanya melihat kode `digest`; pesan lengkap (misalnya P1001) hanya ada di log server.
- **Prisma 7 tidak menjalankan `generate` dan seed secara otomatis** setelah `migrate dev`, sehingga keduanya dijalankan eksplisit.

**Yang saya ubah atau lakukan sendiri:**
- Mengisi berkas `.env` dan `.env.local` sendiri, tanpa membagikan isinya ke AI.
- Mengambil dan menamai 20 tangkapan layar bukti, lalu mengganti bukti skenario 6 yang identik dengan skenario 5.
- Memperbaiki baris skenario 6 di README dan membuat commit dokumentasi kecil sendiri (`86f5bb0`, `be5f001`).
- Menjalankan dan menghentikan server produksi untuk uji halaman galat, serta membatasinya ke `127.0.0.1` agar tidak terbuka ke jaringan lokal.

### Tugas 2 Kriptografi (krip-0.2, F-31)

**Yang saya ubah atau lakukan sendiri:**
- Menyetujui setiap edit satu per satu.
- Menjalankan migrasi, uji otomatis, dan seluruh uji manual sendiri.
- Membuat berkas kunci dan cadangannya di luar repo dan mengisi `.env.local` sendiri tanpa membagikan isinya.
- Membuat commit sendiri.

### Tugas 2 KKS (sec-0.2)

**Yang saya ubah atau lakukan sendiri:**
- Menyetujui keputusan lingkup (kunci HMAC lewat secrets, `storage/` sebagai volume bernama, binding `127.0.0.1` dengan dua bukti, akun pribadi tidak masuk grup docker) sebelum pekerjaan dimulai.
- Membuat VM, menjalankan semua perintah hardening, Lynis, build image, pemindaian Trivy, SBOM, dan semua uji akses sendiri, lalu menyalin buktinya ke laptop dan memeriksa checksum-nya.
- Memasukkan cookie sesi dan kata sandi admin uji lewat cara tersembunyi (papan klip dan `Read-Host -AsSecureString`) tanpa menempelkannya ke percakapan; mengisi kalimat observasi uji A-N7 dengan kata-kata sendiri.
- Memeriksa setiap perubahan pada berkas Tugas 1 dengan `git diff --stat` (hanya sisipan, tanpa penghapusan).

**Koreksi atas keluaran AI yang saya tangkap:**
- Tautan unduhan ISO dan versi ISO yang diberikan AI keliru, dan sintaks `hostonlynet` untuk VirtualBox di Windows tidak valid; keduanya saya laporkan dan diganti.
- Dugaan awal AI tentang penyebab SSH yang putus-putus sebagian salah; log kernel menunjukkan VM mengalami henti sementara dari sisi host.
- Saya memeriksa bahwa pemindaian "sebelum" dan "sesudah" memakai filter keparahan yang sama sebelum membandingkannya, dan bukti pemindaian diambil ulang karena image dibangun ulang setelah pemindaian pertama.

### Praktikum Modul 8

Saya mengoreksi bagian draf yang memuat klaim verifikasi berlebihan dan contoh respons yang tidak sesuai dengan eksekusi nyata, serta mengganti koleksi Bruno dengan curl.exe karena Bruno belum terpasang.

Melalui proses verifikasi mandiri terhadap seluruh endpoint kategori, saya mempelajari bahwa setiap kode dan dokumentasi hasil generasi AI tetap wajib divalidasi langsung di lingkungan lokal, termasuk dalam mengatasi kendala quoting JSON pada PowerShell dengan menyimpan payload ke berkas terpisah serta memastikan format kredensial dan keutuhan cookie sesi agar pengujian API berjalan akurat.