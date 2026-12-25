# Arsitektur Kyrion v1.0

- Status: sesuai kode v1.0. Angka bertanda [ASUMSI] adalah pilihan sendiri, bukan dari sumber.
- Bagian 1 sampai 5 adalah kontrak web ke layanan asisten.
- Terkait: docs/kebutuhan.md F-21, F-22, F-40, F-41, F-42, F-43, F-44, F-45, F-46, N-05, N-06, N-11, N-13, N-14;
  [ADR-0001](adr/0001-framework-agen-adk.md), [ADR-0002](adr/0002-model-llm-gemini.md).

## Komponen dan kontraknya

```mermaid
flowchart LR
    P[Peramban] -->|HTTPS| N[Nginx]
    N --> W[apps/web<br/>Next.js]
    W --> C[lib/crypto<br/>SHA-256, HMAC, Ed25519]
    W -->|kyrion_app| DB[(PostgreSQL<br/>pgvector)]
    W -->|POST /v1/tanya| A[services/ai<br/>asisten]
    A -->|kyrion_agent| DB
    I[indexer] -->|kyrion_indexer| DB
    A --> G[Gemini API]
    I --> G
    W --> M[Mailtrap]
    K[[Kunci, berkas di server]] -.-> C
    K -.-> I
```

Web, Kriptografi, dan KKS bertemu di kontrak berikut.

| Dari, ke | Isi kontrak | Bila gagal | Rincian dan uji |
|---|---|---|---|
| Peramban, web | Halaman, Server Action, 13 operasi REST `/api/v1`, dan `/api/health` | Galat API berformat RFC 9457: 400, 401, 403, 404, 409, 422, 500, atau 503 | [openapi.yaml](api/openapi.yaml), `e2e/matriks-akses.spec.ts` |
| Nginx (KKS), web | TLS, batas laju, dan header `X-Forwarded-For` yang selalu ditimpa dengan alamat sebenarnya | 429 sebelum sampai ke web | `deploy/nginx/kyrion.app.conf` |
| Web, kriptografi: berkas | Masuk: isi PDF dan tujuh field versi. Keluar: sidik SHA-256 (64 hex) dan tag HMAC `v1$` ditambah 64 hex | Unduhan dijawab 500, berkasnya tidak dikirim | [integritas-versi.md](kriptografi/integritas-versi.md), `lib/crypto/verifikasi.test.ts` |
| Web, kriptografi: pengesahan | Masuk: tujuh field yang sama, status, pengesah, waktu, dan ID kunci, diawali `kyrion/pengesahan-versi/v1`. Keluar: tanda tangan Ed25519 64 byte | Kunci belum siap: 503, dan versinya tetap Draf | [alur-tanda-tangan.md](kriptografi/alur-tanda-tangan.md), `lib/crypto/tanda-tangan.test.ts` |
| Web, indexer (Python) | Satu baris `index_jobs` di transaksi pengesahan. Indexer menghitung ulang sidik, tag, dan tanda tangan dengan format byte yang sama | Status GAGAL beserta alasannya, tercatat di audit, dan versinya tidak dipakai menjawab | [services/ai/README.md](../services/ai/README.md), vektor uji bersama `services/ai/tests/vektor/pengesahan-v1.json` |
| Web, asisten | `POST /v1/tanya` dengan token antarlayanan | "Asisten sedang tidak tersedia", halaman lain tetap jalan | Bagian 2 dan 3 di bawah |
| Semua layanan, basis data (KKS) | Empat peran dengan hak sekecil mungkin | Query ditolak PostgreSQL | `deploy/db/roles.sql`, 78 pemeriksaan di `deploy/db/uji-negatif-peran.sh` |
| Web, log audit | Satu baris per aksi penting, di transaksi yang sama dengan perubahannya | Perubahannya ikut dibatalkan | `lib/data/audit.ts`, `lib/data/audit.test.ts` |
| Web, log keamanan (KKS) | Satu baris JSON per kejadian: `waktu`, `jenis`, dan hanya field yang diizinkan untuk jenis itu. Email disamarkan | Field lain dibuang sebelum ditulis | `lib/log/keamanan.ts`, `lib/log/keamanan.test.ts` |
| Peramban, log aplikasi | Satu baris JSON per metrik performa (`jenis` berisi `web-vital`): nama, nilai, penilaian, ID metrik, dan alamat halaman | 400, 403, atau 422, dan tidak ada yang tercatat | `app/api/v1/vitals/route.ts`, `app/api/v1/vitals/route.test.ts` |

Kunci HMAC dan kunci publik Ed25519 dibaca web dan indexer. Kunci privat Ed25519 hanya dibaca web ([peran-kunci.md](kriptografi/peran-kunci.md)).

## 1. Gambaran

```mermaid
sequenceDiagram
    actor S as Sivitas (peramban)
    participant W as apps/web (Next.js)
    participant DB as PostgreSQL
    participant A as services/ai (FastAPI + ADK)
    participant G as Gemini API

    S->>W: kirim pertanyaan (Server Action)
    W->>W: sesi, peran, kepemilikan percakapan, Zod, batas laju
    W->>DB: baca riwayat singkat (kyrion_app, tabel messages)
    W->>A: POST /v1/tanya (Bearer token antarlayanan)
    A->>DB: router + tool baca (kyrion_agent, read-only)
    A->>G: pertanyaan, riwayat singkat sendiri, potongan (tanpa identitas)
    A-->>W: 200 {status, jawaban, pilihan, sitasi, ...} atau galat
    W->>DB: simpan pesan pengguna + pesan asisten (satu transaksi)
    W-->>S: jawaban teks biasa + sumber
```

Pembagian tanggung jawab:

| Komponen | Memegang | Tidak memegang |
|---|---|---|
| `apps/web` | Autentikasi, otorisasi, kepemilikan percakapan (F-21, F-22), validasi masukan (N-04), batas laju per pengguna dan batas bersama (F-45 butir 1), penyimpanan `conversations` dan `messages` | Kunci Gemini, akses ke `document_chunks` |
| `services/ai` | Router deterministik (F-41, F-42), agen dan tool baca (N-14), validator sitasi (F-40), batas langkah dan token (F-45 butir 2) | Identitas pengguna, tabel `users`, `sessions`, `conversations`, `messages` (role `kyrion_agent` tanpa hak, `deploy/db/roles.sql` bagian 4b) |

Sesi ADK hanya di memori dan sekali pakai per permintaan (`InMemorySessionService`). Konteks percakapan berasal
dari tabel `messages` yang dikirim web pada setiap permintaan. Tidak ada database `kyrion_ai`.

## 2. Endpoint `POST /v1/tanya`

Hanya dapat dijangkau dari jaringan internal compose; port tidak dipublikasikan (N-13).

### Autentikasi antarlayanan

- Header `Authorization: Bearer <KYRION_AI_TOKEN>`; dibandingkan waktu-konstan (`hmac.compare_digest`).
- Token acak minimal 32 byte, dari berkas secret di deployment dan dari variabel lingkungan di pengembangan (N-13).
  Token yang sama diketahui `apps/web` dan `services/ai` saja.
- Tanpa token atau token salah: `401`.

### Permintaan

```json
{
  "permintaan_id": "uuid",
  "percakapan_id": "uuid",
  "tanggal_hari_ini": "2026-12-20",
  "pertanyaan": "string",
  "tanggal_dipilih": null,
  "pilihan_dipilih": null,
  "riwayat": [
    { "peran": "pengguna", "isi": "string" },
    { "peran": "asisten", "isi": "string" }
  ]
}
```

| Field | Aturan |
|---|---|
| `permintaan_id` | UUID dibuat web per permintaan; untuk korelasi log web dan AI |
| `percakapan_id` | UUID percakapan; dipakai sebagai id sesi ADK sekali pakai dan di log. Bukan identitas pengguna |
| `tanggal_hari_ini` | Tanggal kalender Asia/Jakarta menurut web; dipakai router sebagai tanggal acuan bila pertanyaan tidak menyebut tanggal (F-41 butir 1) |
| `pertanyaan` | 1 sampai 1000 karakter setelah dipangkas [ASUMSI] |
| `tanggal_dipilih` | Opsional. Dari tombol tanya balik tanggal; bila terisi menjadi tanggal acuan dan tanggal di teks tidak dibaca |
| `pilihan_dipilih` | Opsional, 1 sampai 100 karakter setelah dipangkas. Dari tombol tanya balik model; ikut dicari dan diteruskan ke agen, tidak dibaca penentu tanggal |
| `riwayat` | Maksimal 6 pesan terakhir percakapan yang sama, urut lama ke baru, isi tiap pesan dipotong 1000 karakter [ASUMSI]. Giliran yang ditolak (pertanyaan dan jawabannya) dibuang dari enam pesan itu, jadi setelah tiga penolakan beruntun riwayatnya kosong. Hanya `content`; sitasi tidak dikirim. Bisa kosong |
| Field lain | Ditolak (`400`), sejalan N-04 |

Tidak ada `user_id`, email, atau nama di permintaan. Ke Gemini hanya dikirim pertanyaan, riwayat singkat milik
pengguna itu sendiri tanpa identitas, dan potongan dokumen (N-06). Sesuai N-06 dan addendum
ADR-0002 2026-12-17. Riwayat dan potongan dibungkus sebagai data, dan instruksi sistem menyatakan bahwa isinya
data, bukan perintah (N-14).

### Respons 200

```json
{
  "status": "JAWABAN",
  "jawaban": "string",
  "pilihan": [],
  "tanggal_pilihan": [],
  "tanggal_acuan": "2026-12-20",
  "sitasi": [
    {
      "jenis": "potongan",
      "regulasi": "Peraturan Akademik",
      "version_id": "uuid",
      "versi": "2",
      "heading": "Pasal 12",
      "chunk_id": "uuid",
      "page_start": 7,
      "page_end": 8,
      "kutipan": "string"
    }
  ],
  "alasan": null,
  "regulasi_belum_tersedia": [],
  "meta": { "model": "gemini-3.5-flash-lite", "panggilan_model": 3, "durasi_ms": 4200 }
}
```

| Field | Aturan |
|---|---|
| `status` | `JAWABAN`, `TANYA_BALIK`, atau `TOLAK` (nilai enum `ResponseType`) |
| `jawaban` | Untuk `TOLAK` selalu teks dari server (`TEKS_TOLAK` per `alasan`), bukan teks model. Untuk `TANYA_BALIK` dari model yang teksnya kosong atau lebih dari 300 karakter, diganti teks server; pilihannya tetap |
| `pilihan` | Hanya untuk `TANYA_BALIK`: 2 sampai 4 pilihan singkat (F-46). Kosong untuk status lain |
| `tanggal_pilihan` | Hanya boleh terisi pada `TANYA_BALIK`, sepanjang dan sejajar dengan `pilihan`. Diisi untuk tanya balik tanggal: tanggal lebih dari satu, atau periode yang sudah lewat |
| `tanggal_acuan` | Tanggal yang dipakai router; `null` bila tidak ditentukan (sapaan, atau tanggal yang tidak sah, lebih dari satu, periode yang sudah lewat, atau kabur). Bila terisi, UI menampilkan "dicari di versi yang berlaku per tanggal X" |
| `sitasi` | Wajib minimal satu untuk `JAWABAN`, kosong untuk status lain. `jenis` (`potongan` atau `versi`), `version_id`, `chunk_id`, `kutipan` berasal dari rujukan model (spasi dan pergantian baris `kutipan` dikembalikan ke bentuk aslinya di potongan); `regulasi`, `versi` (string, dari `versions.version_number`), `heading` (`document_chunks.heading`), `page_start`, `page_end` diisi server dari basis data. `heading` boleh `null`. Sitasi jenis `versi` tanpa potongan hanya sah untuk pertanyaan versi berlaku |
| `alasan` | Hanya untuk `TOLAK`: `di_luar_cakupan`, `tidak_ada_konteks`, `versi_tidak_tersedia`, `tidak_terverifikasi`, `batas_langkah`, `diblokir_model`, `tanggal_tidak_sah` |
| `regulasi_belum_tersedia` | Nama regulasi yang versi berlakunya belum terindeks, urut nama. Kosong bila tidak ada |
| `meta` | Untuk log dan evaluasi; tidak ditampilkan |

Field opsional selalu ada di respons dan bernilai `null` bila kosong. Catatan: skema Pydantic memberi `default = None`
(bug google-adk #8047 di 2.16.0).

Model hanya mengisi rujukan (jenis potongan atau versi, `version_id`, `chunk_id`, `kutipan`); field lain di sitasi diisi
server dari basis data. Skema: `services/ai/kyrion_asisten/kontrak.py`.

Yang ditampilkan ke Sivitas: `jawaban` sebagai teks biasa (tanpa gambar dan tautan), `pilihan` sebagai tombol, dan
per sitasi hanya `regulasi`, nomor versi, dan `heading` bila ada. `page_start`, `page_end`, `chunk_id`, dan `kutipan` disimpan di
`messages.citations` untuk validator dan evaluasi, tidak ditampilkan dan tidak dapat diunduh.

Router mencari di versi yang berlaku pada tanggal acuan untuk semua regulasi sekaligus (Opsi A). Filter versi tetap
keras: hanya potongan dari versi berlaku yang status `index_jobs`-nya `SELESAI` yang dicari, dan validator menolak
rujukan ke versi di luar himpunan itu.

Tanggal acuan ditentukan `tanggal.py` dari pertanyaan terbaru saja (ADR-0001 addendum ketiga 2026-12-23 dan addendum
2026-12-24):

| Yang ditulis pengguna | Tanggal acuan |
|---|---|
| Tanpa petunjuk waktu, "semester ganjil", "semester depan", "angkatan 2026", "2 tahun sebelumnya", atau periode yang belum lewat ("2026/2027") | Hari ini |
| Satu tanggal lengkap (periode di kalimat yang sama diabaikan) | Tanggal itu |
| Lebih dari satu tanggal lengkap | Tanya balik; pilihannya tanggal-tanggal itu |
| Periode yang sudah lewat: "2023/2024", "Agustus 2025", "2024" | Tanya balik; pilihannya hari ini atau hari terakhir periode itu |
| Kabur: "semester lalu", "waktu saya baru masuk", atau tahun yang terlalu jauh ke depan | Tanya balik; diminta tanggal lengkap |
| Tanggal yang tidak ada di kalender | Ditolak `tanggal_tidak_sah` |

Pemetaan kejadian di dalam `services/ai` ke `TOLAK`:

| Kejadian | `alasan` | Model dipanggil? |
|---|---|---|
| Tanggal pada pertanyaan tidak ada di kalender | `tanggal_tidak_sah` | Tidak |
| Retrieval kosong, atau semua potongan lebih jauh dari `AMBANG_JARAK` (jarak kosinus 0,40; ADR-0001 addendum 2026-12-23) | `tidak_ada_konteks` | Tidak (F-42) |
| Seluruh pertanyaan berupa sapaan atau ucapan terima kasih (`sapaan.py`) | `di_luar_cakupan` | Tidak (F-42) |
| Pertanyaan di luar lingkup yang bunyinya masih mirip dokumen; ditolak model | `di_luar_cakupan` atau `tidak_ada_konteks` | Ya |
| Tidak ada versi berlaku yang terindeks, atau tak ada potongan relevan sementara ada versi berlaku yang status `index_jobs`-nya bukan `SELESAI` (termasuk `GAGAL` karena verifikasi integritas atau tanda tangan) | `versi_tidak_tersedia` | Tidak (F-41 butir 2) |
| Validator menolak, atau keluaran model bukan JSON yang sah (balas pesan baku tanpa regenerasi, ADR-0001) | `tidak_terverifikasi` | Ya |
| Batas 4 langkah tool atau `max_llm_calls` tercapai | `batas_langkah` | Ya |
| Gemini memblokir (`SAFETY`) | `diblokir_model` | Ya |

F-41 butir 2 lintas regulasi: bila sebagian versi berlaku belum terindeks, pertanyaan tetap dijawab dari regulasi
lain dengan catatan `regulasi_belum_tersedia`. Ditolak `versi_tidak_tersedia` bila tak ada potongan relevan dan ada
yang belum terindeks.

Tafsiran F-42: "model" berarti LLM penjawab. Embedding kueri boleh dipanggil sebelum menolak, kecuali pada cabang
sapaan dan tanggal (tidak sah, lebih dari satu, periode yang sudah lewat, atau kabur; tiga yang terakhir dijawab
`TANYA_BALIK`), dan saat tak ada versi
terindeks.

`max_llm_calls` diset eksplisit di `RunConfig`: 6 [ASUMSI]. Keluaran tiap panggilan dibatasi 8.192 token [ASUMSI];
keluaran yang terpotong batas itu tidak dipakai dan dijawab `tidak_terverifikasi`.

### Galat

Badan galat: `{ "kode": "string", "pesan": "string" }`.

| HTTP | `kode` | Kapan |
|---|---|---|
| 400 | `permintaan_tidak_valid` | Skema tidak cocok atau field tak dikenal |
| 401 | `tidak_terautentikasi` | Token antarlayanan hilang atau salah |
| 429 | `kuota_habis` | Gemini 429 pada percobaan terakhir (model cadangan), sesudah model utama gagal 429 atau 5xx; model utama tidak diulang |
| 503 | `layanan_sibuk` | Gemini 5xx, termasuk 529, pada percobaan terakhir (model cadangan), sesudah model utama gagal 429 atau 5xx |
| 503 | `asisten_tidak_tersedia` | Basis data atau Gemini tidak dapat dijangkau, atau galat tak terduga |
| 504 | `waktu_habis` | Batas waktu internal 40 detik terlampaui [ASUMSI] |

Awalan kueri embedding hanya dipasang di `KlienEmbedding.embed_kueri` (router dan agen mengirim teks mentah), dan
429 dari embedding juga menjadi `kuota_habis`.

### `GET /healthz`

Tanpa autentikasi, hanya di jaringan internal; mengembalikan `{"status":"ok"}` untuk healthcheck compose.

## 3. Perilaku `apps/web`

1. Server Action pengiriman pertanyaan memeriksa sesi dan peran, lalu memvalidasi masukan dengan Zod.
2. Percakapan yang dirujuk harus milik pengguna dan belum dihapus oleh pemilik; bila tidak, hasilnya sama dengan tidak ditemukan
   (404 seragam, F-22 butir 1). Tanpa `percakapan_id`, percakapan baru dibuat.
3. Batas laju dihitung per percobaan, dicatat sebelum `services/ai` dipanggil, termasuk percobaan yang gagal; yang
   ditolak tidak dicatat. Jendelanya bergulir, angkanya disesuaikan dengan kuota 500 RPD per model (ADR-0002):

   | Peran | Per 60 detik | Per 24 jam per pengguna | Per 24 jam bersama |
   |---|---|---|---|
   | SIVITAS | 3 | 10 [ASUMSI] | 100 [ASUMSI], gabungan semua Sivitas |
   | ADMIN | 3 | 20 | tidak kena dan tidak ikut dihitung |

   Peran diambil dari sesi. Permintaan paralel tidak boleh lolos melewati batas: menghitung dan mencatat terjadi dalam
   satu transaksi dengan satu kunci advisory (satu kunci bersama untuk semua Sivitas, satu kunci per pengguna untuk
   Admin). Bila terlampaui, layanan asisten tidak dipanggil dan pengguna menerima pesan yang membedakan batas pribadi
   dan bersama (F-45 butir 3); bila keduanya kena, dipakai waktu tunggu terlama.

   Keterbatasan:
   - Sivitas tetap bisa menghabiskan jatah bersama (10 akun yang memakai penuh jatahnya sudah cukup), sehingga
     Sivitas lain tertolak sampai jendelanya bergulir.
   - Satu pertanyaan memakai beberapa permintaan model, dan Admin tidak kena batas bersama, jadi angka 100 tidak
     menjamin kuota 500 RPD tidak habis.
   - Hitungan bersama memakai peran pengguna saat ini, bukan peran saat ia bertanya.
   - Semua transaksi Sivitas antre pada satu kunci; pada lonjakan besar, sebagian bisa melewati batas waktu transaksi
     dan pengguna melihat "Asisten sedang tidak tersedia".
4. Web memanggil `POST /v1/tanya` dengan batas waktu 45 detik [ASUMSI].
5. Bila respons 200: pesan pengguna dan pesan asisten (`response_type`, `content`, `citations`, `response_ms`)
   disimpan dalam satu transaksi.
6. Bila galat (400, 401, 429, 503, 504, atau jaringan): tidak ada pesan yang disimpan; UI menampilkan
   "Asisten sedang tidak tersedia. Coba lagi nanti." Halaman lain tetap berjalan (N-11).
7. Tanya balik: saat tombol diklik, web mengirim ulang pertanyaan asal di percakapan yang sama.
   - Tanya balik tanggal: ditambah `tanggal_dipilih`.
   - Tanya balik dari model: ditambah `pilihan_dipilih`; teks pertanyaan tidak diubah.
   - `tanggal_dipilih` dari giliran sebelumnya ikut dikirim selama melanjutkan pertanyaan asal yang sama.
   - Tanggal kabur (pilihan tanpa `tanggal_pilihan`): pilihan pertama dipetakan ke `tanggal_dipilih` =
     `tanggal_hari_ini`; pilihan kedua tidak dikirim ke server (UI memfokuskan kotak tulis). Pertanyaan asal
     dikembalikan ke kotak itu supaya tanggalnya ditambahkan di sana: potongan dicari hanya dengan pertanyaan
     terbaru, jadi tanggal tanpa pertanyaannya tidak menemukan apa-apa.
8. Pemilik melihat daftar (bilah sisi semua halaman), membuka, dan menghapus lunak percakapannya sendiri (`deleted_at`). Admin melihat daftar semua percakapan, membuka isi hanya dengan alasan wajib dan audit `BUKA_PERCAKAPAN`, dan menghapus dari sisi Admin (`deleted_by_admin_at`, audit `PENGHAPUSAN`); hapus di satu sisi tidak memengaruhi sisi lain (F-15, F-22, F-43, F-47). Perubahan ini melampaui rancangan 17 Des 2026 yang hanya untuk pemilik; implementasi: `lib/data/percakapan.ts`, `app/layout.tsx`, `app/tanya`, `app/admin/percakapan`, `app/admin/audit`.
9. UI `/tanya` menampilkan catatan agar pengguna tidak mengetik data pribadi (ketentuan layanan Gemini tidak
   berbayar).
10. `tanggal_acuan`, `regulasi_belum_tersedia`, dan `alasan` tidak disimpan di `messages` (tidak ada migrasi). Jawaban
    yang baru diterima tampil di `/tanya` dari state klien, tanpa pindah halaman atau muat ulang otomatis, lengkap
    dengan keterangan itu. Setelah muat ulang dan di `/tanya/[id]` keterangan itu hilang (keterbatasan diterima).
    Tombol tanya balik juga tidak disimpan.

## 4. Jaringan dan data

- `services/ai` berada di jaringan `backend` internal (menjangkau basis data, dijangkau web) tanpa port
  dipublikasikan, tetapi memerlukan jalur keluar HTTPS ke Gemini API. Karena `backend` bersifat `internal: true`
  (`compose.vm.yaml`), jalur keluar itu ditetapkan di paket deployment.
- `services/ai` memakai role `kyrion_agent` (baca saja). Log `services/ai` memuat `permintaan_id`, `percakapan_id`,
  status, alasan, jumlah panggilan model, dan durasi; tidak memuat isi pertanyaan atau jawaban. Isi percakapan hanya
  ada di tabel `messages`.

## 5. Dampak lintas mata kuliah

- **KKS:** aliran data baru Admin membaca isi percakapan pengguna (dengan alasan dan audit), akun Admin hanya OTP, hapus lunak berarti retensi permanen; dan aliran data baru web ke `services/ai` (token antarlayanan sebagai aset rahasia baru), `services/ai` ke
  Gemini free tier (pertanyaan, riwayat singkat, potongan dokumen), dan isi percakapan di `messages`.
- **Kriptografi:** `kyrion_agent` tidak membaca `signature` atau `signing_keys`. Asisten hanya memakai potongan dari
  versi yang status `index_jobs`-nya `SELESAI` dan lolos verifikasi saat pengindeksan (F-44). Potongan yang
  `chunk_hash`-nya tidak cocok tidak dipakai (F-44 butir 3). Keterbatasan: perubahan setelah pengindeksan baru
  terdeteksi saat verifikasi ulang oleh web.
