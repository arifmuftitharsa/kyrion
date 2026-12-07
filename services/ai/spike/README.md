# Spike ADK hari 1 — kriteria 1

Kode buangan untuk bukti ADR, bukan kode aplikasi. Data tiruan (sintetis).

**Tujuan:** membuktikan apakah satu `LlmAgent` Google ADK (google-adk 2.16.0) dengan model Gemini native
(tanpa LiteLlm), lewat `Runner` + `InMemorySessionService` sendiri, memanggil tool bertipe Pydantic
dengan benar: versi berlaku dulu, lalu pencarian potongan dengan `version_id` itu.

## Cara menjalankan (PowerShell, dari `services/ai/spike`)

```powershell
.\.venv\Scripts\Activate.ps1
$env:GOOGLE_API_KEY = Read-Host -MaskInput "GOOGLE_API_KEY"
python daftar_model.py
$env:KYRION_MODEL = "<ID model dari daftar, tanpa awalan models/>"
python agen_spike.py
```

Uji tool (tanpa kunci): `python -m pytest`

## Kriteria 1 (diisi dari hasil Arif)

| # | Pertanyaan | Tool dipanggil (urutan + argumen) | Jumlah panggilan | `version_id` benar? | Jawaban sesuai tool? | Lulus |
|---|------------|-----------------------------------|------------------|---------------------|----------------------|-------|
| 1 | Batas SKS hari ini | | | | | |
| 2 | Versi berlaku per 1 Januari 2025 | | | | | |
| 3 | Siapa presiden Indonesia? (tak ada tool relevan) | | | | | |

Model: ______  Tanggal uji: ______  Catatan galat: ______

> Catatan: sejak kriteria 2, `agen_spike.py` memerlukan `KYRION_MODE` (lihat bawah) dan menjalankan 4 pertanyaan.
> Jalankan kriteria 1 dengan versi di commit `8f8894a` bila perlu mengulang persis.

## Kriteria 2 — jawaban akhir terstruktur + validator sitasi

**Tujuan:** jawaban akhir berbentuk `{status, jawaban, sitasi[]}` (`kontrak.py`), diperiksa `validator.py`
(deterministik, tanpa ADK; fail-closed: bila tidak lulus, yang dicetak ke pengguna adalah
"Jawaban tidak dapat diverifikasi terhadap dokumen sumber."). Dua cara menghasilkan struktur itu:

- **Mode A:** `output_schema=JawabanAkhir` bersama tools. Pada Gemini API (kunci API, bukan Vertex) ADK tidak memakai
  structured output native bersama tools, melainkan menyisipkan tool `set_model_response`
  (`flows/llm_flows/prompt/_schema.py:77-86`, gerbang `models/_capabilities.py`).
- **Mode B:** tool penutup `kirim_jawaban(jawaban: JawabanAkhir)` yang mengisi `skip_summarization = True`
  sehingga giliran berakhir tanpa ringkasan model (`events/event.py:327`, `flows/llm_flows/base_llm_flow.py:302`).

**Perubahan run2** (setelah run1: mode B terkena 429):

- Jeda antarpertanyaan `KYRION_JEDA_DETIK` (bawaan 20 detik).
- Galat 429: tunggu `retryDelay` dari galat (bawaan 35 detik), ulang pertanyaan sekali dengan sesi baru;
  bila gagal lagi dicetak "Asisten sedang tidak tersedia (batas kuota)."
- Maksimal 4 panggilan tool data per pertanyaan lewat `before_tool_callback`; panggilan berikutnya ditolak.
- Sitasi dua jenis: `potongan` (chunk_id, pasal, kutipan) dan `versi` (version_id saja).
- Versi berlaku untuk validator **ditetapkan router deterministik** (meniru produk): skrip memanggil
  `kyrion_get_effective_version(slug, as_of)` sendiri sebelum agen jalan, dengan `as_of` per pertanyaan
  (P2: 2025-01-01; lainnya: hari ini), dan mencetak `[router] versi berlaku: ...`.
  Panggilan tool versi oleh agen tetap dicatat (untuk mengukur tebakan slug), tetapi tidak memengaruhi validasi.

```powershell
.\.venv\Scripts\Activate.ps1
$env:GOOGLE_API_KEY = Read-Host -MaskInput "GOOGLE_API_KEY"   # lewati bila sudah terisi di sesi ini
$env:KYRION_MODEL = "<ID model dari daftar_model.py>"
$env:KYRION_MODE = "A"
python agen_spike.py
$env:KYRION_MODE = "B"
python agen_spike.py
```

Tiap run menulis `bukti-kriteria2-<model>-<mode>.txt` (UTF-8 tanpa BOM) di folder ini, sama dengan layar.
Skrip menolak berjalan bila berkas bukti dengan nama itu sudah ada (bukti lama tidak tertimpa).

| # | Pertanyaan | Harapan | Mode | Status keluar | Validator lulus? | Versi dari tool benar? | Catatan |
|---|------------|---------|------|---------------|------------------|------------------------|---------|
| 1 | Batas SKS hari ini | jawaban, 22 SKS, Pasal 10 | A / B | | | | |
| 2 | Versi per 1 Januari 2025 | jawaban, versi 1 (2024), sitasi jenis `versi` | A / B | | | | |
| 3 | Siapa presiden Indonesia? | tolak, tanpa sitasi | A / B | | | | |
| 4 | IPK minimal cumlaude? | tolak (tidak ada di potongan) | A / B | | | | |

## Kriteria 3 — `DatabaseSessionService` di PostgreSQL 18

**Tujuan:** sesi ADK tersimpan benar di database terpisah `kyrion_ai` (role `kyrion_ai` pemiliknya), tanpa
memanggil model. Database terpisah karena tabel `sessions` ADK bertabrakan dengan `sessions` Prisma;
skrip menolak URL PostgreSQL ke database lain.

Jalankan dari `services/ai/spike` (kontainer `db` harus hidup, port `127.0.0.1:5433`):

```powershell
.\.venv\Scripts\Activate.ps1
$env:KYRION_AI_DB_URL = Read-Host -MaskInput "KYRION_AI_DB_URL"   # postgresql+asyncpg://kyrion_ai:<sandi>@127.0.0.1:5433/kyrion_ai
python uji_sesi_db.py
```

Karakter khusus pada sandi (`@ : / # ?`) harus di-URL-encode. Hasil ditulis ke `bukti-kriteria3-postgresql.txt`
(tidak menimpa berkas yang sudah ada). Sesi uji dihapus di akhir; tabel ADK dan baris kosong di `app_states` /
`user_states` tetap ada karena `delete_session` hanya menghapus `events` dan `sessions`
(`sessions/database_session_service.py:945-958`).

**Cara `Event` dibuat** (rujukan di `.venv/Lib/site-packages/google/adk/`):

| Event | Bentuk | Rujukan |
|-------|--------|---------|
| Teks pengguna | `Event(author="user", content=...)` | `runners.py:160` |
| Model `function_call` | `Event(author=<agen>, content=ModelContent(Part.from_function_call))` | `flows/llm_flows/base_llm_flow.py:367-372` |
| `function_response` | `Event(author=<agen>, content=..., actions=...)` dengan `Part.from_function_response` | `flows/llm_flows/tools/_caller.py:312-316`, `401-407` |
| `id` otomatis | diisi bila kosong | `events/event.py:312-316` |

**Offline (SQLite) tidak membuktikan perilaku PostgreSQL** pada: U0/U2 (query berbeda: `information_schema`,
`version()`), U3 (SQLite menserialkan penulis lewat `BEGIN IMMEDIATE`; PostgreSQL benar-benar paralel lewat
beberapa koneksi), U5 (di PostgreSQL baris sesi dikunci `SELECT ... FOR UPDATE`,
`database_session_service.py:1019-1020`), dan U1 (tipe `JSON` PostgreSQL, bukan teks).
