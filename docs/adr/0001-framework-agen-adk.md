# ADR-0001: Framework agen, keluaran terstruktur, sesi, dan runner evaluasi (services/ai)

- Status: Diterima (sementara; diuji ulang pada set evaluasi v1.0)
- Tanggal: 2026-12-10
- Terkait: docs/kebutuhan.md: F-40 (Menjawab pertanyaan isi, versi, dan perubahan dengan sitasi), F-41 (Inferensi versi berlaku), F-42 (Menolak bila tidak ada konteks), F-45 (Pembatasan laju dan biaya; kriteria 2: satu giliran maksimal 4 langkah tool), F-46 (Tanya balik untuk pertanyaan ambigu), N-14 (Keamanan asisten). Model LLM: [ADR-0002](0002-model-llm-gemini.md).

## Konteks

`services/ai` perlu agen yang memanggil tool baca (versi berlaku, pencarian potongan) lalu menjawab dalam bentuk
`{status, jawaban, sitasi[]}` yang divalidasi sebelum dirender (F-40). Spike di `services/ai/spike/` menguji
Google ADK (`google-adk` 2.16.0) dengan model Gemini native (tanpa LiteLlm), `Runner` sendiri, dan data sintetis,
pada lima kriteria: 1 tool calling; 2 jawaban terstruktur dengan validator; 3 penyimpanan sesi di PostgreSQL;
4 kelayakan `adk eval` sebagai runner evaluasi (investigasi baca-sumber, tanpa menjalankan kode); 5 versi
`google-adk` dikunci 2.16.0 di `services/ai/spike/requirements.txt`.

## Keputusan

1. **Framework:** `google-adk==2.16.0` dikunci di `services/ai/spike/requirements.txt` (bersama `pydantic==2.14.4`,
   `sqlalchemy[asyncio]==2.1.10`, `asyncpg==0.32.0`, `greenlet==3.5.6`). Spike berjalan di Python 3.14.6
   (`.venv/pyvenv.cfg`); image container `services/ai` harus memakai Python 3.14 yang sama. Di `services/ai` produk, dependensi Python
   dikunci dengan hash; `requirements.txt` spike hanya mengunci versi.
2. **Keluaran terstruktur: mode A.** `LlmAgent(output_schema=JawabanAkhir)` bersama tools. Pada Gemini API
   (kunci API, bukan Vertex) ADK tidak memakai structured output native bersama tools, melainkan menyisipkan
   tool `set_model_response` (`flows/llm_flows/prompt/_schema.py:77-86`, gerbang `models/_capabilities.py`;
   rujukan dari `services/ai/spike/README.md`, bagian kriteria 2). Galat validasi Pydantic dikembalikan ke model
   sebagai hasil tool sehingga model dapat memperbaiki panggilannya.
3. **Router deterministik** menetapkan regulasi dan versi berlaku (memanggil `kyrion_get_effective_version`
   dengan `as_of` pertanyaan) sebelum agen jalan. Agen tidak dipercaya menentukan slug maupun versi; hasil router
   itulah `versi_berlaku` untuk validator. Catatan cakupan uji: di spike, slug dan `as_of` diberikan manual per
   pertanyaan (konstanta `SLUG` dan daftar `PERTANYAAN` di `agen_spike.py`); ekstraksi regulasi dan tanggal dari
   teks pertanyaan oleh router, serta penolakan tanpa memanggil LLM (F-42), belum diuji.
4. **Validator deterministik, fail-closed** (`validator.py`, fungsi murni tanpa ADK): status `jawaban` wajib
   punya sitasi; status lain tidak boleh; setiap `version_id` sitasi sama dengan versi berlaku; sitasi jenis
   `potongan` wajib `chunk_id`, `pasal`, `kutipan`, dengan `chunk_id` ada di potongan yang diambil pada giliran itu,
   `kutipan` substring persis dari teks potongan, dan `pasal` sama persis; sitasi jenis `versi` hanya memuat
   `version_id`. Bila tidak lulus, yang dicetak ke pengguna hanya
   "Jawaban tidak dapat diverifikasi terhadap dokumen sumber."
5. **Batas 4 langkah tool data per pertanyaan** lewat `before_tool_callback` (`buat_batas_langkah` di
   `agen_spike.py`): panggilan ke-5 dan seterusnya ditolak dengan galat tool, selain instruksi di prompt.
6. **Sesi:** `DatabaseSessionService` di database PostgreSQL terpisah `kyrion_ai` dengan role sendiri
   (`kyrion_ai`), driver `asyncpg`. Alasan: tabel `sessions` ADK bertabrakan dengan tabel `sessions` Prisma di
   database aplikasi. `uji_sesi_db.py` menolak URL PostgreSQL yang database-nya bukan `kyrion_ai`.
   Penanganan `StaleSessionError` (optimistic locking): satu pertanyaan per sesi dalam satu waktu; bila terjadi,
   muat ulang sesi dan ulangi sekali; bila masih gagal, kembalikan HTTP 409.
7. **Runner evaluasi:** pytest sendiri dengan `Runner` ADK dan `validasi()` kita, bukan `adk eval`. Jumlah
   permintaan model per kasus diukur di runner dengan `before_model_callback`.

## Alternatif yang dipertimbangkan

| Alternatif | Alasan ditolak | Jenis |
|---|---|---|
| Mode B: tool penutup `kirim_jawaban(jawaban: JawabanAkhir)` dengan `skip_summarization = True` (`events/event.py:327`, `flows/llm_flows/base_llm_flow.py:302`) | Run2 (`bukti-kriteria2-gemini-3.5-flash-lite-B.txt`): pertanyaan 1 GAGAL dengan `AttributeError: 'dict' object has no attribute 'model_dump'` setelah model memanggil `kirim_jawaban` dengan `status` di luar objek `jawaban`; tidak ada baris hasil tool sesudah panggilan itu, artinya kegagalan konversi tidak dikembalikan ke model dan menjatuhkan giliran. Pada mode A, galat serupa (`status` hilang) dikembalikan ke model dan model memperbaikinya (run2 A pertanyaan 1). Pertanyaan 2 sampai 4 mode B lulus validator. | Hasil uji spike |
| Menyerahkan penentuan slug dan versi berlaku kepada agen | Run1 mode A (`bukti-kriteria2-gemini-3.5-flash-lite-A-run1.txt`): agen menebak slug (`peraturan-akademik-akademik`, `peraturan-akademik-universitas` pada pertanyaan 2; `uud-1945`, `undang-undang-dasar-1945`, `presiden` pada pertanyaan 3). Versi berlaku yang diturunkan dari panggilan tool agen menjadi `None`, sehingga validator menolak jawaban yang sebenarnya benar ("berbeda dari versi berlaku 'None'", pertanyaan 2). Pada run2, agen masih memanggil versi tambahan (`as_of` 2024-08-01, mode A dan B pertanyaan 2), sehingga tebakan tetap terjadi walau tidak memengaruhi validasi. | Hasil uji spike |
| Mengandalkan instruksi prompt untuk batas langkah | Run1 (tanpa callback) menunjukkan agen mengulang panggilan (pertanyaan 3: empat panggilan versi dengan slug tebakan). Run2 dengan callback dan instruksi: semua pertanyaan berhenti dalam batas 4 panggilan data, dan baris `[batas langkah] ... ditolak` tidak pernah muncul, jadi di run nyata callback belum terpicu. Perilaku callback dibuktikan oleh uji deterministik `test_batas_langkah.py` (4 panggilan data lolos, panggilan ke-5 ditolak dengan `{"error": "batas langkah tercapai, akhiri dengan status tolak"}`, `set_model_response` tidak dihitung, penghitung reset untuk pertanyaan baru). Callback dipertahankan karena F-45 mewajibkan batas keras; instruksi saja tidak dapat menegakkannya. | Pertimbangan, ditambah hasil uji deterministik (bukan run nyata) |
| `adk eval` sebagai runner evaluasi | Investigasi baca-sumber ADK 2.16.0 (tidak dijalankan): metrik bawaan tidak mencakup F-40, F-41, F-42, F-46 (semuanya menjadi metrik kustom yang memanggil `validasi()`); extra `eval` berat dan tidak terpasang di venv (gepa, google-cloud-aiplatform[evaluation], pandas, rouge-score, dan lainnya) serta wajib bahkan untuk metrik kustom karena rantai impor registri; router deterministik dan jeda antarpermintaan kita tidak ikut berjalan; retry bawaan 7 percobaan (jeda awal 5 detik, eksponensial, maksimum 120 detik, termasuk kode 429) tanpa jeda antarpermintaan, sedangkan `parallelism` bawaan 4 dan `AgentEvaluator` memakai `num_runs=2`. | Pertimbangan dari pembacaan sumber (bukan hasil uji jalan) |
| Database sesi sama dengan Prisma | Tabel `sessions` ADK bertabrakan dengan `sessions` Prisma. | Pertimbangan dari pembacaan skema; tabrakan tidak diuji dijalankan |

## Konsekuensi

Positif:
- Keluaran akhir selalu lewat gerbang deterministik; kegagalan verifikasi berarti pesan baku, bukan jawaban tak terbukti.
- Versi berlaku tidak bergantung pada perilaku model.
- Sesi terisolasi dari data aplikasi; role dan database sendiri memudahkan inventarisasi aset.

Negatif:
- Kualitas pemanggilan `set_model_response` bergantung pada model: pada run2 mode A pertanyaan 1, panggilan pertama
  gagal validasi Pydantic (`status` hilang) dan baru berhasil pada panggilan kedua, jadi satu pertanyaan memakai
  lebih banyak permintaan model. Jumlah permintaan model per pertanyaan tidak diukur langsung di spike; jumlah
  panggilan tool pada run2 mode A adalah 4, 4, 1, dan 5 (termasuk `set_model_response`).
- Run2 mode A pertanyaan 1: panggilan `set_model_response` pertama memuat jawaban "24 SKS" dengan kutipan
  "24 SKS" yang tidak ada di potongan versi 2025 (isinya 22 SKS; 24 SKS adalah nilai versi 2024). Panggilan itu
  ditolak Pydantic karena `status` hilang, sebelum sampai ke validator; model lalu memperbaikinya menjadi 22 SKS.
  Jadi di run nyata kutipan karangan ditolak Pydantic, bukan validator. Penolakan oleh validator dibuktikan
  dengan memutar ulang argumen panggilan pertama itu (disalin persis dari bukti baris 9) di
  `test_validator.py`: `test_putar_ulang_bukti_argumen_pertama_tanpa_status_ditolak_pydantic` dan
  `test_putar_ulang_bukti_kutipan_karangan_24_sks_ditolak_validator` (setelah `status` ditambahkan,
  validator menolak dengan alasan "kutipan bukan substring persis dari teks chunk 'c3'" dan yang tercetak adalah
  pesan baku). Kejadian ini memperlihatkan model dapat mengarang kutipan, dan itu alasan gerbang validator wajib ada.
- Runner evaluasi harus dipelihara sendiri (loop, format hasil, kuota).

Dampak ke mata kuliah lain:
- **KKS (inventaris aset):** kolom `events.event_data` di database `kyrion_ai` menyimpan isi percakapan (pertanyaan
  pengguna), argumen tool, dan hasil tool sebagai JSON polos (`uji_sesi_db.py` U1 memeriksa round-trip teks,
  argumen, dan hasil tool). Ini aset data baru yang harus masuk inventaris dan klasifikasi data.
- **Kriptografi:** apakah `event_data` perlu dienkripsi atau dibatasi aksesnya belum diputuskan; keputusan
  kriptografi yang ada ada di `KEPUTUSAN.md` di root repo dan belum mencakup data sesi AI.

## Bukti

Berkas di [`services/ai/spike/` pada commit `0b646b5`](https://github.com/arifmuftitharsa/kyrion/tree/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/services/ai/spike); commit pada branch `spike/adk`. Folder itu dihapus dari `main` pada 26 Desember 2026 karena hanya berisi kode percobaan.

| Bukti | Berkas | Commit |
|---|---|---|
| Kriteria 1: tool calling | `bukti-gemini-3.5-flash-lite.txt`, `bukti-gemini-3.1-flash-lite.txt`, `agen_spike.py`, `tools.py` | `de4c27a`; bukti dipindah ke UTF-8 di `8f8894a` |
| Kriteria 2 run1: mode A, tebakan slug, versi `None`; mode B kena 429 | `bukti-kriteria2-gemini-3.5-flash-lite-A-run1.txt`, `bukti-kriteria2-gemini-3.5-flash-lite-B-run1-429.txt`, `kontrak.py`, `validator.py` | `abf18ab` (kode); bukti run1 diganti nama di `cf34564` |
| Kriteria 2 run2: router, sitasi dua jenis, batas langkah, retry 429; mode A dipilih | `bukti-kriteria2-gemini-3.5-flash-lite-A.txt`, `bukti-kriteria2-gemini-3.5-flash-lite-B.txt` | `cf34564` (kode), `c49ee15` (bukti) |
| Kriteria 3: `DatabaseSessionService` di PostgreSQL 18.6, 7 LULUS 0 GAGAL (U0 koneksi, U1 round-trip, U2 tabel dan skema, U3 paralel beda sesi, U4 sesi basi satu service, U5 dua worker: berhasil 1, `StaleSessionError` 1, pembersihan 13 sesi) | `bukti-kriteria3-postgresql.txt`, `uji_sesi_db.py`, `requirements.txt`, `README.md` | `a968d96` |
| Kriteria 4: `adk eval` | Investigasi baca-sumber (tanpa berkas bukti, tanpa menjalankan kode) dengan rujukan di bagian alternatif | tidak ada |
| Kriteria 5: versi `google-adk` dikunci | `requirements.txt` (`google-adk==2.16.0`) | `a968d96` |
| Uji deterministik (tanpa model, tanpa kunci): putar ulang kutipan karangan 24 SKS dan batas 4 langkah | `test_validator.py` (dua uji `test_putar_ulang_bukti_...`, merujuk `bukti-kriteria2-gemini-3.5-flash-lite-A.txt` baris 9), `test_batas_langkah.py` | `dfa6858` |

Ringkasan run2 (tanggal 2026-12-07, model `gemini-3.5-flash-lite`, jeda 20 detik):
mode A: 4 dari 4 pertanyaan lulus validator; mode B: 3 dari 4 lulus, pertanyaan 1 crash.
Pada kriteria 3, `sessions/database_session_service.py:1019-1020` (kunci baris `SELECT ... FOR UPDATE`) dan
`:945-958` (`delete_session`) dirujuk dari `README.md`.

## Ditunda / pertanyaan terbuka

- Ekstraksi regulasi dan tanggal acuan dari teks pertanyaan oleh router, serta penolakan tanpa memanggil LLM
  (F-42, retrieval kosong atau di bawah ambang), belum diuji; spike memberi slug dan `as_of` secara manual.
- Apakah tool `kyrion_get_effective_version` dicabut dari agen dan versi dari router disisipkan ke konteks
  (instruksi atau state). Di run2 pertanyaan 2, mode A dan B, agen tetap memanggil tool itu dua kali walau versi
  sudah ditetapkan router; itu memboroskan kuota permintaan model.
- Role runtime tanpa hak `CREATE`: spike memakai role pemilik `kyrion_ai`. Pemisahan role migrasi dan role runtime
  masuk paket deployment.
- Dampak `events.event_data` (isi percakapan, argumen, dan hasil tool dalam JSON polos) ke inventaris aset KKS dan
  keputusan Kriptografi menyusul.
- Callback batas langkah dan validator terbukti oleh uji deterministik, tetapi belum pernah terpicu di run nyata
  (kutipan karangan di run nyata ditolak Pydantic). Uji tidak membuktikan ADK benar-benar memanggil callback
  terpasang pada agen; perlu satu kasus di set evaluasi yang sengaja melampaui batas.
- Perilaku nyata `adk eval` tidak diuji; bila kelak dipertimbangkan lagi, buktikan dengan satu kasus (event final
  dari `set_model_response` terbaca sebagai teks JSON, jumlah permintaan model per kasus).
- Jumlah permintaan model per pertanyaan perlu diukur di runner (`before_model_callback`) sebelum set 60 soal dijalankan.
- Penanganan `StaleSessionError` (muat ulang, ulang sekali, lalu 409) belum diimplementasikan; spike hanya
  membuktikan galat terjadi dan pulih setelah muat ulang (U4, U5).

## Addendum 2026-12-17: sesi dalam memori (keputusan K1)

- Butir 6 (`DatabaseSessionService` di database `kyrion_ai`) digantikan: agen produksi memakai
  `InMemorySessionService`, satu sesi baru per pertanyaan, dibuang setelah respons. Tidak ada database atau role
  `kyrion_ai`. Konteks percakapan dikirim `apps/web` dari tabel `messages` pada setiap permintaan
  (`docs/arsitektur.md`).
- Akibatnya: penanganan `StaleSessionError` dan HTTP 409 tidak diperlukan; dampak KKS soal `events.event_data` di
  `kyrion_ai` gugur, karena isi percakapan hanya disimpan di tabel `messages` milik `apps/web`.
- `sqlalchemy` dan `greenlet` tidak dipasang di jalur agen.
- Versi tetap `google-adk==2.16.0`. Semua field `Optional` di skema output dan parameter tool diberi `default = None`
  (issue google-adk #8047: `set_model_response` di 2.16.0 memakai `model_dump(exclude_none=True)`). Naik ke 2.17.x
  ditunda ke ROADMAP Fase 1.
- `max_llm_calls` diset eksplisit di `RunConfig`, tidak bergantung bawaan.
- Validator yang menolak: pesan baku tanpa regenerasi (butir 4 tetap).
- Keterbatasan: `InMemorySessionService` tidak dibagi antarproses; aman selama satu sesi dipakai satu permintaan.

## Addendum 2026-12-23: ambang kemiripan dan teks dari server

Pemicu: uji coba pertama oleh pengguna selain pengembang (23 Desember 2026). "Halo" dan "Kapan UAS" dibalas pesan baku butir 4, dan pesan itu tidak memberi tahu pengguna harus menulis apa.

- **Ambang.** `AMBANG_JARAK` 0,6 adalah tebakan dan tidak menyaring apa pun. Diukur Arif di produksi dengan `gemini-embedding-2` atas Peraturan Akademik versi 2025, jarak kosinus ke potongan terdekat: 43 pertanyaan dan kata pendek yang topiknya ada di dokumen 0,175 sampai 0,388; 16 kalimat di luar regulasi (termasuk sapaan) 0,312 sampai 0,467; 9 kata pendek seputar kampus yang topiknya tidak ada 0,293 sampai 0,387, jadi kata pendek tidak bisa dipisahkan oleh ambang.

  | Ambang | Topik ada, tetapi tertolak (dari 43) | Kalimat di luar regulasi yang berhenti sebelum model (dari 16) |
  |---|---|---|
  | 0,36 | 1 | 14 |
  | 0,38 | 1 | 11 |
  | 0,40 | 0 | 9 |
  | 0,60 | 0 | 0 |

  Dipilih 0,40, karena menolak pertanyaan sah lebih merugikan pengguna daripada satu panggilan model tambahan. Regulasi tambahan hanya bisa memperkecil jarak terdekat, jadi pertanyaan yang sekarang lolos tetap lolos. Versi baru Peraturan Akademik bisa memperbesarnya, dan versi 2022 belum diukur, jadi ambang diukur ulang saat versi yang berlaku berganti.
- **Lapisan kedua.** Pertanyaan di luar regulasi yang bunyinya mirip dokumen (misalnya jam buka kantin) masih sampai ke model dan ditolak di sana. Jadi F-42 butir 1 tidak tercapai untuk semua pertanyaan di luar lingkup; jumlahnya dilaporkan di evaluasi.
- **Sapaan** ditolak model dengan alasan `di_luar_cakupan` lewat satu aturan baru di instruksi agen (10 dari 10 percobaan).
- **Teks.** Teks model untuk `TOLAK` yang kosong, dan untuk `TANYA_BALIK` yang kosong atau lebih dari 300 karakter, tidak lagi menggagalkan respons; yang tampil teks server. Pesan baku butir 4 diganti kalimat yang memberi contoh pertanyaan. Pemeriksaan sitasi untuk `JAWABAN` tidak berubah.

## Addendum 2026-12-23 (kedua): sapaan di router dan riwayat tanpa penolakan

Pemicu: setelah perubahan di addendum sebelumnya berjalan di produksi, "UAS" ditolak `di_luar_cakupan` dalam percakapan yang dua giliran sebelumnya juga ditolak. Penyebabnya diukur Arif di produksi, hanya membaca, dengan Peraturan Akademik versi 2025. "Berguna" berarti jawaban yang lolos validator atau tanya balik yang sah.

| Kondisi untuk pertanyaan "UAS" | Berguna (dari 5) |
|---|---|
| Aturan sapaan di instruksi, dengan riwayat penolakan | 1 |
| Aturan sapaan di instruksi, tanpa riwayat | 4 |
| Tanpa aturan sapaan, dengan riwayat penolakan | 4 |
| Tanpa aturan sapaan, tanpa riwayat | 4 |

- **Sapaan** (menggantikan butir Sapaan di addendum sebelumnya). Aturannya dicabut dari instruksi agen karena model ikut menolak pertanyaan yang sah: alasan `di_luar_cakupan` muncul 5 kali dari 27 percobaan dengan aturan itu, dan 0 kali dari 70 percobaan tanpa aturan itu. Sekarang router mengenali sapaan (`sapaan.py`) hanya bila seluruh pertanyaan berupa sapaan, lalu menolaknya tanpa embedding dan tanpa model.
- **Riwayat.** `apps/web` tidak mengirim giliran yang ditolak, termasuk pertanyaannya, sehingga penolakan lama tidak menular ke pertanyaan berikutnya.
- **Alasan pada tanya balik.** Model kadang mengisi `alasan` pada `TANYA_BALIK`. Kolom itu sekarang diabaikan; sebelumnya seluruh tanya balik itu ditolak. `JAWABAN` yang membawa `alasan` tetap ditolak.
- **Kutipan daftar.** Kutipan yang disingkat dengan "..." ditolak validator. Dengan aturan lama hal itu terjadi pada 2 dari 5 jawaban tentang KRS. Instruksi sekarang melarang "..." dan menyuruh mengutip butir yang dipakai saja: 0 dari 6 jawaban tentang KRS ditolak, dan 12 dari 12 pertanyaan di pengukuran itu berguna. Jumlahnya kecil, jadi diperiksa lagi di evaluasi.
- **Tanpa pembuatan ulang.** Jawaban yang ditolak validator tetap langsung diganti pesan baku (butir 4). Satu ulangan diukur pada 32 pertanyaan dan hanya menolong satu, yang sudah ditangani butir alasan di atas.
- Keterbatasan: singkatan tunggal yang tidak ditulis di dokumen, misalnya "DO", masih bisa ditolak atau dibalas pilihan yang tidak tepat. "kapan mahasiswa kena DO" dijawab.

## Addendum 2026-12-23 (ketiga): petunjuk waktu, nama regulasi, dan kutipan yang terpotong baris

Pemicu: regulasi di produksi bertambah dari satu menjadi lima, termasuk kalender akademik dan tiga beasiswa. Pertanyaan biasa seperti "kapan UAS semester ganjil?" dibalas permintaan tanggal lengkap. Diukur Arif di produksi, hanya membaca; jawaban acuannya diambil dari dokumen dengan bantuan AI.

| Asisten | Benar |
|---|---|
| Sebelum perubahan | 5 dari 20 |
| Sesudah, putaran 1 dan 2 | 17 dan 18 dari 20 |
| Sesudah tiga perbaikan susulan (14 pertanyaan, sebagian diulang) | 21 dari 23 |

Saat diukur, periode yang sudah lewat langsung memakai hari terakhirnya. Tinjauan kode sesudahnya menunjukkan bahwa itu bisa memakai versi lama tanpa bertanya, jadi diganti tanya balik. Akibatnya 2 dari 20 pertanyaan di atas sekarang butuh satu klik; tanggal acuan pertanyaan lain tidak berubah.

- **Petunjuk waktu** (`tanggal.py`). Sebelumnya hampir semua petunjuk waktu tanpa tanggal lengkap ditanya balik. Sekarang "semester ganjil", "semester depan", "angkatan 2026", dan periode yang belum lewat ("2026/2027", "wisuda 2027") langsung memakai hari ini. Periode yang sudah lewat ("2023/2024", "Agustus 2025", "2024") ditanya balik dengan pilihan hari ini atau hari terakhir periode itu, karena tahun yang sudah lewat tidak selalu berarti aturan waktu itu, misalnya "lulus SMA tahun 2024, bisa daftar KIP Kuliah?". Tahun akademik dan semester genap dianggap berakhir 31 Juli [ASUMSI]. Waktu lampau tanpa tahun ("semester lalu") dan tahun yang terlalu jauh ke depan tetap diminta tanggal lengkapnya.
- **Pesan ke model.** Ditambah blok `tanggal_acuan` dan baris `regulasi` pada potongan yang dikirim bersama pertanyaan. Potongan beasiswa tidak punya heading dan isi ketiganya mirip, jadi nama regulasinya ditulis langsung di sebelahnya. Hasil tool pencarian tetap hanya membawa `version_id`. Pengaruhnya tidak diukur terpisah.
- **Instruksi.** Tiga aturan baru: pertanyaan jadwal tanpa semester dijawab dengan jadwal terdekat sesudah tanggal acuan; bila angkatan, tahun akademik, atau program disebut, hanya potongan yang sama yang dipakai, selain itu ditolak; bila beberapa regulasi bisa menjawab dan tidak disebut yang mana, ditanya balik dengan nama regulasinya.
- **Kutipan** (mengubah syarat "substring persis" di Keputusan butir 4). Kutipan yang hanya beda jumlah spasi atau letak pergantian baris diterima, lalu disimpan dalam bentuk aslinya di potongan. Kata, angka, tanda baca, dan urutannya tetap harus sama persis. Pemicunya satu pertanyaan tentang asrama yang ditolak di semua putaran: di PDF kalimatnya terpotong baris, sedangkan model menulisnya menyambung. Sesudahnya 3 dari 3 dijawab benar.
- Keterbatasan: jumlah percobaannya kecil. Dua yang masih salah di pengukuran terakhir: "berapa lama maksimalnya?" dijawab untuk cuti akademik, padahal topiknya tidak disebut, dan satu jawaban yang isinya benar ditolak karena kutipannya berasal dari potongan lain. Semua pertanyaan di pengukuran ini dipakai menyetel instruksi, jadi tidak boleh masuk set evaluasi.
- Keterbatasan tanggal lengkap: satu tanggal lengkap selalu dipakai apa adanya, juga bila hanya cerita tentang diri sendiri ("lulus SMA 5 Mei 2024"). Tanggal yang dipakai tampil di bawah jawaban.
- Keterbatasan kalender: kalender tahun berikutnya terbit sebelum tahun akademik berjalan selesai (kalender 2026/2027 berlaku sejak 26 April 2026). Sejak saat itu, pertanyaan tentang tahun akademik berjalan dicari di kalender baru, dan pilihan "Akhir 2026/2027" pada tanya balik juga membuka kalender baru. Instruksi menyuruh menolak bila tahunnya tidak sama, tetapi untuk tahun akademik ini belum diukur. Korpus v1.0 belum terkena karena hanya memuat kalender 2026/2027.

## Addendum 2026-12-24: perbaikan dari evaluasi putaran 1

Pemicu: enam soal meleset di [putaran 1](../evaluasi/asisten.md). Calon perbaikannya dicoba Arif di VM produksi, hanya membaca, sebelum masuk ke kode. Ini bukan putaran evaluasi, dan tidak satu pun soalnya held-out. Kolom kode lama menggabungkan putaran 1 dan ulangannya.

| Soal | Sesuai dengan kode lama | Sesuai dengan calon perbaikan |
|---|---|---|
| ISI-17, lama waktu dalam tahun | 0 dari 3 | 3 dari 3 |
| AMB-09, masa masuk kuliah penanya | 0 dari 3 | 3 dari 3 |
| ANT-03, beda dua versi | 2 dari 3 | 3 dari 3 |
| ISI-18, daftar berkas | 1 dari 2 | 2 dari 2 |
| AMB-03, tanpa topik | 0 dari 3 | 0 dari 3 |
| AMB-06, tiga beasiswa sekaligus | 0 dari 3 | 0 dari 2 |

- **Petunjuk waktu** (`tanggal.py`). Lama waktu ("2 tahun sebelumnya") tidak lagi dibaca sebagai waktu lampau. Sebaliknya, masa masuk kuliah penanya ("waktu saya baru masuk") diminta tanggal lengkapnya, karena tahunnya hanya dia yang tahu.
- **Perbandingan antarversi.** Instruksi baru: pertanyaan yang membandingkan dua versi ditolak `versi_tidak_tersedia`, dan pembandingnya tidak boleh diganti dengan angka lain dari versi yang sama. Pesan penolakannya menjelaskan bahwa asisten hanya membaca satu versi.
- **Batas token** (F-45 butir 2). `max_output_tokens` 8.192 per panggilan [ASUMSI], sekitar sepuluh kali keluaran terpanjang di putaran 1 (849 token). Keluaran yang terpotong bukan JSON yang sah, jadi tidak pernah ditampilkan.
- **Dicoba lalu dicabut.** Aturan yang lebih tegas untuk pertanyaan tanpa topik (AMB-03) dan untuk beberapa regulasi sekaligus (AMB-06) tidak menghasilkan tanya balik. Keduanya diterima sebagai keterbatasan: pada AMB-03 satu ulangan kode lama menebak topiknya, sisanya menolak.
- Keterbatasan: jumlah percobaannya kecil, dan percobaan yang kena galat 5xx tidak dihitung. ISI-18 dan ANT-03 juga benar saat kode lama diulang, jadi sebagian selisihnya variasi model. Soal yang sudah benar di putaran 1 baru diulang di putaran 2.
