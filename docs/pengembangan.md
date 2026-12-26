# Panduan pengembangan

Cara menjalankan Kyrion di komputer sendiri, menguji, dan mengenali isi kodenya.

## Menjalankan secara lokal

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
- Untuk menjalankan pengesahan versi, kunci penandatangan harus disiapkan dulu: lihat [Menyiapkan kunci](kriptografi/README.md#menyiapkan-kunci).

> **Peringatan:** seed memakai `upsert` sehingga aman dijalankan ulang tanpa menggandakan data, tetapi baris seed yang sudah diubah manual akan dikembalikan ke nilai awalnya. Butir perubahan milik versi seed dihapus lalu dibuat ulang, dan akun Admin dikembalikan ke peran ADMIN dan aktif pada setiap seed.

### Asisten tanya-jawab

Tanpa layanan AI, halaman lain tetap berjalan dan `/tanya` menampilkan pesan tidak tersedia. Untuk memakainya, isi `KYRION_AI_URL` dan `KYRION_AI_TOKEN` di `apps/web/.env.local`, lalu jalankan `services/ai` dengan token yang sama ([services/ai/README.md](../services/ai/README.md)).

### Build produksi

Dari `apps/web`: `npm run build`, lalu `npm start`. Build tidak membutuhkan basis data; `npm start` membutuhkannya saat halaman diminta. Deployment ke server ada di [deploy/README-produksi.md](../deploy/README-produksi.md).

## Konfigurasi

Semua konfigurasi dibaca dari variabel lingkungan. Contoh tanpa rahasia ada di [.env.example](../.env.example) (PostgreSQL lokal) dan [apps/web/.env.example](../apps/web/.env.example) (aplikasi). Fungsi tiap variabel dijelaskan di [docs/keamanan.md](keamanan.md) bagian 5, dan variabel layanan asisten di [services/ai/README.md](../services/ai/README.md).

## Pengujian

Dari `apps/web`:

```bash
npm run format:check
npm run lint
npx tsc --noEmit
npm test
npm run uji:kripto     # hanya kriptografi; tanpa basis data dan kunci
```

`npm test` butuh Prisma Client. Bila belum ada, buat dengan `npx prisma generate`: perintah itu butuh `DATABASE_URL` terisi, tetapi tidak menyambung ke basis data.

Uji integrasi dan uji peramban butuh basis data khusus bernama `kyrion_uji`. Salin `.env.test.example` ke `.env.test`, isi nilainya, lalu jalankan:

```bash
npm run test:integrasi
npm run e2e
```

`npm run e2e` menghapus dan mengisi ulang basis data itu, dan memakai asisten tiruan (`e2e/asisten-tiruan.ts`), jadi tidak pernah memanggil Gemini. Semua uji di atas, uji `services/ai`, dan uji peran basis data berjalan di [CI](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml) pada setiap pull request. Di sana, tata letak semua halaman juga diperiksa di Firefox dan di WebKit, mesin peramban Safari.

Uji layanan AI dijelaskan di [services/ai/README.md](../services/ai/README.md).

## Struktur folder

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
    │   │   ├── penandatangan.ts, tanda-tangan.ts, keyring.ts  # Pengesahan Ed25519 dan keyring (F-32, F-33)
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
| `Kerangka` | Bilah atas (di bawah 1024 px, atau saat panel dilipat) dan panel menu untuk pengguna yang sudah masuk, dengan isi menurut peran dari `lib/menu.ts` (hanya tampilan; otorisasi di `wajibMasuk()`, `wajibAdmin()`, dan `jagaRoute()`). |
| `Laci` | Client Component. Wadah panel menu: laci (Popover API) di layar sempit, menempel di kiri di layar lebar; menutup setelah pindah halaman. |
| `TombolBilah` | Client Component. Melipat dan membentangkan panel menu di layar lebar. Pilihannya disimpan di cookie `kyrion_bilah`, yang dibaca `app/layout.tsx` supaya HTML pertama sudah sesuai dan isi tidak bergeser. Kelasnya memakai varian `bilah:` di `globals.css`. |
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
