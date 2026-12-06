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
