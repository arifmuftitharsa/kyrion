<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/merek/kyrion-logo-gelap.svg">
    <img src="docs/merek/kyrion-logo.svg" alt="Kyrion" width="240" height="48">
  </picture>
</h1>

Kyrion, dari kata Yunani *kyrion* yang berarti "yang sah, yang berlaku", adalah aplikasi web yang membantu sivitas akademika Universitas Pertamina mengetahui ketentuan resmi mana yang sedang berlaku, apa yang berubah antarversi, dan apakah sebuah dokumen regulasi asli.

> Status: **kandidat rilis v1.0**, berjalan di https://kyrion.app (khusus akun kampus Universitas Pertamina). Riwayat rilis ada di [CHANGELOG.md](CHANGELOG.md). Rilis sebelumnya: `v0.3`, `v0.2`, dan `v0.1`.

![Asisten Kyrion menjawab pertanyaan beserta sumbernya](docs/ciptaan/panduan/tanya.png)

*Contoh dengan data sintetis. Gambar halaman lain ada di [panduan penggunaan](docs/ciptaan/panduan-penggunaan.md).*

## Daftar Isi

- [Permasalahan](#permasalahan)
- [Sasaran Pengguna](#sasaran-pengguna)
- [Fitur](#fitur)
- [Asisten Tanya-Jawab (v1.0)](#asisten-tanya-jawab-v10)
- [Dokumen v1.0](#dokumen-v10)
- [Teknologi](#teknologi)
- [Arsitektur](#arsitektur)
- [Struktur Aplikasi](#struktur-aplikasi)
- [Cara Menjalankan](#cara-menjalankan)
- [Tugas 2 (v0.2): PostgreSQL, Prisma, dan CRUD Admin](#tugas-2-v02-postgresql-prisma-dan-crud-admin)
- [Tugas 3 (v0.3): API, autentikasi OTP, dan keamanan](#tugas-3-v03-api-autentikasi-otp-dan-keamanan)
- [Bukti Tugas 1](#bukti-tugas-1)
- [Kriptografi (Tugas 1)](#kriptografi-tugas-1)
- [Kriptografi: krip-0.2 (F-31)](#kriptografi-krip-02-f-31)
- [Kriptografi: krip-0.3 (F-32, F-33)](#kriptografi-krip-03-f-32-f-33)
- [Kriptografi: v1.0](#kriptografi-v10)
- [Dokumen Teknis Praktikum PAW](#dokumen-teknis-praktikum-paw)
- [Penggunaan AI](#penggunaan-ai)

## Permasalahan

Regulasi kampus dirilis sebagai berkas PDF terpisah yang direvisi setiap tahun akademik. Berkas-berkas itu tidak disertai riwayat versi, tanggal berlaku, maupun bukti keabsahan. Akibatnya mahasiswa berisiko mengikuti ketentuan yang sudah tidak berlaku.

## Sasaran Pengguna

| Peran | Kebutuhan |
|---|---|
| Sivitas (mahasiswa, dosen, dan staf yang sudah masuk) | Melihat daftar regulasi, versi yang berlaku, dan riwayat versi, serta bertanya ke asisten. |
| Admin Akademik | Mengelola regulasi dan versi, mengunduh berkas PDF versi, dan membandingkan versi. |

Catatan: sejak v0.3 aplikasi hanya untuk akun yang sudah masuk. Tamu yang membuka halaman diarahkan ke `/masuk`, dan API v1 menjawab 401, kecuali pencatat performa `POST /api/v1/vitals`. Masuk memakai kode OTP yang dikirim ke email kampus (`universitaspertamina.ac.id` atau `student.universitaspertamina.ac.id`), tanpa kata sandi. Email kampus yang sah yang meminta kode untuk pertama kali otomatis menjadi akun berperan Sivitas; peran Admin diberikan lewat seed. Peran dan status aktif akun dibaca ulang dari tabel `users` pada setiap permintaan, sehingga akun nonaktif langsung kehilangan akses.

## Fitur

**Halaman untuk akun yang sudah masuk (Sivitas dan Admin)**

1. **Daftar regulasi dengan pencarian dan filter kategori** (`/`). Hanya untuk akun yang sudah masuk. Satu baris satu regulasi: nama, deskripsi, kategori, nomor versi yang berlaku, dan tanggal mulai berlakunya. Versi berlaku dihitung dari tanggal hari ini (WIB); regulasi tanpa versi menampilkan "Belum ada versi". Daftar tersaring sambil mengetik. Saringannya disimpan di alamat halaman (`?cari=` dan `?kategori=`), sehingga bertahan saat tombol Kembali ditekan dan tetap jalan tanpa JavaScript. Kategori yang tidak dikenal diabaikan.
2. **Detail regulasi dengan riwayat versi** (`/regulasi/[slug]`). Bagian atas menampilkan versi yang berlaku hari ini, rentang berlakunya, dan letak hari ini di antara versi sebelum dan sesudahnya. Riwayat versi diurutkan dari yang terbaru, dan hanya versi berstatus **Sah** atau **Digantikan** yang ditampilkan; status dibedakan dengan warna, ikon, dan teks, dan versi yang belum berlaku diberi keterangan "Mulai berlaku". Slug yang tidak ada menampilkan halaman 404. Sivitas melihat metadata dan riwayat versi saja: tanpa ringkasan perubahan, tanpa unduhan PDF, dan tanpa Bandingkan versi. Admin melihat halaman yang sama dengan **Download PDF** pada tiap versi berberkas (`/admin/regulasi/[slug]/versi/[versionId]/berkas`; hash dan tag integritas diperiksa sebelum dikirim) dan bagian **Bandingkan versi** (`?dari=&ke=`) bila regulasi punya minimal dua versi. Sivitas yang membuka halaman `/admin/**` mendapat 404, dan unduh berkas admin menjawab 403 bagi Sivitas serta 401 bagi tamu.
3. **Verify file (Admin)** (`/admin/verifikasi`). Halaman hanya untuk Admin. Admin mengunggah PDF (maksimal 10 MB, magic bytes `%PDF-`); server menghitung SHA-256 dan mencocokkannya dengan catatan versi, lalu memeriksa tag integritas dan tanda tangan pengesahan terhadap keyring. Hasilnya: asli dan sah, asli dan digantikan, atau tidak cocok. Berkas tidak disimpan. `/verifikasi` publik sudah tidak ada.

**Masuk dan halaman admin**

4. **Masuk dengan kode OTP** (`/masuk`). Pengguna mengisi email kampus, lalu memasukkan kode 8 digit yang dikirim ke email (berlaku 5 menit, maksimal 3 percobaan; permintaan kode dibatasi jeda dan batas laju). Tanpa kata sandi. Email di luar dua domain kampus ditolak dan akun nonaktif tidak dapat membuat sesi. Sesi berlaku 7 hari. Bilah sisi menampilkan New chat, Regulations, dan riwayat percakapan bagi semua pengguna, serta lima menu tambahan bagi Admin; Active sessions dan Sign out ada di menu akun.
5. **Manage regulations** (`/admin/regulasi`). Daftar semua regulasi beserta jumlah versinya; tambah, ubah, dan hapus regulasi. Kategori dipilih dari tabel kategori. Slug dibuat server dari nama, dan hanya regulasi tanpa versi yang dapat dihapus.
6. **Versi regulasi** (`/admin/regulasi/[slug]/versi`). Daftar semua versi dengan keempat status (Draf, Sah, Digantikan, Dibatalkan). Versi baru selalu Draf, dan hanya Draf yang dapat diubah atau dihapus. Tanggal mulai berlaku diisi lewat tiga kolom (tanggal, nama bulan, tahun). Form versi menerima unggah PDF opsional (maksimal 10 MB, divalidasi dengan magic bytes `%PDF-`); daftar menampilkan unduhan PDF dan jumlah perubahan tiap versi. Admin dapat mengesahkan versi Draf (syarat: berkas lengkap dan tanggal berlaku belum dipakai versi sah lain) atau membatalkannya lewat UI, keduanya dicatat di log audit. Versi yang disahkan masuk antrean indeks asisten, dan statusnya tampil di daftar ini.
7. **Categories** (`/admin/kategori`). Tambah, ganti nama, dan hapus kategori. Slug dibuat server dari nama sehingga nama serupa (beda huruf besar-kecil atau spasi) ditolak, dan hanya kategori tanpa regulasi yang dapat dihapus.
8. **Changes** (`/admin/regulasi/[slug]/versi/[versionId]/perubahan`). Mencatat butir perubahan sebuah versi: deskripsi, sumber (Changelog atau Perbandingan), dan halaman opsional. Hanya versi Draf yang perubahannya dapat ditambah, diubah, atau dihapus; versi Sah, Digantikan, dan Dibatalkan terkunci.

Semua masukan admin divalidasi di server dengan Zod, dengan galat per field. Aturan dan hasil uji ada di bagian Tugas 2.

**Percakapan dan audit (v1.0)**

9. **New chat dan percakapan** (`/tanya`, `/tanya/[id]`). Asisten tanya-jawab dengan sitasi; lihat bagian berikutnya. Percakapan milik pengguna ada di bilah sisi, dikelompokkan menurut waktu, dan bisa dibuka atau dihapus dari sana. Bila asisten gagal menjawab, pertanyaannya kembali ke kotak tulis.
10. **User chats (Admin)** (`/admin/percakapan`). Admin dapat membuka isi percakapan hanya dengan alasan wajib, dan pembukaannya tercatat di log audit. Pengguna diberi tahu soal ini. Percakapan bisa disembunyikan dari semua Admin; pemiliknya tetap melihatnya.
11. **Audit log (Admin)** (`/admin/audit`). Baca saja, 200 entri terbaru, dikelompokkan per hari dalam WIB. Waktu UTC dan kode aslinya ada di rincian setiap entri.
12. **Active sessions** (`/akun/sesi`, dari menu akun). Daftar dan pencabutan sesi milik sendiri.

**Batasan:**
- Lingkungan pengembangan memakai **data sintetis** (fiktif) dari seed `apps/web/prisma/seed.ts`. Dokumen regulasi asli hanya ada di produksi dan tidak disertakan di repository.
- **Belum ada** penggantian peran akun lewat UI (F-48) maupun perbandingan perubahan otomatis (butir perubahan dicatat manual oleh Admin).
- CSP masih memakai `'unsafe-inline'` untuk skrip. Daftar lengkap risiko tersisa ada di [docs/keamanan.md](docs/keamanan.md).

## Asisten Tanya-Jawab (v1.0)

Asisten menjawab pertanyaan berbahasa sehari-hari hanya dari versi regulasi yang berlaku, lalu menyebut dokumen, versi, dan bagiannya (misalnya pasal).

```mermaid
flowchart LR
  P[Pertanyaan] --> W[apps/web: sesi, kepemilikan, batas laju]
  W --> R[Router: tanggal acuan dan versi berlaku]
  R -->|di luar cakupan| T[Tolak]
  R -->|waktu tidak jelas| B[Tanya balik]
  R -->|ada potongan relevan| G[Agen: tool baca saja]
  G --> V[Validator sitasi]
  V -->|kutipan tidak cocok| T
  V -->|sah| J[Jawaban dan sumber]
```

- Versi yang berlaku ditentukan kode, bukan model. Asisten tidak membandingkan dua versi.
- Setiap kutipan dicocokkan dengan potongan dokumen. Jawaban yang sumbernya tidak bisa dipastikan tidak ditampilkan.
- Agen hanya memegang tool baca, dan layanannya tidak bisa diakses dari internet.
- Batas pertanyaan: 3 per menit, dan 10 (Sivitas) atau 20 (Admin) per 24 jam, dengan batas gabungan 100 per 24 jam untuk semua Sivitas.
- Pertanyaan dikirim ke Gemini API tanpa identitas pengguna. Jangan mengetik data pribadi.

Layanannya ada di `services/ai` (Python, FastAPI, Google ADK). Rancangannya di [docs/arsitektur.md](docs/arsitektur.md), dan cara menjalankannya di [services/ai/README.md](services/ai/README.md).

## Dokumen v1.0

| Dokumen | Isi |
|---|---|
| [docs/kebutuhan.md](docs/kebutuhan.md) | Kebutuhan bernomor dan kriteria penerimaan |
| [docs/keterlacakan.md](docs/keterlacakan.md) | Matriks keterlacakan: kebutuhan, fitur, kriptografi, kontrol keamanan, uji, dan hasilnya |
| [docs/arsitektur.md](docs/arsitektur.md), [docs/adr/](docs/adr/README.md) | Arsitektur, kontrak antarkomponen, dan keputusan rancangan |
| [docs/api/openapi.yaml](docs/api/openapi.yaml) | Spesifikasi API |
| [docs/keamanan.md](docs/keamanan.md), [security/](security/) | Matriks akses, pemetaan OWASP, model ancaman, dan bukti |
| [docs/evaluasi/README.md](docs/evaluasi/README.md) | Hasil evaluasi empat dimensi, protokolnya, dan temuan yang diperbaiki |
| [deploy/README-produksi.md](deploy/README-produksi.md) | Deployment produksi |
| [docs/ciptaan/panduan-penggunaan.md](docs/ciptaan/panduan-penggunaan.md) | Panduan penggunaan bergambar untuk Sivitas dan Admin |
| [docs/ciptaan/README.md](docs/ciptaan/README.md) | Berkas pencatatan ciptaan |
| [docs/merek/README.md](docs/merek/README.md) | Arti logo, berkas, dan warnanya |
| [CHANGELOG.md](CHANGELOG.md), [ATTRIBUTION.md](ATTRIBUTION.md), [LICENSE](LICENSE), [AI_LOG.md](AI_LOG.md) | Riwayat rilis, atribusi, lisensi, dan log AI |

## Teknologi

Versi terpasang, sesuai `apps/web/package-lock.json` dan `services/ai/requirements.lock`.

| Teknologi | Versi | Peran |
|---|---|---|
| Node.js | 24 LTS (dipakai pada v24.19.0) | Runtime |
| Next.js (App Router) | 16.4.6 | Kerangka web, Server Component, dan Server Action |
| React / React DOM | 19.3.1 | Antarmuka |
| TypeScript | 5.9.3 | Bahasa |
| Tailwind CSS | 4.3.3 | Gaya |
| PostgreSQL + pgvector | 18 (image `pgvector/pgvector`, dipatok digest) | Basis data dan pencarian vektor |
| Better Auth | 1.7.22 | Login OTP dan sesi |
| Python, FastAPI | 3.14, 0.168.1 | Layanan AI |
| Google ADK, google-genai | 2.16.0, 3.9.0 | Agen dan klien Gemini |
| Nginx, Let's Encrypt | lihat `compose.vm.yaml` | HTTPS produksi |
| Docker Compose | v5.6.1 (dipakai pada pengembangan) | Menjalankan PostgreSQL lewat `compose.yaml` |
| Prisma ORM (+ `@prisma/adapter-pg`) | 7.10.1 | Skema, migrasi, dan akses data |
| Zod | 4.6.7 | Validasi di server |
| Vitest, Playwright | 5.0.4, 1.66.1 | Uji unit, integrasi, dan ujung ke ujung |
| tsx | 4.23.15 | Menjalankan seed |
| ESLint (`eslint-config-next`) | 9.39.5 (16.4.2) | Lint |

## Arsitektur

Kyrion terdiri atas aplikasi web (Next.js), layanan asisten dan indexer (Python), dan PostgreSQL dengan pgvector. Di produksi semuanya berjalan di satu server, dan hanya Nginx yang terbuka ke internet. Keaslian dokumen dijaga `apps/web/lib/crypto` (Kriptografi), dan kontrol keamanan servernya ada di `deploy/` dan `security/` (KKS).

Gambar komponen, kontrak antarkomponen, dan akibatnya bila salah satu gagal ada di [docs/arsitektur.md](docs/arsitektur.md).

## Struktur Aplikasi

```
kyrion/
├── compose.yaml                    # PostgreSQL 18 (Docker Compose), port 127.0.0.1:5433
├── .env.example                    # Contoh POSTGRES_* untuk compose.yaml
├── AI_LOG.md                       # Log penggunaan AI
├── CHANGELOG.md, ATTRIBUTION.md, LICENSE
├── compose.vm.yaml, compose.prod.yaml  # Deployment VM dan produksi
├── docs/                           # Kebutuhan, arsitektur, ADR, API, keamanan, evaluasi, kriptografi, praktikum, dan logo (merek/)
├── security/                       # Inventaris aset, DFD, model ancaman, register risiko, dan bukti
├── deploy/                         # Nginx, certbot, peran basis data, egress, dan cadangan
├── services/ai/                    # Asisten (kyrion_asisten) dan indexer (kyrion_indexer), Python
└── apps/web/
    ├── app/
    │   ├── layout.tsx              # Kerangka halaman: lang="id", tautan lewati, Kerangka (bila sudah masuk), <main id="konten">
    │   ├── page.tsx                # Beranda: daftar regulasi, pencarian, dan filter kategori
    │   ├── error.tsx               # Halaman galat ramah (mis. basis data tidak terjangkau)
    │   ├── not-found.tsx           # Halaman 404 global
    │   ├── globals.css             # Token warna, huruf, dan ukuran; gaya isian formulir dan menu popover
    │   ├── favicon.ico, icon.svg   # Ikon Kyrion
    │   ├── masuk/                  # Halaman masuk (OTP) dan Server Action masuk/keluar
    │   ├── tanya/                  # Asisten: percakapan baru dan [id]
    │   ├── akun/sesi/              # Active sessions: daftar dan cabut sesi milik sendiri
    │   ├── regulasi/               # [slug]/page.tsx = detail + riwayat versi (+ banding, khusus Admin)
    │   ├── api/
    │   │   ├── auth/[...all]/      # Better Auth; hanya endpoint pada allowlist yang dilayani
    │   │   ├── v1/regulations/     # Tiga endpoint baca (daftar, detail, versi berlaku) dan pengesahan versi (POST .../approval, Admin); wajib sesi
    │   │   ├── v1/sessions/        # Daftar sesi aktif dan pencabutan sesi, hanya milik sendiri; wajib sesi
    │   │   ├── v1/categories/      # Kelola kategori (Admin), dan daftar regulasi per kategori; wajib sesi
    │   │   ├── v1/vitals/          # Mencatat metrik performa dari browser ke log; tanpa sesi
    │   │   ├── health/             # Pemeriksaan kesehatan aplikasi dan basis data; tanpa sesi
    │   │   └── [[...jalur]]/       # Jalur /api yang tidak dikenal dijawab 404 problem+json
    │   └── admin/
    │       ├── percakapan/         # Percakapan pengguna (alasan wajib, tercatat di audit)
    │       ├── audit/              # Log audit, baca saja
    │       ├── verifikasi/         # Verify file: unggah PDF, cocokkan dengan catatan versi dan tanda tangan
    │       ├── kategori/           # Kelola kategori: daftar, baru, [slug]/ubah, [slug]/hapus
    │       └── regulasi/           # Kelola regulasi: daftar, baru, [slug]/ubah, [slug]/hapus
    │           └── [slug]/versi/   # Kelola versi: daftar, baru, [versionId]/ubah, [versionId]/hapus,
    │                               #   [versionId]/sahkan, [versionId]/batalkan,
    │                               #   [versionId]/berkas (unduhan admin), [versionId]/perubahan/** (Change)
    ├── components/                 # Lihat tabel di bawah
    ├── lib/
    │   ├── akses/                  # keputusan.ts (putuskanAkses, murni) dan jaga-route.ts (adapter Route Handler: 401/403)
    │   ├── auth/                   # Better Auth: OTP email, allowlist endpoint (izin.ts), jeda dan batas laju OTP
    │   ├── email/                  # Pengirim email: konsol, memori, Mailtrap
    │   ├── api/                    # Pemeta respons dan galat problem+json untuk API v1
    │   ├── data/                   # Repositori Prisma: regulations, versions, categories, users, changes, pengesahan, audit, versi-tulis
    │   ├── domain/                 # Aturan murni beserta ujinya: slug, regulasi, kategori, versi, versi-admin, tanggal, berkas-pdf, perubahan, banding, akun-kampus, percakapan, audit
    │   ├── crypto/
    │   │   ├── fingerprint.ts      # Sidik SHA-256 berkas (F-30); dipakai saat unggah dan unduh PDF
    │   │   ├── kanonis.ts          # Byte kanonis tujuh field versi (F-31); uji: kanonis.test.ts
    │   │   ├── mac.ts              # HMAC-SHA256, HKDF, dan tag v1$<hex64> (F-31); uji: mac.test.ts
    │   │   ├── kunci.ts            # Baca dan buat berkas kunci induk (F-31); uji: kunci.test.ts
    │   │   ├── verifikasi.ts       # Periksa hash berkas dan tag saat unduh (F-31); uji: verifikasi.test.ts
    │   │   ├── data-terlindung.ts  # Baris versi ke data yang ditandatangani (F-31); uji: data-terlindung.test.ts
    │   │   └── batas.ts            # MAX_INPUT_BYTES (10 MB); tanpa impor, aman dibundel ke klien
    │   ├── prisma.ts               # Satu PrismaClient (server-only)
    │   ├── menu.ts                 # Isi menu dan penanda halaman aktif (hanya tampilan, bukan otorisasi)
    │   ├── sesi.ts                 # Sesi Better Auth: bacaSesi(), wajibMasuk(), wajibAdmin(); peran dan status aktif dibaca ulang dari tabel users
    │   ├── penyimpanan.ts          # Simpan, baca, dan hapus PDF di disk (di luar public/)
    │   ├── unduhan-pdf.ts          # Respons unduhan PDF; hash dicocokkan ulang sebelum dikirim
    │   ├── skema.ts                # Skema Zod: regulasi, kategori, versi, perubahan, banding, masuk
    │   ├── status-form.ts          # Tipe state formulir Server Action
    │   ├── aksi.ts, formulir.ts    # Menjalankan Server Action dari formulir tanpa kehilangan isian bila ditolak atau koneksi putus
    │   ├── format.ts               # formatDate "1 Agustus 2025"; formatWaktu "24 Des 2026, 08.31" dan formatJam "08.31" (WIB)
    │   ├── styles.ts               # Kelas tombol, baris, dan formulir yang dipakai bersama
    │   └── types.ts                # Tipe dan konstanta bersama (VersionStatus, ChangeSource, label tampilan, ...)
    ├── prisma/
    │   ├── schema.prisma
    │   ├── migrations/
    │   └── seed.ts                 # Seed data sintetis (idempoten)
    ├── generated/prisma/           # Hasil prisma generate (diabaikan Git)
    ├── prisma.config.ts            # Konfigurasi Prisma 7: env dari .env.local, perintah seed
    ├── proxy.ts                    # Pemeriksaan keberadaan cookie sesi untuk semua halaman kecuali /masuk, /api, dan aset (bukan otorisasi)
    ├── storage/                    # PDF versi (KYRION_STORAGE_DIR; diabaikan Git)
    └── package.json
```

| Komponen | Peran |
|---|---|
| `Kerangka` | Bilah atas (di bawah 1024 px) dan panel menu untuk pengguna yang sudah masuk, dengan isi menurut peran dari `lib/menu.ts` (hanya tampilan; otorisasi di `wajibMasuk()`, `wajibAdmin()`, dan `jagaRoute()`). |
| `Laci` | Client Component. Wadah panel menu: laci (Popover API) di layar sempit, menempel di kiri di layar lebar; menutup setelah pindah halaman. |
| `TautanPanel` | Client Component. Satu baris menu dengan `aria-current` pada halaman aktif dan penanda saat halaman tujuan sedang dimuat. New chat selalu dimuat penuh supaya layarnya kosong lagi. |
| `KelompokPanel`, `RiwayatPercakapan` | Kelompok berlabel di panel menu, dan riwayat percakapan milik pengguna per kelompok waktu (`kelompokWaktu` di `lib/domain/percakapan.ts`). |
| `MenuPercakapan`, `MenuPercakapanAdmin`, `DialogKonfirmasi` | Client Component. Titik tiga satu percakapan di bilah sisi dan di User chats, dan dialog modal yang bertanya sekali lagi sebelum menghapus atau menyembunyikannya. |
| `PercakapanTampil` | Client Component. Memberi tahu bilah sisi percakapan mana yang sedang tampil selama alamatnya masih `/tanya`. |
| `Menu`, `MenuOpsi` | Client Component. Menu popover yang menempel ke tombolnya, atau lembar di bawah layar pada HP. `MenuOpsi` adalah titik tiga satu benda di dalam daftar. |
| `Ikon` | Ikon Lucide sebagai SVG inline, disembunyikan dari pembaca layar. |
| `Tautan`, `TautanBaris` | `Link` tanpa pengambilan awal: semua halaman dinamis, jadi memintanya lebih dulu hanya menambah query (ESLint menolak `next/link` di tempat lain). `TautanBaris` membuat seluruh baris daftar bisa diklik. |
| `Tombol`, `TautanTombol` | Tombol dan tautan berbentuk tombol dalam empat ragam. Saat menunggu, `Tombol` memakai `aria-disabled` supaya fokus tidak hilang. |
| `Halaman`, `KepalaHalaman` | Kolom isi dengan satu lebar, dan judul halaman beserta penjelasan, tautan kembali, dan tombolnya. |
| `Kosong` | Halaman atau daftar tanpa isi: ikon, judul, penjelasan, dan satu langkah berikutnya. |
| `Kolom`, `Galat` | Satu isian formulir dengan label, petunjuk, dan galatnya; `aria-invalid` dan `aria-describedby` diisi di sini. |
| `Kabar` | Pemberitahuan pendek di dalam halaman. |
| `Tabel` | Tabel Admin beserta baris dan selnya. Di ruang sempit setiap barisnya bertumpuk, di ruang lebar kolomnya sejajar. |
| `Kartu`, `Rincian` | Kotak bergaris selebar formulir, dan daftar istilah beserta isinya. |
| `KartuKonfirmasi`, `KartuDitolak` | Isi halaman Sahkan, Batalkan, dan Delete: yang diubah, akibatnya, lalu tombolnya; atau sebab penolakannya. `KartuKonfirmasi` adalah Client Component. |
| `Tanggal`, `Waktu` | Tanggal, dan tanggal beserta jam WIB, dalam elemen `<time>` yang tidak patah di tengah. |
| `LogoKyrion`, `SimbolKyrion` | Logo lengkap, dan simbolnya saja (SVG inline). |
| `Obrolan` | Client Component. Layar asisten: layar awal New chat, lalu pertanyaan dan jawaban, beserta keadaan menunggu, tanya balik, dan gagal. |
| `KotakTanya`, `ContohPertanyaan` | Bagian dari `Obrolan`: kotak tulis (Enter mengirim di laptop, baris baru di HP), dan tiga contoh pertanyaan. |
| `PesanPengguna`, `JawabanAsisten` | Satu pertanyaan, dan satu jawaban beserta sumbernya. Selalu teks biasa, tanpa HTML dan Markdown. |
| `PencarianRegulasi` | Client Component. Kotak cari dan pilihan kategori yang menulis saringan ke alamat halaman; hasilnya tetap disaring dan dirender server. |
| `BarisRegulasi` | Satu regulasi di daftar beserta versi yang berlaku hari ini; susunannya mengikuti lebar ruang isi. |
| `StatusBadge` | Penanda status versi (Draf, Sah, Digantikan, Dibatalkan, atau Berlaku hari ini) berupa warna, ikon, dan teks. |
| `VersiBerlaku` | Versi yang berlaku hari ini, rentangnya, dan langkah berikutnya: Download PDF (Admin) atau Ask a question (Sivitas). |
| `PitaMasaBerlaku` | Gambar letak hari ini di antara versi sebelum dan sesudahnya, dari `hitungMasaBerlaku` (`lib/domain/versi.ts`). |
| `VersionTimeline`, `RentangBerlaku` | Riwayat versi dari yang terbaru beserta rentang berlakunya; tautan unduh hanya tampil bila halaman memberi prop `tautanBerkas` (hanya Admin). |
| `BandingVersi` | Server Component, hanya dirender untuk Admin. Formulir GET `?dari=&ke=` dan hasil perbandingan perubahan antarversi (butir, sumber, halaman), dengan pesan galat untuk pilihan yang tidak valid. |
| `StatusIndeks` | Status versi di antrean indeks asisten, beserta alasannya bila gagal. |
| `AreaUnggah` | Client Component. Isian PDF: dipilih atau diseret, dengan cek ukuran sebelum dikirim. |
| `FormPeriksaBerkas` | Client Component. Isi Verify file: memanggil Server Action `periksaBerkas` (`app/admin/verifikasi/actions.ts`), lalu menampilkan hasilnya. |
| `HasilVerifikasiBerkas` | Menampilkan hasil pemeriksaan berkas (asli-sah, asli-digantikan, tidak-cocok) dengan judul dan alasan; warna hanya penguat. |
| `FormKonfirmasi` | Client Component. Satu tombol di baris daftar yang menjalankan Server Action, misalnya End session. |
| `FormMasuk` | Client Component. Dua langkah: meminta kode OTP ke email, lalu memasukkan kode. Galat tampil di bawah isiannya dan fokus pindah ke sana. |
| `Formulir` | Client Component. Rangka formulir Admin: pesan kegagalan, tombol simpan, dan Cancel. Isian dan PDF yang sudah dipilih tidak hilang bila ditolak, dan fokus pindah ke isian pertama yang salah. |
| `FormRegulasi`, `FormKategori`, `FormVersi`, `FormPerubahan` | Client Component. Isian masing-masing formulir di dalam `Formulir`, dengan galat per field dari Server Action. |
| `FormBacaPercakapan` | Client Component. Alasan wajib sebelum Admin membaca percakapan pengguna, lalu isinya. |

Client Component hanya yang disebut di tabel ini dan berkas `error.tsx`; selebihnya Server Component.

Semua rute dikirim dengan header keamanan dasar (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, dan `Permissions-Policy` yang mematikan kamera, mikrofon, dan geolokasi), header `X-Powered-By` dimatikan (`next.config.ts`). CSP dipasang aplikasi, dan HSTS dipasang Nginx di produksi.

## Cara Menjalankan

Prasyarat: Node.js 24, npm, dan Docker Desktop (untuk PostgreSQL).

Aplikasi membaca data dari PostgreSQL, sehingga basis data dan berkas environment harus disiapkan lebih dulu. Langkah lengkap (Docker Compose, `.env`, migrasi, seed, `npm run dev`) ada di [Tugas 2, bagian 2](#2-menjalankan-secara-lokal).

### Konfigurasi

Semua konfigurasi dibaca dari variabel lingkungan. Contoh tanpa rahasia ada di [.env.example](.env.example) (PostgreSQL lokal) dan [apps/web/.env.example](apps/web/.env.example) (aplikasi). Fungsi tiap variabel dijelaskan di [docs/keamanan.md](docs/keamanan.md) bagian 5, dan variabel layanan asisten di [services/ai/README.md](services/ai/README.md).

### Build produksi

Jalankan dari `apps/web`:

```bash
npm run build
npm start
```

Build tidak membutuhkan basis data; `npm start` membutuhkannya saat halaman diminta.

Tanpa layanan AI, halaman lain tetap berjalan dan `/tanya` menampilkan pesan tidak tersedia. Untuk memakainya, isi `KYRION_AI_URL` dan `KYRION_AI_TOKEN` di `apps/web/.env.local`, lalu jalankan `services/ai` dengan token yang sama.

### Pengujian

Cek tipe, lint, dan uji otomatis dari `apps/web`:

```bash
npx tsc --noEmit
npm run lint
npm test
```

Uji integrasi dan uji peramban butuh basis data khusus bernama `kyrion_uji`. Salin `.env.test.example` ke `.env.test`, isi nilainya, lalu jalankan:

```bash
npm run test:integrasi
npm run e2e
```

`npm run e2e` menghapus dan mengisi ulang basis data itu, dan memakai asisten tiruan (`e2e/asisten-tiruan.ts`), jadi tidak pernah memanggil Gemini. Semua uji di atas, uji `services/ai`, dan uji peran basis data berjalan di [CI](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml) pada setiap pull request. Di sana, tata letak semua halaman juga diperiksa di Firefox dan di WebKit, mesin peramban Safari.

## Tugas 2 (v0.2): PostgreSQL, Prisma, dan CRUD Admin

> Bagian Tugas 2 ini menggambarkan v0.2 pada tag `v0.2`; bagian umum di awal README mengikuti kandidat v1.0. Bagian "Bukti Tugas 1" dan "Kriptografi (Tugas 1)" di bawah tetap menggambarkan v0.1 (tag `v0.1`), dengan satu catatan status per v0.2 di bagian Kriptografi. Bagian ini merinci pengujian v0.2.

### 1. Ringkasan

v0.2 mengganti data tiruan dengan **PostgreSQL 18** dan **Prisma ORM 7.10.1** (versinya dikunci karena tag `latest` npm untuk `prisma` mengarah ke Prisma 8 RC). Lima tabel: **Category 1–N Regulation 1–N Version 1–N Change**, ditambah **User** (akun Admin, tanpa relasi ke tabel lain). Kategori, regulasi, versi (termasuk berkas PDF), dan butir perubahan dikelola lewat **UI admin**. Validasi memakai **Zod 4 di server** dengan galat per field. Data awal berupa **seed data sintetis** (2 kategori, 4 regulasi, 8 versi, 6 butir perubahan) dan 1 akun Admin dari variabel environment.

### 2. Menjalankan secara lokal

Prasyarat: Node.js 24 dan Docker Desktop.

**Langkah 1, di root repo** (basis data):

```bash
cp .env.example .env
# isi POSTGRES_USER, POSTGRES_PASSWORD, dan POSTGRES_DB dengan nilai sendiri
docker compose up -d db
docker compose ps    # tunggu status (healthy)
```

**Langkah 2, di `apps/web`** (aplikasi):

```bash
cd apps/web
npm install
cp .env.example .env.local
# isi DATABASE_URL (host 127.0.0.1, port 5433; pengguna, kata sandi, dan nama DB sama dengan root .env)
# isi ADMIN_SEED_EMAIL dengan alamat kampus REKAAN (universitaspertamina.ac.id atau student.universitaspertamina.ac.id), jangan alamat nyata
# isi EMAIL_ADAPTER=konsol (kode OTP tercetak di terminal server saat pengembangan)
# isi BETTER_AUTH_URL=http://localhost:3000
# isi BETTER_AUTH_SECRET dengan nilai acak minimal 32 karakter, jangan di-commit; buat dengan:
#   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# (tanpa BETTER_AUTH_URL dan BETTER_AUTH_SECRET, aplikasi menolak permintaan ke /api/auth)
# KYRION_STORAGE_DIR opsional (kosong = apps/web/storage)
npx prisma migrate dev
npx prisma generate
npx prisma db seed
npm run dev
```

Buka http://localhost:3000, lalu masuk lewat `/masuk` dengan email Admin dari `ADMIN_SEED_EMAIL`. Tidak ada kata sandi: kode OTP dikirim ke email dan, dengan `EMAIL_ADAPTER=konsol`, tercetak di terminal server `npm run dev`. Setelah masuk, buka `/admin/regulasi`.

- `.env` dan `.env.local` diabaikan Git dan tidak boleh di-commit.
- Email produksi: `EMAIL_ADAPTER=mailtrap-sending` mengirim lewat Mailtrap Email Sending. Butuh `EMAIL_FROM` dari domain terverifikasi (kyrion.app) dan token berizin Sending di `MAILTRAP_API_TOKEN` (di VM: secret `kyrion_mailtrap_api_token`). `EMAIL_ADAPTER=mailtrap` hanya mengirim ke sandbox dan juga butuh `MAILTRAP_SANDBOX_ID`.
- `ADMIN_SEED_EMAIL` hanya dibaca oleh seed. Bila kosong atau bukan alamat kampus yang sah, seed berhenti sebelum menulis apa pun. Seed tidak menyimpan kata sandi.
- PDF versi disimpan di `KYRION_STORAGE_DIR` (kosong = `apps/web/storage`, diabaikan Git). Lokasi di dalam folder `public/` ditolak.
- Perintah `prisma` membaca `DATABASE_URL` dari `.env.local` lewat `prisma.config.ts`, jadi berkas itu harus sudah ada.
- Prisma 7 tidak menjalankan `generate` dan seed otomatis setelah `migrate dev`, sehingga keduanya dijalankan eksplisit.
- Uji otomatis: `npm test`. Build produksi: `npm run build`, lalu `npm start`.
- Untuk menjalankan pengesahan versi, kunci penandatangan harus disiapkan dulu: lihat [Menyiapkan kunci penandatangan](#menyiapkan-kunci-penandatangan-untuk-menjalankan-pengesahan).

> **Peringatan:** seed memakai `upsert` sehingga aman dijalankan ulang tanpa menggandakan data, tetapi baris seed yang sudah diubah manual akan dikembalikan ke nilai awalnya. Butir perubahan milik versi seed dihapus lalu dibuat ulang, dan akun Admin dikembalikan ke peran ADMIN dan aktif pada setiap seed.

### 3. Pemodelan data

![ERD v0.2: Category, Regulation, Version, Change, dan User](docs/tugas-2/erd-v0.2.png)

Sumber diagram: [erd-v0.2.mmd](docs/tugas-2/erd-v0.2.mmd). ERD awal Modul 6 (dua tabel) tetap tersimpan di [modul-06-erd.png](docs/praktikum/img/modul-06-erd.png).

Constraint berikut diambil dari `apps/web/prisma/schema.prisma` dan lima migrasi di `apps/web/prisma/migrations/` (`init`, `kategori`, `users`, `berkas_versi`, `perubahan_versi`):

| Aturan | Implementasi di basis data |
|---|---|
| Slug regulasi unik | `UNIQUE INDEX regulations_slug_key` pada `regulations(slug)` |
| Nomor versi unik per regulasi | `UNIQUE INDEX versions_regulation_id_version_number_key` pada `versions(regulation_id, version_number)` |
| Versi tidak boleh yatim, regulasi dengan versi tidak boleh hilang | FK `versions.regulation_id` ke `regulations.id` dengan `ON DELETE RESTRICT` (`ON UPDATE CASCADE`) |
| Status versi | Enum `version_status`: `DRAF`, `SAH`, `DIGANTIKAN`, `DIBATALKAN` (bawaan `DRAF`) |
| Primary key | `UUID` dengan `DEFAULT uuidv7()`, dibuat oleh basis data |
| Tanggal mulai berlaku | `effective_date` bertipe `DATE` |
| Stempel waktu | `created_at` dan `updated_at` bertipe `TIMESTAMPTZ(3)` |
| Nama kategori unik (lewat slug) | `UNIQUE INDEX categories_slug_key` pada `categories(slug)` |
| Kategori yang dipakai tidak boleh hilang | FK `regulations.category_id` ke `categories.id` dengan `ON DELETE RESTRICT`, ditambah index `regulations_category_id_idx`; kolom teks `category` dihapus di migrasi `kategori` |
| Email akun unik | `UNIQUE INDEX users_email_key` pada `users(email)` |
| Peran akun | Enum `user_role`: `ADMIN`, `SIVITAS` (bawaan `SIVITAS`) |
| Satu berkas milik satu versi | `UNIQUE INDEX versions_file_key_key` pada `versions(file_key)`; `file_sha256` bertipe `CHAR(64)` |
| Kelima kolom berkas terisi atau kosong bersama | Dijaga aplikasi (tanpa CHECK di DB) |
| Change milik satu versi | FK `changes.version_id` ke `versions.id` dengan `ON DELETE CASCADE`, ditambah index `changes_version_id_idx` |
| Sumber perubahan | Enum `change_source`: `CHANGELOG`, `PERBANDINGAN`; `page` bertipe `INTEGER` dan boleh null (rentang 1–10000 dijaga Zod, bukan DB) |

Versi yang berlaku tidak disimpan sebagai kolom; lapisan domain menghitungnya.

### 4. Aturan bisnis yang diuji

| Aturan | Lokasi utama |
|---|---|
| Versi baru selalu berstatus Draf. | `lib/data/versions.ts` |
| Hanya Draf yang dapat diubah atau dihapus, dan status diperiksa ulang di server saat aksi dijalankan. | `lib/domain/versi-admin.ts`, `lib/data/versions.ts` |
| Regulasi hanya dapat dihapus bila tidak punya versi. | `lib/domain/regulasi.ts`, FK `RESTRICT` |
| Nomor versi unik per regulasi. | Unique index, galat P2002 ditampilkan sebagai pesan di field |
| Sejak v0.3 semua halaman wajib masuk; Sivitas hanya melihat versi Sah dan Digantikan, Admin melihat semua. | `lib/data/regulations.ts` |
| Versi berlaku adalah versi Sah atau Digantikan dengan tanggal mulai berlaku kurang dari atau sama dengan hari ini (WIB) yang paling baru. | `lib/domain/versi.ts`, `lib/domain/tanggal.ts` |
| Tanggal dimasukkan lewat tiga kolom (tanggal, nama bulan, tahun) agar tidak bergantung pada bahasa browser. | `components/FormVersi.tsx`, `lib/skema.ts` |
| Kategori hanya dapat dihapus bila tanpa regulasi; nama serupa (beda huruf besar-kecil atau spasi) ditolak lewat slug. | `lib/domain/kategori.ts`, `lib/data/categories.ts`, FK `RESTRICT` |
| Login hanya lewat OTP email (Better Auth), tanpa kata sandi; domain email kampus diwajibkan dan akun nonaktif ditolak. | `lib/auth/`, `lib/sesi.ts` |
| Berkas PDF divalidasi (magic bytes `%PDF-`, maksimal 10 MB, juga dicek di klien), disimpan dengan nama buatan server di luar `public/`, dan sidik SHA-256 dicatat. | `lib/domain/berkas-pdf.ts`, `lib/penyimpanan.ts`, `lib/crypto/fingerprint.ts` |
| Unduhan berkas hanya untuk Admin (semua status); hash berkas dicocokkan ulang sebelum dikirim. | `app/admin/regulasi/[slug]/versi/[versionId]/berkas/route.ts`, `lib/unduhan-pdf.ts` |
| Change hanya dapat ditambah, diubah, dan dihapus pada versi Draf; penjaganya transaksi yang mengunci baris versi berstatus Draf. | `lib/domain/perubahan.ts`, `lib/data/changes.ts` |
| Banding hanya antar versi Sah dan Digantikan; versi yang sama ditolak; urutan terbalik ditukar otomatis dan versi di antaranya ikut. | `lib/domain/banding.ts`, `components/BandingVersi.tsx` |

### 5. Skenario uji CRUD dan relasi

Tanggal uji: 25 Oktober 2026. Bukti ada di [docs/tugas-2/screenshots](docs/tugas-2/screenshots/).

| No | Entitas | Operasi | Tujuan | Masukan | Hasil diharapkan | Hasil aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| 1 | Regulasi | Create | Menambah regulasi baru | Nama "Pedoman Cuti Akademik", kategori Akademik, deskripsi sintetis | Tersimpan, slug dibuat server | Muncul di daftar admin; baris ada di DB dengan slug pedoman-cuti-akademik | Lulus | [skenario-01-regulasi-create-ui.png](docs/tugas-2/screenshots/skenario-01-regulasi-create-ui.png), [skenario-01-regulasi-create-db.png](docs/tugas-2/screenshots/skenario-01-regulasi-create-db.png) |
| 2 | Regulasi | Read | Alamat yang tidak ada ditangani | Buka /regulasi/tidak-ada | Halaman tidak ditemukan, status 404 | "Regulasi tidak ditemukan", Network: 404 Not Found | Lulus | [skenario-02-regulasi-read-ui.png](docs/tugas-2/screenshots/skenario-02-regulasi-read-ui.png) |
| 3 | Regulasi | Update | Mengubah deskripsi | Deskripsi diganti teks baru | Tersimpan, deskripsi baru tampil | Deskripsi baru tampil di halaman publik; updated_at lebih baru dari created_at | Lulus | [skenario-03-regulasi-update-ui.png](docs/tugas-2/screenshots/skenario-03-regulasi-update-ui.png), [skenario-03-regulasi-update-db.png](docs/tugas-2/screenshots/skenario-03-regulasi-update-db.png) |
| 4 | Regulasi | Delete | Menghapus regulasi tanpa versi | Hapus Pedoman Cuti Akademik | Terhapus | Hilang dari daftar; count di DB = 0 | Lulus | [skenario-04-regulasi-delete-ui.png](docs/tugas-2/screenshots/skenario-04-regulasi-delete-ui.png), [skenario-04-regulasi-delete-db.png](docs/tugas-2/screenshots/skenario-04-regulasi-delete-db.png) |
| 5 | Versi | Create | Menambah versi | Versi 15 Pedoman Tugas Akhir, 1 Agustus 2027, ringkasan | Tersimpan sebagai Draf | Tampil paling atas sebagai Draf; DB: 15, DRAF, 2027-08-01 | Lulus | [skenario-05-versi-create-ui.png](docs/tugas-2/screenshots/skenario-05-versi-create-ui.png), [skenario-05-versi-create-db.png](docs/tugas-2/screenshots/skenario-05-versi-create-db.png) |
| 6 | Versi | Read | Daftar versi admin | Buka daftar versi Pedoman Akademik | Terurut dari tanggal terbaru, status tampil | Tiga versi terurut 1 Agu 2027 → 1 Agu 2024 dengan label status Sah dan Digantikan | Lulus | [skenario-06-versi-read-ui.png](docs/tugas-2/screenshots/skenario-06-versi-read-ui.png) |
| 7 | Versi | Update | Mengubah versi Draf | Ringkasan versi 15 diganti | Tersimpan, status tetap Draf | Ringkasan baru tampil; DB: status DRAF, updated_at lebih baru | Lulus | [skenario-07-versi-update-ui.png](docs/tugas-2/screenshots/skenario-07-versi-update-ui.png), [skenario-07-versi-update-db.png](docs/tugas-2/screenshots/skenario-07-versi-update-db.png) |
| 8 | Versi | Delete | Menghapus versi Draf | Hapus versi 15 | Terhapus, versi lain utuh | Versi 15 hilang; DB tinggal 14, 13, 12, 11 | Lulus | [skenario-08-versi-delete-ui.png](docs/tugas-2/screenshots/skenario-08-versi-delete-ui.png), [skenario-08-versi-delete-db.png](docs/tugas-2/screenshots/skenario-08-versi-delete-db.png) |
| 9 | Relasi | Read | Publik hanya melihat versi yang pernah disahkan | Buka /regulasi/pedoman-tugas-akhir | Hanya versi 11; Draf dan Dibatalkan tidak tampil | Versi berlaku 11 dan riwayat hanya versi 11, padahal DB berisi 4 versi | Lulus | [skenario-09-relasi-read-ui.png](docs/tugas-2/screenshots/skenario-09-relasi-read-ui.png), [skenario-08-versi-delete-db.png](docs/tugas-2/screenshots/skenario-08-versi-delete-db.png) |
| 10 | Relasi | Delete | Regulasi yang masih punya versi tidak boleh dihapus | Hapus Pedoman Tugas Akhir (4 versi) | Ditolak dengan pesan jelas | "Regulasi ini memiliki 4 versi dan tidak dapat dihapus…"; DB tetap 4 versi | Lulus | [skenario-10-relasi-delete-ui.png](docs/tugas-2/screenshots/skenario-10-relasi-delete-ui.png), [skenario-10-relasi-delete-db.png](docs/tugas-2/screenshots/skenario-10-relasi-delete-db.png) |

**Hasil skenario 1–10: 10 dari 10 lulus** (ambang 0,9 × 10 = 9).

#### Skenario lanjutan C1–C4

Skenario 11–20 membuktikan fitur yang ditambahkan setelah skenario 1–10: kategori (F-10), akun Admin (F-20 v0.2), berkas PDF (F-12, F-05), dan perbandingan perubahan antarversi (F-04). **[N]** menandai uji negatif (penolakan). Semua skenario di bawah dijalankan sendiri pada 25 Oktober 2026.

| No | Entitas | Operasi | Tujuan | Langkah dan masukan | Hasil diharapkan | Hasil aktual | Status | Bukti |
|---|---|---|---|---|---|---|---|---|
| 11 | Kategori | Create | Menambah kategori (F-10) | `/admin/kategori/baru`, nama "Keuangan" | Tersimpan, slug `keuangan` dibuat server, muncul di daftar dan di filter beranda | Kategori baru muncul di UI dan baris tersimpan di tabel `categories` dengan slug `keuangan`. | Lulus | [skenario-11-kategori-create-ui.png](docs/tugas-2/screenshots/skenario-11-kategori-create-ui.png), [skenario-11-kategori-create-db.png](docs/tugas-2/screenshots/skenario-11-kategori-create-db.png) |
| 12 | Kategori | Delete | [N] Kategori yang dipakai tidak boleh dihapus (F-10) | Hapus "Akademik" (dipakai Pedoman Akademik dan Pedoman Tugas Akhir) | Ditolak: "Kategori ini dipakai 2 regulasi dan tidak dapat dihapus. Hanya kategori tanpa regulasi yang dapat dihapus." | Ditolak karena masih punya regulasi. Pesan di halaman hapus: "Kategori ini dipakai 2 regulasi dan tidak dapat dihapus. Hanya kategori tanpa regulasi yang dapat dihapus." | Lulus | [skenario-12-kategori-delete-ui.png](docs/tugas-2/screenshots/skenario-12-kategori-delete-ui.png) |
| 13 | Akun | Read | Masuk dengan akun Admin dari seed; kata sandi tersimpan sebagai hash (F-20 v0.2) | Masuk di `/masuk` dengan kredensial dari `.env.local`; `psql`: `select email, role, is_active, left(password_hash, 17) as awal, length(password_hash) from users;` | Masuk ke `/admin/regulasi`; DB: role ADMIN, hash berawalan `scrypt$65536$8$2$`, bukan kata sandi asli | Login Admin berhasil; header menampilkan "Masuk sebagai admin@contoh.ac.id". Query DB: `role` ADMIN, `is_active` t, awalan `scrypt$65536$8$2$`, panjang `password_hash` 86; tidak ada kata sandi polos. | Lulus | [skenario-13-akun-read-ui.png](docs/tugas-2/screenshots/skenario-13-akun-read-ui.png), [skenario-13-akun-read-db.png](docs/tugas-2/screenshots/skenario-13-akun-read-db.png) |
| 14 | Berkas | Create | Unggah PDF ke versi Draf (F-12) | Pedoman Magang Mahasiswa, tambah versi "2026" berlaku 1 Januari 2026, unggah PDF uji (maksimal 10 MB). Sebelum mengunggah, catat `Get-FileHash -Algorithm SHA256` berkas asli (dipakai skenario 16) | Tersimpan sebagai Draf; kolom Berkas menampilkan "Unduh PDF (…)"; DB: `file_name`, `file_size`, dan `file_sha256` (64 heksadesimal) terisi | Versi "2026" (Draf, 1 Januari 2026) di Pedoman Magang Mahasiswa dengan `sintetis-1.pdf` tersimpan; UI menampilkan "Unduh PDF (15 KB)". DB: `file_name` sintetis-1.pdf, `file_size` 15442, `file_sha256` 30407bc2…1849d3, sama dengan Get-FileHash berkas asli. | Lulus | [skenario-14-berkas-create-ui.png](docs/tugas-2/screenshots/skenario-14-berkas-create-ui.png), [skenario-14-berkas-create-db.png](docs/tugas-2/screenshots/skenario-14-berkas-create-db.png) |
| 15 | Berkas | Create | [N] Berkas bukan PDF ditolak walau berekstensi .pdf (F-12) | Tambah versi "2027" di Pedoman Magang Mahasiswa, pilih berkas uji `bukan-pdf.pdf` | Galat di kolom berkas: "Berkas bukan PDF yang valid."; isian lain tetap terisi | Berkas `bukan-pdf.pdf` pada versi "2027" ditolak; "Berkas bukan PDF yang valid." tampil di bawah kolom berkas dan isian lain tetap terisi. | Lulus | [skenario-15-berkas-create-ui.png](docs/tugas-2/screenshots/skenario-15-berkas-create-ui.png) |
| 16 | Berkas | Read | Berkas yang diunduh admin identik dengan berkas asli dan sidik di DB (F-05) | Persiapan: sahkan versi "2026" lewat UI atau API pengesahan (butuh kunci penandatangan, lihat bagian krip-0.3). Unduh berkasnya dari halaman admin versi tersebut, lalu `Get-FileHash -Algorithm SHA256` pada berkas hasil unduhan | DevTools: `Content-Type: application/pdf` dan `Content-Disposition: attachment`; ketiga nilai sama: berkas asli (skenario 14), `file_sha256` di DB, dan berkas unduhan (Get-FileHash huruf besar, DB huruf kecil) | Setelah status versi "2026" diubah ke SAH lewat `psql` (pencatatan v0.2, saat pengesahan belum ada di UI), unduhan dari halaman publik (rute publik ini dihapus di v0.3; unduhan kini hanya lewat rute admin): status 200, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="sintetis-1.pdf"`, `Content-Length: 15442`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`; hash berkas asli, hasil unduhan, dan DB identik. Catatan: pada percobaan pertama berkas di penyimpanan ternyata 15443 byte dengan hash berbeda sehingga server menjawab 500 "Berkas gagal diverifikasi: isinya tidak sama dengan yang tercatat.", penyebabnya belum dipastikan (dugaan: berkas diubah dari luar aplikasi), lalu versi dihapus lewat UI dan diunggah ulang, dan percobaan kedua berhasil seperti di atas. | Lulus | [skenario-16-berkas-read-ui.png](docs/tugas-2/screenshots/skenario-16-berkas-read-ui.png), [skenario-16-berkas-read-db.png](docs/tugas-2/screenshots/skenario-16-berkas-read-db.png) |
| 17 | Perubahan | Create | Mencatat butir perubahan pada versi Draf (F-04) | Pedoman Tugas Akhir versi 13 (Draf), menu Perubahan, Tambah: deskripsi uji, sumber Changelog, halaman 5 | Tampil di daftar dengan label "Changelog" dan halaman 5 | Pada Versi 13 (Draf) Pedoman Tugas Akhir, perubahan "[DATA SINTETIS] Uji skenario 17" (sumber Changelog, halaman 5) tampil di daftar perubahan. | Lulus | [skenario-17-perubahan-create-ui.png](docs/tugas-2/screenshots/skenario-17-perubahan-create-ui.png) |
| 18 | Relasi | Read | Banding antarversi dengan sumber; versi di tengah ikut; urutan terbalik ditukar (F-04) | `/regulasi/pedoman-akademik`, versi lama 2027/2028, versi baru 2024/2025, Bandingkan | Catatan "Urutan dibalik: ditampilkan dari versi lama ke versi baru."; kelompok 2025/2026 dan 2027/2028 masing-masing berisi 2 butir dengan sumber dan "hlm."; 2024/2025 tidak tampil | Versi lama 2027/2028 dan versi baru 2024/2025: tampil "Urutan dibalik: ditampilkan dari versi lama ke versi baru." dengan judul "Perubahan dari versi 2024/2025 ke versi 2027/2028". Dikelompokkan per versi: 2025/2026 (2 butir) dan 2027/2028 (2 butir). | Lulus | [skenario-18-relasi-read-ui.png](docs/tugas-2/screenshots/skenario-18-relasi-read-ui.png) |
| 19 | Relasi | Read | [N] Memilih versi yang sama ditolak (F-04) | Pilih 2025/2026 pada kedua pilihan | "Pilih dua versi yang berbeda untuk dibandingkan." | Pesan "Pilih dua versi yang berbeda untuk dibandingkan."; tidak ada daftar perubahan. | Lulus | [skenario-19-relasi-read-ui.png](docs/tugas-2/screenshots/skenario-19-relasi-read-ui.png) |
| 20 | Perubahan | Create | [N] Perubahan tidak dapat ditambah ke versi Sah walau lewat URL langsung (N-07) | Buka langsung `/admin/regulasi/pedoman-tugas-akhir/versi/<id versi 11>/perubahan/baru` | Tanpa formulir; pesan "Perubahan pada versi berstatus Sah tidak dapat diubah. Hanya perubahan pada versi Draf yang dapat diubah." | Versi 11 (Sah) Pedoman Tugas Akhir, `/perubahan/baru` lewat URL langsung: halaman menampilkan "Perubahan pada versi berstatus Sah tidak dapat diubah. Hanya perubahan pada versi Draf yang dapat diubah." dan formulir tidak ditampilkan. | Lulus | [skenario-20-perubahan-create-ui.png](docs/tugas-2/screenshots/skenario-20-perubahan-create-ui.png) |

Data uji dibersihkan setelah pengujian: versi "2026" dihapus lewat UI (folder penyimpanan kosong), dua perubahan uji dan kategori Keuangan dihapus.

**Hasil skenario 11–20: 10 dari 10 lulus. Gabungan skenario 1–20: 20 dari 20 lulus (20/20 = 100%; ambang 0,9 × 20 = 18).** Uji penolakan Zod Z1–Z4: 4 dari 4 lulus.

### 6. Penolakan masukan (validasi Zod)

Validasi browser dimatikan lewat `noValidate` agar yang diuji adalah validasi server.

| No | Entitas | Masukan | Pesan galat | Status | Bukti |
|---|---|---|---|---|---|
| Z1 | Regulasi | Nama "Abc" | "Nama regulasi minimal 5 karakter" di kolom nama | Lulus | [zod-01-regulasi-nama-pendek.png](docs/tugas-2/screenshots/zod-01-regulasi-nama-pendek.png) |
| Z2 | Versi | 31 Juni 2027 | "Tanggal mulai berlaku tidak valid" | Lulus | [zod-02-versi-tanggal-mustahil.png](docs/tugas-2/screenshots/zod-02-versi-tanggal-mustahil.png) |
| Z3 | Versi | Bulan tidak dipilih | "Pilih bulan" | Lulus | [zod-03-versi-bulan-kosong.png](docs/tugas-2/screenshots/zod-03-versi-bulan-kosong.png) |
| Z4 | Perubahan | Formulir Ubah perubahan "[DATA SINTETIS] Uji Zod halaman nol" di Versi 13, sumber Changelog, halaman `0` | "Halaman harus bilangan bulat 1 sampai 10000" di kolom halaman, dan pesan umum "Periksa kembali isian formulir."; isian lain tetap terisi. Formulir Tambah memakai skema Zod yang sama (`skemaPerubahan` lewat `periksaMasukan`) | Lulus | [zod-04-perubahan-halaman-nol.png](docs/tugas-2/screenshots/zod-04-perubahan-halaman-nol.png) |

### 7. Uji tambahan

Dilakukan manual pada 24 Oktober 2026, tanpa tangkapan layar terlampir:

- Nomor versi ganda ditolak saat tambah dan saat ubah (galat P2002 ditampilkan di field nomor versi).
- Nomor versi yang sama di regulasi lain diterima.
- ID versi milik regulasi lain menghasilkan 404.
- Hapus versi yang statusnya diubah menjadi Sah setelah halaman konfirmasi dibuka ditolak oleh server.
- Saat DB mati, halaman galat ramah tampil (diuji di mode produksi) dengan kode galat yang cocok dengan digest di log server.

Uji otomatis: `npm test` menjalankan **106 uji Vitest di 12 berkas** (semua lulus) pada tag v0.2. Berkas ujinya: `lib/domain/regulasi.test.ts`, `lib/domain/slug.test.ts`, `lib/domain/tanggal.test.ts`, `lib/domain/versi-admin.test.ts`, `lib/domain/versi.test.ts`, dan `lib/crypto/fingerprint.test.ts` (dari Tugas 1), ditambah berkas yang datang bersama C1–C4: `lib/domain/kategori.test.ts`, `lib/crypto/password.test.ts`, `lib/domain/berkas-pdf.test.ts`, `lib/format.test.ts`, `lib/domain/banding.test.ts`, dan `lib/domain/perubahan.test.ts`.

### 8. Temuan selama pengujian dan perbaikannya

| Temuan | Perbaikan |
|---|---|
| Nama regulasi ganda sempat diterima, karena slug di seed ditulis manual dan tidak dihitung dari nama sehingga pengecekan slug unik tidak mendeteksinya. | Slug seed dihitung dengan `createSlug(nama)`; commit `99e0d9e`. |
| `<input type="date">` mengikuti bahasa browser, sehingga 01/07/2027 tersimpan sebagai 7 Januari. | Diganti tiga kolom (tanggal, nama bulan, tahun); commit `33f58d2`. |
| Unggah PDF: berkas opsional yang tidak dipilih terbaca sebagai berkas bernama "undefined" (busboy di Next), dan body yang melewati batas terpotong di proxy sebelum validasi server berjalan. | Pemeriksaan berkas opsional yang mengenali nama "undefined" dan cek ukuran di klien; diperbaiki sebelum commit `51dc49a`. |
| Kolom Halaman di formulir perubahan tampil sebaris dengan labelnya, tidak seperti kolom lain. | Input diberi kelas `block` seperti kolom lain; commit `4c8e97a`. |
| Skenario 16, percobaan pertama: berkas di penyimpanan ternyata 15443 byte dengan hash berbeda dari catatan DB, sehingga unduhan ditolak 500 "Berkas gagal diverifikasi: isinya tidak sama dengan yang tercatat." Penyebabnya belum dipastikan (dugaan: berkas diubah dari luar aplikasi). | Tidak ada perubahan kode: versi dihapus lewat UI lalu diunggah ulang, dan percobaan kedua berhasil. |

### 9. Keterbatasan yang diketahui

- Judul tab masih judul halaman asal pada halaman yang memanggil `notFound()` sendiri.
- Sejak v0.3 peran SIVITAS dipakai dan login hanya lewat OTP email, tanpa kata sandi, sehingga tidak ada ganti atau reset kata sandi (`lib/akses/keputusan.ts`, `lib/auth/index.ts`).
- Pengesahan dan pembatalan versi tersedia di UI Admin (halaman Sahkan dan Batalkan); pengesahan memerlukan kunci penandatangan yang siap.
- Sejak v0.3 sesi tersimpan di tabel `sessions` basis data (`prisma/schema.prisma`), bukan di memori server. Batas laju dan jeda OTP masih di memori proses.
- Butir perubahan dicatat manual oleh Admin; perbandingan otomatis belum ada.
- Cascade dari `versions` ke `changes` dijaga basis data (FK `ON DELETE CASCADE`). Yang dijaga aplikasi adalah larangan menghapus versi non-Draf; bila sebuah versi dihapus langsung lewat `psql`, butir perubahannya ikut terhapus.

## Tugas 3 (v0.3): API, autentikasi OTP, dan keamanan

**Yang dibangun**

- **API v1** dengan kontrak OpenAPI di [docs/api/openapi.yaml](docs/api/openapi.yaml) (catatan desain: [docs/api/catatan-desain.md](docs/api/catatan-desain.md)): daftar regulasi, detail, versi berlaku pada tanggal tertentu, pengesahan versi (Admin), daftar sesi, pencabutan sesi milik sendiri, serta enam operasi kategori: daftar berpaginasi dan tambah (`GET`, `POST /categories`, khusus Admin); detail, ganti nama, dan hapus (`GET`, `PATCH`, `DELETE /categories/{id}`, khusus Admin); dan daftar regulasi per kategori (`GET /categories/{id}/regulations`, untuk pengguna yang sudah masuk). Galat memakai `application/problem+json`.
- **Autentikasi OTP email akun kampus** (Better Auth), peran Sivitas dan Admin, dan sesi di basis data dengan kepemilikan sesi: pengguna hanya dapat melihat dan mencabut sesinya sendiri.
- **Keamanan OWASP Top 10:2025**: kontrol akses di server pada halaman, Server Action, dan Route Handler; pemeriksaan Origin; allowlist endpoint auth; log audit. Kategori, kontrol, bukti, dan risiko sisa ada di [docs/keamanan.md](docs/keamanan.md).

**Pengujian.** `npm test` dari `apps/web` pada 15 November 2026, tanggal menurut commit `760ec79` karena berkas keluarannya hanya mencatat jam mulai (keluaran lengkap: [security/bukti/vitest-akses-v0.3.txt](security/bukti/vitest-akses-v0.3.txt)): 63 berkas uji lulus (63), 892 uji lulus, 3 dilewati (total 895), Vitest 5.0.4. Tiga uji yang dilewati adalah uji izin berkas POSIX (`it.skipIf(!POSIX)` di `lib/crypto/kunci.test.ts` dan `lib/crypto/penandatangan.test.ts`) yang tidak berjalan di Windows. `npm test` diulang Arif pada 26 November 2026, mulai 14:39:14 (keluaran lengkap: [security/bukti/vitest-penuh-2026-11-26.txt](security/bukti/vitest-penuh-2026-11-26.txt)): 64 berkas uji lulus (64), 893 uji lulus, 3 dilewati (total 896).

**Dokumen dan bukti:** [docs/keamanan.md](docs/keamanan.md), [security/access-tests-v0.3.md](security/access-tests-v0.3.md), dan berkas bukti di [security/bukti/](security/bukti/).

**Menjalankan bukti dinamis.** Skrip [security/uji-akses-v0.3.ps1](security/uji-akses-v0.3.ps1) memakai Windows PowerShell 5.1 dan `curl.exe` terhadap dev server (bawaan `http://localhost:3000`). Satu tahap per eksekusi, dipilih dengan `-Peran`: `anonim`, `sivitas`, `admin`, `503`, atau `pemilik`. ID uji diberikan lewat `-Slug`, `-VersiSah`, `-VersiDraf`, dan `-VersiLain` (versi milik regulasi lain); parameter yang dibutuhkan tiap tahap ada di komentar kepala skrip.

- Cookie sesi didapat dari login manual di peramban, lalu ditaruh di variabel lingkungan sesi PowerShell: `KY_COOKIE_SIVITAS`, `KY_COOKIE_SIVITAS2` (login kedua akun Sivitas yang sama), dan `KY_COOKIE_ADMIN`. Jangan menyimpan atau menempel nilainya ke berkas, riwayat, atau chat; skrip hanya mencetak "ada" atau "tidak ada" dan berhenti dengan pesan yang hanya menyebut nama variabel bila formatnya tidak valid.
- Tahap `503` dan `pemilik` bersifat merusak dan wajib `-Konfirmasi`. Tahap `503` memanggil pengesahan sungguhan: bila kunci penandatangan masih aktif, versi Draf akan disahkan. Versi yang disahkan tidak dapat dikembalikan lewat aplikasi (pengesahan tidak dapat dibatalkan; Batalkan hanya untuk Draf), jadi gunakan hanya pada versi uji yang boleh hilang. Tahap `pemilik` mencabut satu sesi, sehingga `KY_COOKIE_SIVITAS2` tidak berlaku lagi.
- Berkas bukti `security/bukti/akses-v0.3-<peran>.txt` ditimpa pada setiap run.

## Bukti Tugas 1

### a. Lighthouse Accessibility

Kondisi uji (tanggal, versi Lighthouse dan Chrome, perangkat emulasi, mode server) tercatat di [KONDISI-UJI.md](docs/tugas-1/lighthouse/KONDISI-UJI.md).

| Halaman | URL | Skor Accessibility | Laporan |
|---|---|---|---|
| Beranda | `/` | 100 | [beranda.html](docs/tugas-1/lighthouse/beranda.html) |
| Detail regulasi | `/regulasi/pedoman-akademik` | 100 | [detail.html](docs/tugas-1/lighthouse/detail.html) |
| Verifikasi | `/verifikasi` | 100 | [verifikasi.html](docs/tugas-1/lighthouse/verifikasi.html) |

### b. Tangkapan Layar

Tangkapan layar diambil pada tiga lebar layar: 375 px (ponsel), 768 px (tablet), dan 1280 px (desktop).

**Beranda (Daftar Regulasi)**

![Beranda pada lebar 375 px](docs/tugas-1/screenshots/beranda-375.png)
*Beranda di ponsel (375 px): kartu regulasi tersusun satu kolom.*

![Beranda pada lebar 768 px](docs/tugas-1/screenshots/beranda-768.png)
*Beranda di tablet (768 px): kartu regulasi tersusun dua kolom.*

![Beranda pada lebar 1280 px](docs/tugas-1/screenshots/beranda-1280.png)
*Beranda di desktop (1280 px): kartu regulasi tersusun tiga kolom.*

**Detail Regulasi**

![Detail regulasi pada lebar 375 px](docs/tugas-1/screenshots/detail-375.png)
*Detail regulasi di ponsel (375 px) beserta linimasa riwayat versi.*

![Detail regulasi pada lebar 768 px](docs/tugas-1/screenshots/detail-768.png)
*Detail regulasi di tablet (768 px).*

![Detail regulasi pada lebar 1280 px](docs/tugas-1/screenshots/detail-1280.png)
*Detail regulasi di desktop (1280 px).*

**Verifikasi Dokumen**

![Halaman verifikasi pada lebar 375 px](docs/tugas-1/screenshots/verifikasi-375.png)
*Formulir verifikasi di ponsel (375 px).*

![Halaman verifikasi pada lebar 768 px](docs/tugas-1/screenshots/verifikasi-768.png)
*Formulir verifikasi di tablet (768 px).*

![Halaman verifikasi pada lebar 1280 px](docs/tugas-1/screenshots/verifikasi-1280.png)
*Formulir verifikasi di desktop (1280 px).*

**Validasi Formulir**

![Validasi formulir kosong](docs/tugas-1/screenshots/validasi-formulir-kosong.png)
*Formulir dikirim dalam keadaan kosong. Setiap field menampilkan pesan galat: "Regulasi wajib dipilih.", "Versi wajib dipilih.", dan "Dokumen PDF wajib diunggah."*

![Validasi berkas bukan PDF](docs/tugas-1/screenshots/validasi-file-salah.png)
*Berkas `test.txt` diunggah dan ditolak dengan pesan "Berkas harus berformat PDF."*

## Kriptografi (Tugas 1)

Komponen yang dikerjakan: sidik data berkas versi regulasi (fitur F-30), berupa SHA-256 di `apps/web/lib/crypto/fingerprint.ts`.

### Kebutuhan keamanan data

| Data | Tujuan keamanan | Prioritas | Kebutuhan yang dapat diuji | Ditangani di |
| --- | --- | --- | --- | --- |
| Berkas versi regulasi | Integritas (deteksi perubahan) | Tinggi (kalau isinya berubah diam-diam, pengguna bakal ngikutin aturan yang salah) | `verifyFingerprint` mengembalikan `false` jika data berubah satu byte atau format sidik tidak valid, dan melempar `InputTooLargeError` jika input melebihi 10 MB. | T1 |
| Metadata status versi | Integritas dan autentisitas | Sedang (kalau statusnya tertukar, regulasi usang bisa dikira masih berlaku) | Sistem menolak pembaruan metadata jika verifikasi HMAC atas metadata gagal. | T2 (rencana) |
| Kredensial admin | Kerahasiaan dan autentisitas | Tinggi (kalau bocor, orang luar bisa seenaknya mengubah isi aturan) | Sistem menolak sesi masuk dan mengembalikan status 401 kalau kombinasi identitas dan hash kata sandi (scrypt + salt acak) tidak cocok. | T2/T3 (rencana) |
| Log audit | Integritas | Sedang (kalau riwayat bisa diedit, jejak aksi manipulasi bakal hilang) | Verifikasi rantai hash gagal kalau satu entri diubah atau dihapus. | T2/T3 (rencana) |

Hash tanpa kunci (seperti SHA-256) hanya bisa mendeteksi apakah data pernah berubah, tetapi tidak bisa membuktikan siapa yang mengubahnya, karena siapa pun bisa menghitung ulang hash baru. Pembuktian asal-usul dan keaslian pembuat data (autentisitas) baru terjamin ketika ditambahkan kunci rahasia, misalnya lewat HMAC atau tanda tangan digital.

Batas Tugas 1: yang dikerjakan baru fungsi sidik dan verifikasinya beserta tes. Penyimpanan sidik di database dan pemanggilan dari alur unggah berkas dikerjakan di tugas berikutnya.

### Rancangan komponen sidik berkas

- Masukan, proses, keluaran: bytes berkas (`Uint8Array`, maksimum 10 MB) -> SHA-256 -> string hex huruf kecil sepanjang 64 karakter. `verifyFingerprint` menerima bytes dan sidik yang diharapkan, lalu mengembalikan `true` hanya jika keduanya sama persis.
- Hex adalah encoding, bukan enkripsi: hex hanya cara menulis byte sebagai teks, dan siapa pun bisa membalikkannya tanpa kunci. Keamanan sidik berasal dari sifat SHA-256 yang satu arah dan tahan tabrakan, bukan dari kerahasiaan hex.
- Alasan memakai `node:crypto`: pustaka bawaan Node.js yang terpelihara dan memakai OpenSSL di belakangnya, sehingga tidak perlu dependensi tambahan dan tidak ada algoritma buatan sendiri.
- Perbandingan memakai `timingSafeEqual` (waktu konstan) dan format sidik divalidasi lebih dulu, sehingga input salah format gagal tertutup (`false`) dan tidak memicu galat tak terduga.
- Sumber keacakan: SHA-256 tidak membutuhkan kunci, jadi Tugas 1 tidak memakai nilai acak. Nilai rahasia di tugas berikutnya (kunci HMAC, nonce) akan dibangkitkan dengan CSPRNG (`crypto.randomBytes`), bukan `Math.random`.
- Sandi klasik hanya bahan belajar dan tidak dipakai untuk melindungi data produk.

### Cara menjalankan tes

Dari klon bersih, jalankan di folder `apps/web` (bukan di root repo):

```bash
cd apps/web
npm install
npm test
```

Cuplikan keluaran (11 tes lulus):

```
 RUN  v5.0.4 C:/Projects/kyrion/apps/web

 ✓ lib/crypto/fingerprint.test.ts (11 tests) 10ms
   ✓ fingerprint (4)
     ✓ menghasilkan SHA-256 sesuai vektor uji resmi FIPS 180-2 untuk "abc" 1ms
     ✓ menghasilkan SHA-256 yang benar untuk input kosong 0ms
     ✓ menerima input tepat sebesar MAX_INPUT_BYTES 7ms
     ✓ melempar InputTooLargeError untuk input sebesar MAX_INPUT_BYTES + 1 0ms
   ✓ verifyFingerprint (7)
     ✓ mengembalikan true untuk data asli dan false bila satu byte diubah 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: string bukan hex (64 karakter z) 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex 63 karakter 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex 65 karakter 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: hex huruf besar dari hash yang benar 0ms
     ✓ mengembalikan false untuk expectedHex berformat salah: string kosong 0ms
     ✓ melempar InputTooLargeError (bukan mengembalikan false) untuk data di atas MAX_INPUT_BYTES 0ms

 Test Files  1 passed (1)
      Tests  11 passed (11)
```

### Status per v0.2

Bagian Kriptografi di atas dibekukan sebagai v0.1. Per v0.2, kata sandi akun Admin disimpan sebagai hash scrypt dengan salt acak (`lib/crypto/password.ts`), dan sidik SHA-256 (`fingerprint`) dipakai saat unggah berkas versi (dicatat di `file_sha256`) dan saat unduh (dicocokkan ulang sebelum dikirim).

Jumlah uji otomatis:

- Pada tag v0.2: 106 uji Vitest di 12 berkas (rincian di Tugas 2, bagian 7).
- Setelah krip-0.2: 17 berkas uji, 192 lulus, 2 dilewati (194), keluaran `npm test` dari `apps/web` pada 1 November 2026. Dua uji yang dilewati adalah uji izin POSIX yang tidak berjalan di Windows.

## Kriptografi: krip-0.2 (F-31)

Komponen yang dikerjakan: integritas catatan versi (fitur F-31), berupa tag HMAC-SHA256 di kolom `versions.integrity_tag`, kode di `apps/web/lib/crypto/` (`kanonis.ts`, `mac.ts`, `kunci.ts`, `verifikasi.ts`, `data-terlindung.ts`).

### Ringkasan

F-31 menutup celah pada F-30: hash polos `file_sha256` tidak melindungi dari penyerang yang bisa menulis ke basis data dan ke `storage/`, karena PDF dan hash-nya bisa diganti bersamaan. Tag HMAC-SHA256 atas tujuh field versi (id, regulation_id, version_number, effective_date, file_sha256, file_name, file_size) dihitung dengan kunci yang disimpan di luar basis data dan di luar repository. Saat unduh PDF, hash berkas dihitung ulang dan tag diperiksa sebelum satu byte pun dikirim; galat apa pun berarti berkas tidak dikirim (gagal tertutup).

### Cara menjalankan uji

Dari folder `apps/web`:

```bash
npx vitest run lib/crypto
npm test
```

### Menyiapkan kunci

1. Isi `KYRION_MASTER_KEY_FILE` di `apps/web/.env.local` dengan lokasi berkas kunci di luar repository (contoh variabel ada di `apps/web/.env.example`).
2. Buat berkas kunci, dari `apps/web`:

   ```bash
   npx tsx prisma/buat-kunci.ts
   ```

3. Tandatangani versi berberkas yang sudah ada, dari `apps/web`:

   ```bash
   npx tsx --conditions=react-server prisma/backfill-integritas.ts
   ```

Skrip pembuat kunci tidak pernah mencetak isi kunci dan menolak menimpa berkas yang sudah ada. Buat cadangan berkas kunci di tempat aman: tanpa kunci itu, semua unduhan versi berberkas ditolak.

### Sambungan Tugas 1 ke Tugas 2

| Komponen Tugas 1 (fingerprint F-30) | Komponen Tugas 2 (HMAC F-31) | Titik sambungan | Uji yang melintasi sambungan |
|---|---|---|---|
| Hash saat unggah: `fingerprint` | `file_sha256` menjadi salah satu field yang ditandatangani | `app/admin/regulasi/[slug]/versi/actions.ts` (`bacaUnggahan`) lalu `lib/data/versions.ts` (`createVersion`, `updateDraftVersion`) dan `lib/crypto/data-terlindung.ts` (`dataTerlindungDariBaris`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > meloloskan data, berkas, dan tag asli`; `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila field fileSha256 diubah` |
| Cek hash saat unduh: `verifyFingerprint` | Pemeriksaan tag, dijalankan setelah hash cocok | `lib/crypto/verifikasi.ts` (`periksaIntegritasVersi`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila hanya byte PDF yang diganti (langkah verifyFingerprint)`; `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > menolak bila PDF dan fileSha256 diganti bersamaan dengan tag lama` |
| Batas ukuran: `MAX_INPUT_BYTES`, `InputTooLargeError` | Galat itu dibungkus menjadi `IntegritasGagal` | `lib/crypto/verifikasi.ts` (`periksaIntegritasVersi`) | `lib/crypto/verifikasi.test.ts > periksaIntegritasVersi > membungkus galat internal: berkas melebihi batas (InputTooLargeError)` |
| Respons unduhan PDF | Verifikasi tag sebelum `Response` dibuat | `lib/unduhan-pdf.ts` (`responsPdf`) lalu `lib/integritas-versi.ts` (`periksaBerkasVersi`) | `e2e/penerbitan.spec.ts > unduhan sama persis dengan berkas yang disahkan, dan ditolak bila isi di disk berubah (F-05, F-30)`; hasil uji manual ada di [docs/kriptografi/integritas-versi.md](docs/kriptografi/integritas-versi.md) |

### Dokumen terkait

- [docs/kriptografi/integritas-versi.md](docs/kriptografi/integritas-versi.md): tujuan, format kanonis dan tag, penanganan kunci, galat, dan keterbatasan.
- [docs/kriptografi/tabel-skenario.md](docs/kriptografi/tabel-skenario.md): tabel skenario uji beserta hasilnya dari `vitest.txt`.
- [KEPUTUSAN.md](KEPUTUSAN.md): keputusan rancangan Tugas 2.

Keterbatasan Windows: bit izin POSIX tidak berlaku di Windows, sehingga pemeriksaan izin berkas kunci dilewati dan pembatasan akses bergantung pada ACL folder.

## Kriptografi: krip-0.3 (F-32, F-33)

### Ringkasan

- **F-32**: tanda tangan digital Ed25519 (`node:crypto`) dibuat saat pengesahan versi.
- **F-33**: halaman `/admin/verifikasi` (hanya Admin) untuk memeriksa berkas PDF terhadap versi yang tercatat.
- **Siklus hidup kunci** (buat, putar, cabut) dijalankan lewat skrip operator.

Tag Kriptografi untuk tahap ini adalah `krip-0.3`; `v0.3` adalah pengumpulan PAW.

### Variabel lingkungan

Hanya nama; nilainya diisi di `apps/web/.env.local`:

- `KYRION_SIGNING_KEY_FILE`
- `KYRION_KEYRING_FILE`
- `KYRION_MASTER_KEY_FILE`

Berkas kunci dan keyring harus berada di luar repository. Peran tiap kunci dijelaskan di [docs/kriptografi/peran-kunci.md](docs/kriptografi/peran-kunci.md).

### Menyiapkan kunci penandatangan (untuk menjalankan pengesahan)

0. Pastikan database dev berjalan dan sudah dimigrasi, seperti di setup umum: `docker compose up -d db` (dari root repository), lalu `npx prisma migrate dev` (dari `apps/web`). Perintah `buat` menulis baris ke tabel `signing_keys` lewat Prisma dan membaca `DATABASE_URL` dari `.env.local`.
1. Pengesahan versi memerlukan kunci penandatangan dan gagal tertutup tanpanya: UI menampilkan pesan kunci belum siap, API menjawab 503.
2. Urutan (folder `apps/web`):
   1. Isi `KYRION_KEYRING_FILE` di `.env.local` dengan jalur berkas keyring di luar repository. Skrip menolak jalan bila variabel ini kosong.
   2. Buat kunci, dengan `--out` ke berkas di luar repository:
      `npx tsx prisma/kelola-kunci.ts buat --out <berkas>`
   3. Isi `KYRION_SIGNING_KEY_FILE` di `.env.local` dengan berkas dari `--out`.
   4. Mulai ulang server dev.
3. Berkas kunci privat dan keyring harus di luar repository: kode menolak jalur di dalam repository. Berkas kunci privat yang sudah ada tidak ditimpa. Contoh pola jalur ada di komentar `prisma/kelola-kunci.ts`. Jangan di-commit.
4. Perintah `buat` menulis berkas keyring dan baris `signing_keys` di basis data sekaligus.
5. `KYRION_MASTER_KEY_FILE` dijelaskan di bagian lain README ini.

### Perintah kunci

Dari folder `apps/web`:

```bash
npx tsx prisma/kelola-kunci.ts buat --out <berkas>
```

```bash
npx tsx prisma/kelola-kunci.ts putar --out <berkas>
```

```bash
npx tsx prisma/kelola-kunci.ts cabut --id <id>
```

### Cara menjalankan uji

Dari folder `apps/web`:

```bash
npx vitest run lib/crypto lib/data app/admin/verifikasi
npm test
```

Perintah `npx vitest run lib/crypto lib/data app/admin/verifikasi` di atas ikut menjalankan uji akses PAW (`regulations` dan `users`), sehingga angkanya berbeda dari berkas bukti.

Perintah yang menghasilkan `krip-0.3-vitest.txt`:

```bash
npx vitest run lib/crypto app/admin/verifikasi lib/data/audit.test.ts lib/data/penandatangan-env.test.ts lib/data/pengesahan.test.ts lib/data/sesi.test.ts lib/data/versi-tulis.test.ts lib/data/versions.test.ts lib/data/verifikasi-berkas.test.ts --reporter=verbose
```

Hasil, hanya dari berkas bukti yang dijalankan Arif (`krip-0.3-vitest.txt` pada 26 November 2026; `krip-0.3-pemeriksaan.txt` pada 15 November 2026):

- [krip-0.3-vitest.txt](docs/kriptografi/bukti/krip-0.3-vitest.txt): 20 berkas, 271 lulus, 3 dilewati (274).
- [krip-0.3-pemeriksaan.txt](docs/kriptografi/bukti/krip-0.3-pemeriksaan.txt): `tsc` dan lint keluar 0; `npm test` 56 berkas, 679 lulus, 3 dilewati (682).

Tiga uji yang dilewati: dua di `kunci.test.ts` dan satu di `penandatangan.test.ts`. Ketiganya uji izin POSIX yang tidak berjalan di Windows.

### Fitur dan bukti

| Fitur | Berkas kode utama | Dokumen | Bukti |
|---|---|---|---|
| F-32 tanda tangan pengesahan | `lib/crypto/tanda-tangan.ts`, `lib/crypto/payload-pengesahan.ts`, `lib/crypto/penandatangan.ts`, `lib/data/pengesahan.ts` | [alur-tanda-tangan.md](docs/kriptografi/alur-tanda-tangan.md), [tabel-skenario-krip-0.3.md](docs/kriptografi/tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](docs/kriptografi/bukti/krip-0.3-vitest.txt) |
| F-33 halaman `/admin/verifikasi` | `lib/crypto/verifikasi-pengesahan.ts`, `lib/data/verifikasi-berkas.ts`, `app/admin/verifikasi/`, `components/FormPeriksaBerkas.tsx` | [alur-tanda-tangan.md](docs/kriptografi/alur-tanda-tangan.md), [tabel-skenario-krip-0.3.md](docs/kriptografi/tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](docs/kriptografi/bukti/krip-0.3-vitest.txt); tangkapan layar `krip-0.3-k6-*.png` di [docs/kriptografi/bukti](docs/kriptografi/bukti) |
| Siklus hidup kunci | `prisma/kelola-kunci.ts`, `lib/crypto/operasi-kunci.ts`, `lib/crypto/keyring.ts` | [peran-kunci.md](docs/kriptografi/peran-kunci.md), [tabel-skenario-krip-0.3.md](docs/kriptografi/tabel-skenario-krip-0.3.md) | [krip-0.3-vitest.txt](docs/kriptografi/bukti/krip-0.3-vitest.txt); `krip-0.3-k3-probe.txt` dan `krip-0.3-k4-keyring.json` di [docs/kriptografi/bukti](docs/kriptografi/bukti) |

### Dokumen terkait

- [KEPUTUSAN.md](KEPUTUSAN.md), bagian 10: keputusan rancangan Tugas 3.
- [docs/kriptografi/peran-kunci.md](docs/kriptografi/peran-kunci.md)
- [docs/kriptografi/alur-tanda-tangan.md](docs/kriptografi/alur-tanda-tangan.md)
- [docs/kriptografi/tabel-skenario-krip-0.3.md](docs/kriptografi/tabel-skenario-krip-0.3.md)
- [docs/kriptografi/bukti](docs/kriptografi/bukti): berkas bukti keluaran perintah dan tangkapan layar.

### Keterbatasan

Ringkasan; daftar lengkap di [KEPUTUSAN.md](KEPUTUSAN.md), bagian 10.6:

- Mode berkas `0o600` tidak ditegakkan di Windows; folder kunci dilindungi dengan ACL.
- Tanda tangan ulang setelah pencabutan kunci belum ada, juga di v1.0.
- Versi Sah dari seed tidak berberkas dan tidak bertanda tangan.
- Tidak ada pemulihan otomatis setelah kegagalan sesudah keyring ditulis.

### Penggunaan AI

Kode krip-0.3 ditulis oleh Claude Code berdasarkan rencana yang saya telaah terlebih dahulu. Saya menjalankan `tsc`, lint, uji otomatis, dan uji manual sendiri; bukti hanya berasal dari perintah yang saya jalankan. Rinciannya ada di [AI_LOG.md](AI_LOG.md), entri [KRIP] K1 sampai K7.

## Kriptografi: v1.0

Di v1.0 semua mekanisme kriptografi dievaluasi pada aplikasi yang sudah lengkap.

### Menjalankan uji

Dari klon bersih, tanpa basis data, kunci, atau `.env`:

```bash
cd apps/web
npm ci
npm run uji:kripto
```

Yang diharapkan: semua berkas uji lulus. Di Windows, tiga uji izin berkas dilewati karena mode berkas POSIX tidak berlaku di sana.

Untuk seluruh uji unit, buat dulu Prisma Client. Perintah itu butuh `DATABASE_URL` terisi, tetapi tidak menyambung ke basis data:

```bash
npx prisma generate
npm test
```

### Mencoba pengesahan dan Verify file

1. Jalankan aplikasi dengan langkah di [Tugas 2, bagian 2](#2-menjalankan-secara-lokal).
2. Siapkan kunci induk, yang dipakai saat PDF diunggah dan diunduh: [Menyiapkan kunci](#menyiapkan-kunci).
3. Siapkan kunci penandatangan dan keyring, yang dipakai saat versi disahkan: [Menyiapkan kunci penandatangan](#menyiapkan-kunci-penandatangan-untuk-menjalankan-pengesahan).
4. Mulai ulang `npm run dev` dan masuk sebagai Admin.
5. Unggah PDF sebagai versi baru, sahkan, unduh, lalu periksa di `/admin/verifikasi`. PDF hasil unduhan dinyatakan asli dan sah bila tanggal berlakunya sudah tiba dan belum ada versi yang lebih baru. PDF yang diubah dinyatakan tidak cocok.

Semua berkas kunci harus berada di luar repository.

### Dokumen

| Isi | Lokasi |
|---|---|
| Skenario, uji kritis, hasil, temuan, titik lemah integrasi, dan keterbatasan | [EVALUASI.md](EVALUASI.md) |
| Semua mekanisme, parameter, dan standarnya | [KEPUTUSAN.md](KEPUTUSAN.md) bagian 12.1 |
| Kunci: tujuan, tempat simpan, dan siklus hidup | [docs/kriptografi/peran-kunci.md](docs/kriptografi/peran-kunci.md) |
| Alur pengesahan dan verifikasi | [docs/kriptografi/alur-tanda-tangan.md](docs/kriptografi/alur-tanda-tangan.md) |
| Kebutuhan sampai hasil uji | [docs/keterlacakan.md](docs/keterlacakan.md) |

## Dokumen Teknis Praktikum PAW

Dokumen Teknis Praktikum Pengembangan Aplikasi Web (052356) tersebar di dua repository:

- Modul 1–3: [praktikum-paw](https://github.com/arifmuftitharsa/praktikum-paw/tree/main/docs/praktikum)
- Modul 4 dan seterusnya: [docs/praktikum](docs/praktikum/) di repository ini

## Penggunaan AI

Pengembangan Kyrion dibantu oleh Claude, asisten AI dari Anthropic. Bagian ini menjelaskan untuk apa Claude dipakai, apa yang tetap menjadi tanggung jawab saya, dan bagaimana hasilnya diverifikasi. Catatan per sesi tercatat di [AI_LOG.md](AI_LOG.md).

### Peran Claude

1. **Memahami konsep dan tugas.** Claude membantu saya memahami konsep yang baru bagi saya, seperti Next.js App Router, Server Component dan Server Action, Prisma, validasi Zod, serta sesi berbasis cookie. Claude juga membantu menafsirkan ketentuan setiap tugas dari RPS, slide, dan halaman LMS.
2. **Merencanakan alur pengerjaan.** Claude membantu memecah setiap tugas menjadi langkah kecil yang berurutan, sehingga saya dapat mengeksekusi dan memeriksa hasilnya satu per satu.
3. **Menyusun dan menyesuaikan PRD.** Claude membantu menyusun dokumen kebutuhan produk Kyrion dan menyesuaikannya ketika ada keputusan baru.
4. **Menulis kode.** Sebagian besar kode ditulis oleh Claude berdasarkan instruksi dan rencana yang terlebih dahulu saya telaah dan setujui. Claude juga menjalankan pemeriksaan otomatis, yaitu uji Vitest, pemeriksaan tipe, lint, dan build.
5. **Merancang pengujian.** Claude membantu merancang skenario uji manual, termasuk kasus penolakan dan uji keamanan, yang kemudian saya jalankan sendiri.
6. **Merancang tampilan v1.0.** Claude membuat purwarupa, mengukur, dan membangun tampilan baru. Arah dan logonya saya pilih, dan rancangannya saya setujui sebelum dibangun.

### Peran dan tanggung jawab saya

- **Menetapkan keputusan.** Kebutuhan produk dan keputusan teknis ditetapkan oleh saya. Sampai v0.3, setiap rencana perubahan kode saya telaah sebelum dijalankan, lalu saya setujui, revisi, atau tolak. Contohnya, masukan tanggal diganti menjadi tiga kolom setelah saya menilai format tanggal bawaan browser membingungkan. Pada v1.0, sebagian besar perubahan disiapkan Claude sebagai patch: saya menyetujui rencananya, memasangnya, dan menggabungkannya ke `main` setelah CI lulus.
- **Menjalankan pengujian.** Pada v0.1 saya menjalankan audit Lighthouse dan memeriksa tampilan di tiga ukuran layar. Pada v0.2 saya menjalankan 20 skenario CRUD dan relasi, 4 uji penolakan Zod, serta pengecekan langsung ke basis data dengan `psql`. Uji manual ini menemukan masalah yang lolos dari uji otomatis, yaitu dua bug pada tahap awal, dua bug pada unggah PDF, dan satu masalah tata letak formulir perubahan, ditambah satu kejadian pada skenario 16 yang penyebabnya belum dipastikan (lihat Tugas 2, bagian 8).
- **Memahami kode.** Saya memastikan dapat menjelaskan setiap bagian kode yang dikumpulkan, termasuk alasan di balik setiap keputusan rancangan.

### Batasan penggunaan

- Claude tidak menerima isi berkas `.env`, kata sandi, token, maupun kredensial lain.
- Bukti yang dinilai, yaitu uji di server, skor Lighthouse, dan hasil evaluasi, berasal dari perintah yang saya jalankan sendiri atau dari CI. Uji yang dijalankan Claude ditandai "di lingkungan AI" di [AI_LOG.md](AI_LOG.md), dan gambar di panduan pengguna diambilnya dari aplikasi dengan data sintetis. Claude tidak mengarang data bukti.
- Pada evaluasi asisten v1.0, soal, kunci, dan penilaian isi jawaban disusun Claude, dan saya memeriksa sampelnya ([PROTOKOL.md](docs/evaluasi/PROTOKOL.md) bagian 9 dan 11).
- Commit memakai identitas saya, tanpa mencantumkan Claude sebagai kontributor.
- Penggunaan AI mengikuti ketentuan setiap mata kuliah dan arahan dosennya.

**Pemilik produk:** Arif Mufti Tharsa
