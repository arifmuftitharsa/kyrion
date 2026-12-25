Uji keamanan https://kyrion.test, selesai 2026-12-25T15:09:21.819Z. 14 dari 18 pemeriksaan lulus.

| Pemeriksaan | Harapan | Hasil | Status |
|---|---|---|---|
| Halaman umum tanpa login | 307 ke /masuk | 5 dari 5 | Lulus |
| Halaman Admin tanpa login | 307 ke /masuk | 22 dari 22 | Lulus |
| Unduhan PDF tanpa login | 307 ke /masuk | 1 dari 1 | Lulus |
| API baca tanpa login | 401 | 7 dari 7 | Lulus |
| API tulis tanpa login | 401 | 5 dari 5 | Lulus |
| API tulis tanpa header Origin | 403 | 6 dari 6 | Lulus |
| API tulis dari situs lain | 403 | 6 dari 6 | Lulus |
| Metrik yang tidak sah | 422 | 1 dari 1 | Lulus |
| Pemeriksaan kesehatan tanpa rincian | 200 {"status":"ok"} | 1 dari 1 | Lulus |
| Endpoint yang tidak dibuka | 404 | 3 dari 3 | Lulus |
| Header keamanan di /masuk | ada | strict-transport-security: max-age=300 | GAGAL |
| Versi server tidak disebut | tidak | 2 dari 2 | Lulus |
| HTTP dialihkan ke HTTPS | 301 ke https://kyrion.test/masuk | 1 dari 1 | Lulus |
| Cookie sesi | HttpOnly, Lax, Secure | 0 dari 0 | GAGAL |
| Halaman Admin sebagai Admin | 200 | 1 dari 1 | Lulus |
| Percakapan yang tidak ada | 404 | id acak: 200 | GAGAL |
| Email di luar kampus ditolak | 400 | permintaan 1: 429; permintaan 2: 429; permintaan 3: 429 | GAGAL |
| Permintaan kode ke-4 dalam satu menit ditahan | 429 | 1 dari 1 | Lulus |
