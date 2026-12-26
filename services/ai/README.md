# Layanan AI Kyrion

Folder ini berisi dua proses Python:

- **`kyrion_asisten`**: layanan HTTP internal yang menjawab pertanyaan. Rancangan dan kontraknya ada di
  [docs/arsitektur.md](../../docs/arsitektur.md).
- **`kyrion_indexer`**: mengubah versi regulasi yang sudah disahkan menjadi potongan teks berembedding
  (`document_chunks`). Alurnya:

```mermaid
flowchart LR
  A[index_jobs MENUNGGU] -->|klaim FOR UPDATE SKIP LOCKED| B[BERJALAN]
  B --> C{verifikasi: sidik, HMAC, Ed25519}
  C -->|gagal| G[GAGAL + audit GAGAL_VERIFIKASI]
  C -->|lolos| D[ekstraksi PDF, salin gambar isi, potong, embedding]
  D -->|satu transaksi: hapus lama, sisip baru| S[SELESAI]
  D -->|galat sementara| A
```

Keputusan terkait: [KEPUTUSAN.md](../../KEPUTUSAN.md) bagian 11 (K-12), [ADR-0002](../../docs/adr/0002-model-llm-gemini.md)
(addendum 2026-12-11), [peran-kunci.md](../../docs/kriptografi/peran-kunci.md) bagian 4.

## Menjalankan

Python 3.14. Semua perintah dari folder ini. Dependensi dikunci dengan hash.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install --require-hashes -r requirements.lock -r requirements-dev.lock
```

Memperbarui kunci setelah mengubah `requirements*.in`:

```powershell
uv pip compile requirements.in --generate-hashes --python-version 3.14 -o requirements.lock
uv pip compile requirements-dev.in --generate-hashes --python-version 3.14 --python-platform windows -o requirements-dev.lock
```

### Asisten

Isi variabel ini di sesi terminal, lalu jalankan `python -m kyrion_asisten`:

| Variabel | Wajib | Isi |
|---|---|---|
| `KYRION_AI_TOKEN` | ya | Token acak minimal 32 karakter, sama dengan di `apps/web/.env.local` |
| `KYRION_AGENT_DB_URL` | ya | URL PostgreSQL. Di produksi memakai peran `kyrion_agent` yang hanya bisa membaca; di komputer sendiri boleh akun dari `.env` |
| `GOOGLE_API_KEY` | ya | Kunci API Gemini |
| `KYRION_MODEL_UTAMA`, `KYRION_MODEL_CADANGAN` | tidak | Bawaan `gemini-3.5-flash-lite` dan `gemini-3.1-flash-lite` |

Tiga variabel wajib juga bisa dibaca dari berkas dengan akhiran `_FILE`. Layanan siap bila `http://localhost:8000/healthz`
menjawab 200; pakai `http://localhost:8000` sebagai `KYRION_AI_URL`. Port 8000 terbuka di semua antarmuka jaringan, jadi
tolak akses dari jaringan bila firewall bertanya. Asisten baru bisa menjawab sesudah indexer memproses dokumennya.

### Variabel lingkungan indexer

Indexer tidak membaca berkas `.env`; isi variabel sendiri di sesi (atau lewat secret). Dua rahasia boleh diberikan
lewat berkas dengan akhiran `_FILE` (isi salah satu, bukan keduanya). Pesan galat hanya menyebut nama variabel.

| Variabel | Wajib | Isi |
|---|---|---|
| `KYRION_INDEXER_DB_URL` (atau `KYRION_INDEXER_DB_URL_FILE`) | ya | URL PostgreSQL untuk peran `kyrion_indexer` (skema `postgresql://`) |
| `GOOGLE_API_KEY` (atau `GOOGLE_API_KEY_FILE`) | ya | Kunci API Gemini |
| `KYRION_STORAGE_DIR` | ya | Folder berkas PDF; sama dengan yang dipakai web app. Pasang **baca-saja** untuk indexer |
| `KYRION_KEYRING_FILE` | ya | Berkas keyring (kunci publik tanda tangan) |
| `KYRION_MASTER_KEY_FILE` | ya | Berkas kunci induk HMAC, dibaca saja (K-12) |
| `KYRION_EMBED_RPM` | tidak | Permintaan embedding per menit. Bawaan 10, rentang 1-1000 |
| `KYRION_EMBED_BATCH` | tidak | Potongan per panggilan embedding. Bawaan 16, rentang 1-100 |
| `KYRION_SALIN_MODEL` | tidak | Model penyalin gambar isi. Bawaan `gemini-3.5-flash-lite` (kuota dipakai bersama asisten) |
| `KYRION_POLLING_DETIK` | tidak | Selang antar siklus untuk `polling`. Bawaan 10, rentang 1-3600; efektif minimal 5 detik |

### Perintah indexer

Proses antrean sampai kosong lalu keluar (`--maks N` membatasi jumlah pekerjaan):

```powershell
python -m kyrion_indexer sekali
```

Ulangi terus sampai Ctrl+C (`--selang DETIK` menimpa `KYRION_POLLING_DETIK`, minimal 5):

```powershell
python -m kyrion_indexer polling
```

### Kode keluar indexer

| Kode | Arti |
|---|---|
| 0 | Selesai (antrean kosong, atau siklus berhenti setelah galat sementara embedding) |
| 1 | Galat tak dikenal; pekerjaan yang sedang jalan dikembalikan ke `MENUNGGU` tanpa mengurangi percobaan |
| 2 | Konfigurasi tidak valid, atau keyring, kunci induk, atau storage tidak tersedia; pekerjaan dikembalikan, jatah percobaan dikembalikan |
| 3 | Kunci API Gemini ditolak (401/403) atau model penyalin tidak ditemukan (404, `salin-model-tidak-ditemukan`); pekerjaan dikembalikan, jatah percobaan dikembalikan |
| 130 | Dihentikan Ctrl+C |

Log berupa JSON per baris ke stderr: id pekerjaan, id versi, kode, jumlah potongan. Isi dokumen, kunci API, dan URL
basis data tidak pernah dicatat.

### Uji

```powershell
python -m ruff format --check .
python -m ruff check .
python -m pytest
```

Tanpa basis data dan tanpa kunci API: PDF sintetis dan klien embedding tiruan. Uji integrasi PostgreSQL (`-m integrasi`)
dilewati kecuali `KYRION_INDEXER_DB_URL` (peran `kyrion_indexer`) dan `KYRION_UJI_DB_URL` (peran pemilik, untuk data
sintetis) diisi, dan harus mengarah ke basis sementara, bukan basis dev yang berisi data nyata. CI
menjalankannya dengan basis data sementara.

## Menjalankan evaluasi asisten

Aturannya di `docs/evaluasi/PROTOKOL.md`. Soal dan hasil mentah memuat isi dokumen, jadi keduanya tidak masuk repository.

Di laptop, dari `services/ai`: periksa soal sebelum dibekukan (tanpa kunci API dan tanpa basis data).

```powershell
.venv\Scripts\python tests\evaluasi\jalankan_evaluasi.py periksa
```

Di VM, dari root repository, sesudah berkas soal disalin ke `~/evaluasi/soal`. `kc` adalah pintasan compose di
`deploy/README-produksi.md`. Yang diuji adalah kode di dalam image, jadi runner menolak bila image belum dibangun ulang
sesudah `git pull`. Putaran yang terputus dilanjutkan dengan perintah yang sama.

```bash
sudo install -d -o 10001 -g 10001 ~/evaluasi/hasil
kc run --rm --no-deps -e KYRION_COMMIT="$(git rev-parse HEAD)" \
  -v "$PWD:/repo:ro" -v "$HOME/evaluasi/soal:/soal:ro" -v "$HOME/evaluasi/hasil:/hasil" \
  --entrypoint python ai /repo/services/ai/tests/evaluasi/jalankan_evaluasi.py \
  jalan --soal /soal --keluaran /hasil/putaran-1.jsonl
```

Kembali di laptop, sesudah hasilnya disalin ke `docs/evaluasi/bukti`: nilai isi jawaban secara buta, lalu ringkas.

```powershell
$b = '..\..\docs\evaluasi\bukti'
.venv\Scripts\python tests\evaluasi\jalankan_evaluasi.py label --buta $b\putaran-1.jsonl.buta.jsonl --label $b\label-1.jsonl
.venv\Scripts\python tests\evaluasi\jalankan_evaluasi.py laporan --keluaran $b\putaran-1.jsonl --label $b\label-1.jsonl
```

## Pemulihan manual (SQL sebagai `kyrion_ddl`)

Indexer tidak pernah mengulang pekerjaan `GAGAL` dan `kyrion_app` hanya punya `SELECT, INSERT` pada `index_jobs`; pemulihan dilakukan operator dengan peran
`kyrion_ddl`, setelah penyebabnya diperbaiki. Lihat dulu pekerjaan yang gagal:

```sql
SELECT id, version_id, status, attempts, failure_reason, started_at, finished_at
FROM index_jobs
WHERE status = 'GAGAL'
ORDER BY updated_at DESC;
```

- **`BERJALAN` basi.** Tidak perlu SQL: tiap siklus indexer memulihkan pekerjaan `BERJALAN` yang `started_at`-nya lebih
  dari 15 menit. Bila `attempts` masih di bawah 3 pekerjaan kembali ke `MENUNGGU`; bila sudah 3 menjadi `GAGAL` dengan
  `failure_reason = 'percobaan-habis'`.
- **`GAGAL` karena galat sementara** (`percobaan-habis`, mis. kuota Gemini habis), setelah penyebabnya pulih:

```sql
UPDATE index_jobs
   SET status = 'MENUNGGU', attempts = 0, started_at = NULL, finished_at = NULL,
       failure_reason = NULL, updated_at = now()
 WHERE id = '<id pekerjaan>' AND status = 'GAGAL' AND failure_reason = 'percobaan-habis';
```

- **`GAGAL` karena verifikasi** (versi punya baris audit `GAGAL_VERIFIKASI`): jangan direset dengan SQL. Penyebabnya
  berkas, tag, atau tanda tangan yang tidak sah; perbaiki lewat pengesahan versi yang sah.
- **Kode lain** (`ekstraksi-gagal`, `ekstraksi-kosong`, `potongan-kosong`, `embedding-tidak-valid`) akan gagal lagi dengan
  berkas yang sama; reset hanya bila kode atau berkasnya sudah diperbaiki.

Potongan lama tidak perlu dihapus manual: penulisan akhir mengganti seluruh potongan versi itu dalam satu transaksi.

## Memeriksa salinan gambar

Salinan buatan model bisa salah; cocokkan **setiap** salinan dengan PDF sebelum dipercaya. Jalankan sebagai `kyrion_ddl`:

```sql
SELECT page_start, page_end, heading, content
FROM document_chunks
WHERE version_id = '<id versi>'
  AND (content LIKE '%[Salinan otomatis%' OR content LIKE '%belum dapat dibaca]%')
ORDER BY ordinal;
```

Buka PDF pada halaman yang disebut penanda, bandingkan tiap angka, sel, dan rumus. Periksa juga log `gambar_tak_terbaca`.

Gambar yang tersaring (terlalu kecil, hiasan berulang, atau latar) tidak meninggalkan penanda maupun log penyalinan. Karena
itu cocokkan juga **jumlah penanda** dengan jumlah tabel dan rumus bergambar di PDF.

## Mengindeks ulang versi yang sudah `SELESAI`

Diperlukan agar versi lama mendapat salinan gambar. **Peringatan:** asisten hanya membaca versi berstatus `SELESAI`, jadi
versi itu hilang dari asisten sampai indeks ulang berhasil. Sebagai `kyrion_ddl`:

```sql
UPDATE index_jobs
   SET status = 'MENUNGGU', attempts = 0, started_at = NULL, finished_at = NULL,
       failure_reason = NULL, updated_at = now()
 WHERE version_id = '<id versi>' AND status = 'SELESAI';
```

Lalu jalankan `python -m kyrion_indexer sekali`. Di produksi indexer berjalan terus (`compose.prod.yaml`) dan mengambilnya
sendiri. Potongan lama diganti dalam satu transaksi.

## Perilaku yang diketahui

- **Ctrl+C di tengah pekerjaan** menutup koneksi tanpa mengembalikan pekerjaan; statusnya tertinggal `BERJALAN` sampai
  dipulihkan sebagai basi (15 menit, `BASI_MENIT` di `kyrion_indexer/antrean.py`).
- **Satu berkas dengan izin rusak dapat menahan antrean.** Galat I/O selain "tidak ada" saat membuka berkas storage
  (izin ditolak, mount rusak) dianggap masalah lingkungan: pekerjaan dikembalikan dan proses berhenti dengan kode 2, jadi
  pekerjaan itu diklaim lagi di setiap jalan berikutnya sampai izinnya diperbaiki. Berkas yang hanya tidak ada, terlalu
  besar (> 10 MiB), atau kuncinya tidak valid menandai versi itu `GAGAL` dengan audit, tanpa menghentikan proses.
- **Galat sementara embedding menghentikan siklus.** Pekerjaan dikembalikan ke `MENUNGGU` tanpa mengurangi percobaan, lalu
  siklus itu berhenti (kode keluar 0) agar pekerjaan tidak diklaim ulang seketika; siklus `polling` berikutnya
  melanjutkan. Bila `attempts` melebihi 3 saat diklaim, pekerjaan menjadi `GAGAL` (`percobaan-habis`).
- **`MAX_ATTEMPTS` (3) dipegang `kyrion_indexer/antrean.py`**; `konfigurasi.py` dan `pipeline.py` tidak punya salinan.
- **Gambar isi disalin model** (lebar > 100 dan tinggi > 30 poin). Yang diabaikan: gambar lebih kecil (QR,
  logo); objek gambar yang sama di 3 halaman atau lebih (`MIN_HALAMAN_HIASAN`, mis. pita footer); dan gambar
  dengan lebih dari 150 huruf di dalam kotaknya (`MAKS_HURUF_DI_ATAS_GAMBAR`, latar surat). Halaman hampir tanpa
  teks tetap dicatat sebagai `halaman_minim_teks`. Batas penyalinan 5 panggilan per menit. Semua batas ini pilihan
  sendiri, bukan dari sumber.
- **Gambar yang gagal disalin tidak menggagalkan pekerjaan**: potongan memuat "[Gambar di halaman N belum dapat dibaca]"
  dan log `gambar_tak_terbaca` memuat halaman serta kode. Galat 429/5xx mengembalikan pekerjaan ke antrean; semua gambar
  disalin ulang pada percobaan berikutnya.
- **Tabel panjang bisa terbelah** menjadi dua potongan; potongan kedua tanpa penanda dan baris judul tabel.
- **Kalender bertabel dibaca dari sel**, bukan dari urutan teks, bila PDF memuat judul kolom "Bulan - Tahun". Tahun
  tanggal mengikuti label "Bulan - Tahun" terakhir dan naik satu bila bulannya lebih kecil dari bulan label. Bila label
  tidak ada, pembaca tabel menulis tanggal tanpa tahun; pemotong lalu masih menerapkan aturan tahun akademik (jalur lama)
  pada baris seperti itu, jadi tahunnya perlu dicocokkan dengan PDF.
- **Batas laju embedding free tier belum diverifikasi**; nilai bawaan `KYRION_EMBED_RPM` dan `KYRION_EMBED_BATCH`
  hanya tebakan konservatif.
- **Uji ujung ke ujung dengan Gemini nyata dan korpus kampus** dijalankan Arif di produksi: 60 soal, dua putaran
  (`docs/evaluasi/asisten.md`).
