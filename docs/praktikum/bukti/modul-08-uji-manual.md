# Modul 8: hasil uji manual endpoint kategori

- **Tanggal pengujian:** 27 November 2026.
- **Lingkungan:** `localhost:3000`, database pengembangan.
- **Alat:** `curl.exe` di PowerShell, dijalankan Arif. Aplikasi Bruno tidak dipakai.
- **Autentikasi:** cookie sesi dari login manual. Nilainya disimpan di variabel lingkungan `KY_COOKIE_ADMIN` dan `KY_COOKIE_SIVITAS`, dan **tidak** dicantumkan di berkas ini.
- **Sumber data:** tabel di bawah disalin dari hasil yang dilaporkan Arif. Keluaran mentah `curl.exe` tidak disertakan.
- **Data sisa:** kategori uji yang dibuat di request 05 sudah dihapus lagi di request 18, jadi tidak ada data sisa di database.

| No | Request | Pemanggil | Harapan | Aktual | Keterangan |
|---|---|---|---|---|---|
| 01 | GET /categories | Admin | 200 | 200 | `data` dan `meta` sesuai |
| 02 | GET /categories?limit=51 | Admin | 400 | 400 | errors.field=limit |
| 03 | GET /categories | anonim | 401 | 401 | |
| 04 | GET /categories | Sivitas | 403 | 403 | |
| 05 | POST /categories | Admin | 201 | 201 | Location ada, id tersimpan |
| 06 | POST /categories (nama sama) | Admin | 409 | 409 | |
| 07 | POST /categories (field asing `slug`) | Admin | 422 | 422 | errors.field=slug, "Parameter tidak dikenal" |
| 08 | POST /categories (body rusak) | Admin | 400 | 400 | |
| 09 | POST /categories (tanpa Origin) | Admin | 403 | 403 | "Origin tidak diizinkan." |
| 10 | GET /categories/{id} | Admin | 200 | 200 | |
| 11 | GET /categories/{id} (tidak ada) | Admin | 404 | 404 | |
| 12 | PATCH /categories/{id} (ganti nama) | Admin | 200 | 200 | |
| 13 | PATCH /categories/{id} (`{}`) | Admin | 422 | 422 | errors.field=body |
| 14 | PATCH /categories/{id} (tidak ada) | Admin | 404 | 404 | |
| 15 | GET /categories/{id}/regulations (Akademik) | Sivitas | 200 | 200 | 2 regulasi |
| 16 | GET /categories/{id}/regulations?x=1 | Sivitas | 400 | 400 | errors.field=x |
| 17 | DELETE /categories/{id} (Akademik, berisi) | Admin | 409 | 409 | pesan sebut "2 regulasi" |
| 18 | DELETE /categories/{id} (uji, kosong) | Admin | 204 | 204 | |
| 19 | GET /categories/{id} (sesudah hapus) | Admin | 404 | 404 | |
