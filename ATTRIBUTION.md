# Atribusi

Kode Kyrion berlisensi Apache-2.0 (`LICENSE`), hak cipta 2026 Arif Mufti Tharsa. Berkas ini mencatat karya pihak ketiga yang dipakai beserta lisensinya. Lisensi dibaca dari metadata paket yang terpasang pada 26 Desember 2026.

## Yang tidak dicakup lisensi Kyrion

- **Dokumen regulasi kampus** milik Universitas Pertamina. Dokumennya dipakai di produksi dengan izin dosen pengampu PAW dan tidak disertakan di repository ini (`docs/adr/0002-model-llm-gemini.md`).
- **Nama dan merek** Universitas Pertamina dan pihak ketiga lain.

## Gagasan dan penelitian yang dirujuk

- Alghifari Rasyid Zola, *Versioned Retrieval-Augmented Generation (VersionRAG) untuk Penanganan Perubahan Versi pada Dokumen Legal*, Tugas Akhir, Universitas Pertamina, 2026. Pembimbing: Ade Irawan, Ph.D. Gagasan pencarian yang sadar versi berangkat dari penelitian ini.
- Huwiler, D., Stockinger, K., dan Fürst, J. (2025). *VersionRAG: Version-Aware Retrieval-Augmented Generation for Evolving Documents*. arXiv:2510.08109. Metode asal yang dipakai penelitian di atas; kodenya tidak dipakai.
- Sharfina, Z., dan Santoso, H. B. (2016). SUS versi Indonesia. doi:10.1109/ICACSIS.2016.7872776. Diturunkan dari Brooke (1996).

## Aplikasi web (`apps/web`), dependensi langsung

| Paket | Versi | Lisensi | Dipakai untuk |
|---|---|---|---|
| next | 16.4.6 | MIT | Kerangka web |
| react, react-dom | 19.3.1 | MIT | Antarmuka |
| better-auth | 1.7.22 | MIT | Login OTP dan sesi |
| @prisma/client, @prisma/adapter-pg | 7.10.1 | Apache-2.0 | Akses basis data |
| zod | 4.6.7 | MIT | Validasi masukan |
| server-only | 0.0.1 | MIT | Mencegah modul server masuk ke peramban |

Hanya untuk pengembangan dan pengujian: Playwright, Prisma CLI, dan TypeScript (Apache-2.0); dotenv (BSD-2-Clause); Tailwind CSS, Vitest, ESLint, `eslint-config-next`, Prettier, tsx, dotenv-cli, `@next/env`, dan paket `@types/*` (MIT).

Dependensi tidak langsung memakai MIT, Apache-2.0, ISC, BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0 (`minimatch`), Python-2.0 (`argparse`), Unlicense (`postgres`, `robust-predicates`), CC0-1.0 (`language-subtag-registry`), CC-BY-4.0 (`caniuse-lite`), MPL-2.0 (`lightningcss`, `axe-core`), EPL-2.0 (`elkjs`, dibawa Prisma CLI), dan LGPL-3.0-or-later (pustaka biner libvips untuk `sharp`, bawaan Next.js dan tidak diubah). Daftar lengkapnya di `apps/web/package-lock.json`.

## Layanan AI (`services/ai`), dependensi langsung

| Paket | Versi | Lisensi | Dipakai untuk |
|---|---|---|---|
| google-adk | 2.16.0 | Apache-2.0 | Kerangka agen |
| google-genai | 3.9.0 | Apache-2.0 | Klien Gemini API |
| fastapi | 0.168.1 | MIT | Endpoint internal |
| uvicorn | 0.58.0 | BSD-3-Clause | Server ASGI |
| pydantic | 2.14.4 | MIT | Skema data |
| asyncpg | 0.32.0 | Apache-2.0 | Akses basis data |
| pdfplumber | 0.11.11 | MIT | Membaca PDF |
| cryptography | 51.0.1 | Apache-2.0 atau BSD-3-Clause | Verifikasi tanda tangan |

Hanya untuk pengujian: pytest dan Ruff (MIT).

Dependensi tidak langsung memakai MIT, MIT-0 (`cffi`), MIT-CMU (`pillow`), Apache-2.0, BSD-2-Clause, BSD-3-Clause, PSF-2.0 (`typing-extensions`), dan MPL-2.0 (`certifi`). Daftar lengkap berhash di `services/ai/requirements.lock`.

## Aset

| Aset | Sumber | Lisensi |
|---|---|---|
| Fon Geist dan Geist Mono | Google Fonts lewat `next/font` | SIL Open Font License 1.1 |
| Huruf KYRION pada logo | Outline Outfit dari [The Outfit Project Authors](https://github.com/Outfitio/Outfit-Fonts), jaraknya disesuaikan | SIL Open Font License 1.1 |
| Bentuk ikon antarmuka (`apps/web/components/Ikon.tsx`) | [Lucide](https://lucide.dev) 1.96.0, sebagian berasal dari Feather | ISC, dan MIT untuk yang berasal dari Feather; teksnya di `docs/lisensi/lucide.txt` |
| Logo dan ikon Kyrion (`docs/merek/`, `apps/web/app/icon.svg`, `favicon.ico`) | Dibuat untuk Kyrion dengan bantuan Claude | Apache-2.0, bagian dari Kyrion |

## Perangkat lunak server dan layanan luar

PostgreSQL dan pgvector (PostgreSQL License), Nginx (BSD-2-Clause), Node.js (MIT), Python (PSF-2.0), dan Docker Engine (Apache-2.0) dipakai apa adanya. Layanan luar tunduk pada ketentuan penyedianya: Gemini API (Google), Mailtrap, Oracle Cloud, dan Let's Encrypt.

## Kecerdasan artifisial

Sebagian besar kode dan dokumen ditulis dengan bantuan Claude (Anthropic), lalu ditinjau dan diuji oleh penulis. Rinciannya per tanggal ada di `AI_LOG.md`.
