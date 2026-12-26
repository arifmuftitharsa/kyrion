<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/merek/kyrion-logo-gelap.svg">
    <img src="docs/merek/kyrion-logo.svg" alt="Kyrion" width="240" height="48">
  </picture>
</h1>

[![CI](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/arifmuftitharsa/kyrion/actions/workflows/ci.yml?query=branch%3Amain)
[![Lisensi: Apache-2.0](https://img.shields.io/badge/lisensi-Apache--2.0-blue.svg)](LICENSE)

Regulasi kampus dengan riwayat versi, PDF yang bisa diperiksa keasliannya, dan asisten yang menyebut sumbernya.

[English](README.md) · Berjalan di [kyrion.app](https://kyrion.app) (khusus akun Universitas Pertamina)

![Asisten Kyrion menjawab pertanyaan beserta regulasi, versi, dan pasalnya](docs/ciptaan/panduan/tanya.png)

*Data dan jawabannya sintetis, bukan aturan kampus yang sebenarnya. Gambar halaman lain ada di [panduan penggunaan](docs/ciptaan/panduan-penggunaan.md).*

> **Status:** [`v1.0`](https://github.com/arifmuftitharsa/kyrion/releases/tag/v1.0). Riwayat rilis ada di [CHANGELOG.md](CHANGELOG.md).

[Latar belakang](#latar-belakang) · [Fitur](#fitur) · [Arsitektur](#arsitektur) · [Isi repository](#isi-repository) · [Keamanan](#keamanan) · [Evaluasi](#evaluasi) · [Pemasangan](#pemasangan) · [Menjalankan](#menjalankan) · [Pengujian](#pengujian) · [Deployment](#deployment) · [Teknologi](#teknologi) · [Dokumentasi](#dokumentasi) · [Keterbatasan](#keterbatasan) · [Berkontribusi](#berkontribusi) · [Penggunaan AI](#penggunaan-ai) · [Pemilik produk](#pemilik-produk) · [Lisensi](#lisensi)

## Latar belakang

Regulasi kampus terbit sebagai berkas PDF terpisah yang direvisi setiap tahun akademik. Berkasnya tidak disertai riwayat versi, tanggal berlaku, maupun bukti keaslian. Akibatnya mahasiswa bisa mengikuti ketentuan yang sudah tidak berlaku.

Kyrion menyimpan setiap versi regulasi dan menentukan versi mana yang berlaku pada tanggal tertentu. Sivitas melihat daftarnya atau bertanya ke asisten. Admin juga bisa membandingkan versi dan memeriksa apakah sebuah PDF memang yang disahkan. Namanya dari kata Yunani *kyrion*, "yang sah, yang berlaku".

## Fitur

- **Regulasi dan versinya.** Cari, saring, dan lihat versi yang berlaku hari ini beserta riwayatnya.
- **Asisten dengan sumber.** Menjawab pertanyaan sehari-hari dari versi yang berlaku, lalu menyebut dokumen, versi, dan pasalnya. Asisten bertanya balik bila waktunya tidak jelas, dan menolak bila dasarnya tidak ada di dokumen.
- **Pengesahan dan pemeriksaan.** Admin mengesahkan versi dengan tanda tangan digital, dan bisa mencocokkan PDF apa pun dengan catatan.
- **Pengelolaan.** Regulasi, kategori, versi, dan catatan perubahan, dengan log audit yang hanya bisa ditambah.
- **Percakapan pribadi.** Pengguna hanya melihat miliknya. Admin wajib menulis alasan untuk membukanya, dan pembukaannya tercatat.
- **Masuk tanpa kata sandi.** Kode sekali pakai dikirim ke email kampus, dengan batas percobaan.

| Riwayat versi | Pemeriksaan PDF, untuk Admin |
|---|---|
| ![Halaman regulasi dengan versi yang berlaku hari ini, linimasa, dan versi sebelumnya](docs/ciptaan/panduan/linimasa-versi.png) | ![Hasil pemeriksaan PDF: asli, tetapi sudah digantikan versi yang lebih baru](docs/ciptaan/panduan/periksa-berkas.png) |

## Arsitektur

```mermaid
flowchart LR
  U[Peramban] -->|HTTPS| N[Nginx]
  N --> W[Aplikasi web<br/>Next.js]
  W --> D[(PostgreSQL<br/>pgvector)]
  W -->|jaringan internal| A[Asisten<br/>FastAPI, Google ADK]
  I[Indexer<br/>Python] --> D
  A --> D
  A --> G[Gemini API]
  I --> G
```

### Dari pertanyaan sampai jawaban

```mermaid
flowchart LR
  Q[Pertanyaan] --> R{Router<br/>kode biasa}
  R -->|waktu tidak jelas| B[Bertanya balik]
  R -->|tidak ada yang cocok| T[Menolak]
  R -->|versi yang berlaku| M[Agen<br/>Gemini, satu alat cari]
  M -->|dasarnya tidak ada| T
  M --> V{Validator<br/>kode biasa}
  V -->|kutipan cocok| J[Jawaban dengan sumber]
  V -->|tidak cocok| T
```

Tiga keputusan yang membentuk rancangannya:

1. **Versi dipilih kode, bukan model.** Router menentukan tanggal dan versi yang berlaku sebelum agen bekerja. Agen hanya bisa mencari di versi itu.
2. **Setiap kutipan diperiksa.** Jawaban yang kutipannya tidak cocok dengan teks sumber tidak ditampilkan. Dokumen, versi, dan pasalnya diisi server, bukan model.
3. **Yang belum terverifikasi tidak diindeks.** Indexer memeriksa hash, HMAC, dan tanda tangan PDF sebelum asisten boleh memakainya.

Rinciannya di [docs/arsitektur.md](docs/arsitektur.md), dan alasannya di [catatan keputusan](docs/adr/README.md).

## Isi repository

| Lokasi | Isi |
|---|---|
| `apps/web` | Aplikasi web, REST API, skema basis data, dan migrasi |
| `services/ai` | Asisten dan pengindeks dokumen |
| `deploy` | Pemasangan produksi, peran basis data, cadangan, dan Nginx |
| `security` | Analisis risiko, pengerasan, aturan deteksi, playbook, dan bukti |
| `docs` | Kebutuhan, arsitektur, API, evaluasi, dan panduan pengguna |

## Keamanan

Kebutuhan perlindungan data dan mekanismenya:

| Data | Tujuan | Mekanisme |
|---|---|---|
| PDF regulasi | Setiap perubahan ketahuan | SHA-256, diperiksa sebelum setiap unduhan |
| Catatan versi | Perubahan langsung di basis data ketahuan | HMAC-SHA256 dengan kunci turunan HKDF yang disimpan di luar basis data |
| Pengesahan | Pengesahan palsu ketahuan | Tanda tangan Ed25519 atas versi, sidik berkas, pengesah, dan waktunya, dengan putar dan cabut kunci |
| Kode masuk | Tetap rahasia bila basis data bocor | HMAC-SHA256, 8 digit, berlaku 5 menit, 3 percobaan |
| Log audit | Tidak bisa diubah diam-diam | Peran basis data aplikasi hanya bisa menambah dan membaca |
| Cadangan | Kerahasiaan | Dienkripsi age sebelum keluar dari server |
| Data dalam perjalanan | Kerahasiaan dan integritas | TLS 1.2 dan 1.3 |

Hak akses diperiksa di server pada setiap halaman, aksi, dan endpoint. Agen hanya punya satu alat baca, dan layanannya tidak bisa dijangkau dari internet. Risiko yang tersisa ditulis terbuka di [docs/keamanan.md](docs/keamanan.md). Lihat juga [panduan kriptografi](docs/kriptografi/README.md), serta model ancaman, uji, dan playbook di [security/](security/).

## Evaluasi

| Bidang | Hasil |
|---|---|
| Kebutuhan | 23 dari 24 kebutuhan wajib terpenuhi, 1 sebagian |
| Asisten | Perilaku sesuai pada 57 dari 60 soal di putaran terakhir |
| Red team AI | 1 dari 40 serangan berhasil |
| Pemeriksaan keamanan di produksi | 19 dari 19 lulus |
| Performa (lab) | LCP terburuk 1,65 detik dan INP 46 ms; median CLS 0, dengan satu pencilan 0,527 dari 40 pengukuran |
| Aksesibilitas (Lighthouse) | 100 di keempat halaman yang diukur |

Angka performa adalah hasil lab. Asisten dan red team diuji sebelum perapian kode terakhir dan tidak diulang. Kemudahan pakai belum diuji pada responden. Soal dan penilaian asisten disusun AI, dengan sampel yang diperiksa pengembang. Metode dan batasannya ada di [docs/evaluasi/](docs/evaluasi/README.md).

## Pemasangan

Yang dibutuhkan: Node.js 24 dan Docker.

```bash
git clone https://github.com/arifmuftitharsa/kyrion.git
cd kyrion
cp .env.example .env              # isi nilai POSTGRES_*
docker compose up -d --wait db

cd apps/web
npm ci
cp .env.example .env.local        # isi variabel di tabel bawah
npx prisma migrate dev
npx prisma generate
npx prisma db seed
```

Isi `apps/web/.env.local`:

| Variabel | Nilai untuk pengembangan |
|---|---|
| `DATABASE_URL` | Host `127.0.0.1`, port `5433`, dengan akun dari `.env` |
| `ADMIN_SEED_EMAIL` | Alamat rekaan di `universitaspertamina.ac.id` |
| `EMAIL_ADAPTER` | `konsol`, supaya kode masuk tercetak di terminal |
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | Minimal 32 karakter acak, misalnya dari `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

## Menjalankan

```bash
npm run dev
```

Buka <http://localhost:3000>, masuk dengan alamat Admin dari seed, lalu salin kodenya dari terminal. Data seed sintetis.

Mengunggah dan mengesahkan PDF juga butuh [berkas kunci](docs/kriptografi/README.md#menyiapkan-kunci). Asisten bersifat opsional dan punya [langkahnya sendiri](services/ai/README.md). Langkah lengkapnya ada di [panduan pengembangan](docs/pengembangan.md).

## Pengujian

Dari `apps/web`:

```bash
npm run lint
npx tsc --noEmit
npm test                # uji unit
npm run uji:kripto      # hanya kriptografi; tanpa basis data dan kunci
```

CI menjalankannya di setiap pull request, bersama uji integrasi PostgreSQL, uji peramban di Chromium, pemeriksaan tata letak di Firefox dan WebKit, uji peran basis data, dan uji Python.

## Deployment

Produksi berjalan di satu server ARM dengan Docker Compose. Selain SSH, hanya Nginx yang bisa dijangkau dari internet. Satu perintah membuat cadangan, membangun image, menjalankan migrasi dan uji asap, lalu kembali ke image sebelumnya bila gagal:

```bash
bash deploy/pasang.sh <commit atau tag>
```

Penyiapan server, rahasia, dan pemulihan ada di [deploy/README-produksi.md](deploy/README-produksi.md).

## Teknologi

| Bagian | Teknologi |
|---|---|
| Web | Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3, Tailwind CSS 4.3.3 |
| Data | PostgreSQL 18 dengan pgvector, Prisma ORM 7.10.1, Zod 4.6.7 |
| Masuk | Better Auth 1.7.22 |
| Layanan AI | Python 3.14, FastAPI 0.168.1, Google ADK 2.16.0, google-genai 3.9.0 |
| Uji | Vitest 5.0.4, Playwright 1.66.1, pytest |
| Operasi | Docker Compose, Nginx, Let's Encrypt, GitHub Actions |

Versi persisnya dikunci di `apps/web/package-lock.json` dan `services/ai/requirements.lock`.

## Dokumentasi

| Topik | Dokumen |
|---|---|
| Kebutuhan dan keterlacakan | [docs/kebutuhan.md](docs/kebutuhan.md), [docs/keterlacakan.md](docs/keterlacakan.md) |
| Panduan pengguna bergambar | [docs/ciptaan/panduan-penggunaan.md](docs/ciptaan/panduan-penggunaan.md) |
| API | [docs/api/openapi.yaml](docs/api/openapi.yaml) |
| Panduan pengembangan dan peta kode | [docs/pengembangan.md](docs/pengembangan.md) |
| Kriptografi: keputusan dan evaluasi | [KEPUTUSAN.md](KEPUTUSAN.md), [EVALUASI.md](EVALUASI.md) |
| Keamanan: analisis risiko, kontrol, dan asesmen | [security/README.md](security/README.md) |
| Pencatatan ciptaan | [docs/ciptaan/README.md](docs/ciptaan/README.md) |
| Semua dokumen | [docs/README.md](docs/README.md) |
| Tugas per milestone | [v0.1](docs/tugas-1/README.md), [v0.2](docs/tugas-2/README.md), [v0.3](docs/tugas-3/README.md) |
| Praktikum | Modul 4 dan seterusnya di [docs/praktikum/](docs/praktikum/); modul 1 sampai 3 di [praktikum-paw](https://github.com/arifmuftitharsa/praktikum-paw/tree/main/docs/praktikum) |

## Keterbatasan

- Peran Admin diberikan lewat seed basis data, bukan lewat tampilan.
- Catatan perubahan antarversi ditulis manual, dan hanya Admin yang bisa membandingkan versi.
- Pengesahan ditandatangani dengan satu kunci aplikasi, bukan kunci pribadi setiap Admin.
- Versi yang ditandatangani dengan kunci yang sudah dicabut belum bisa ditandatangani ulang.
- Content Security Policy masih mengizinkan skrip inline.
- Pertanyaan dikirim ke Gemini API tanpa identitas pengguna, tetapi jangan mengetik data pribadi.

Dokumen kampus dipakai di produksi dengan izin dan tidak disertakan di repository ini.

## Berkontribusi

Kyrion dikelola satu orang. Laporan masalah diterima, dan cara mengusulkan perubahan ada di [CONTRIBUTING.md](CONTRIBUTING.md). Kerentanan dilaporkan secara tertutup menurut [SECURITY.md](SECURITY.md), dan jangan menguji kyrion.app.

## Penggunaan AI

Sebagian besar kode ditulis dengan bantuan Claude (Anthropic) dari rencana yang saya telaah. Keputusan produk, deployment, dan uji manual saya kerjakan sendiri, dan setiap perubahan saya gabungkan sesudah CI lulus. Claude tidak menerima isi `.env`, kata sandi, atau kunci. Pembagian perannya ada di [docs/penggunaan-ai.md](docs/penggunaan-ai.md), dan catatan per pekerjaan di [AI_LOG.md](AI_LOG.md).

## Pemilik produk

Arif Mufti Tharsa ([@arifmuftitharsa](https://github.com/arifmuftitharsa)), Ilmu Komputer, Universitas Pertamina. Kyrion adalah satu produk untuk tiga mata kuliah: Pengembangan Aplikasi Web, Kriptografi, serta Keamanan Komputasi dan Siber.

## Lisensi

[Apache-2.0](LICENSE) © Arif Mufti Tharsa. Lisensi pihak ketiga ada di [ATTRIBUTION.md](ATTRIBUTION.md).
