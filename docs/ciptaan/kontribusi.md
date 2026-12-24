# Kontribusi Orisinal

Uraian ini memisahkan bagian yang dibuat untuk Kyrion dari pustaka pihak ketiga, gagasan yang dirujuk, dan keluaran AI.

## Ringkasan

| Asal | Yang termasuk |
|---|---|
| Dibuat untuk Kyrion | Rancangan produk, kode di `apps/web` dan `services/ai`, skema dan migrasi basis data, skrip di `deploy`, serta dokumennya |
| Pustaka dan aset pihak ketiga | Next.js, React, Prisma, Better Auth, FastAPI, Google ADK, dan lainnya, dipakai tanpa diubah sesuai lisensinya ([ATTRIBUTION.md](../../ATTRIBUTION.md)) |
| Komponen baseline dari dosen | Tidak dipakai. Bagian kriptografi dan keamanannya dibuat sendiri dalam dua mata kuliah lain |
| Gagasan yang dirujuk | Pencarian yang sadar versi berangkat dari Tugas Akhir Alghifari Rasyid Zola (Universitas Pertamina, 2026) dan VersionRAG (Huwiler dkk., 2025). Kode Kyrion ditulis dari nol, dan dokumen penelitian itu tidak disertakan di repository ini |

## Bagian yang khas Kyrion

| Bagian | Yang dibuat | Lokasi |
|---|---|---|
| Penentu versi berlaku | Satu aturan yang ditulis dalam TypeScript dan SQL, lalu diuji dengan berkas kasus yang sama | [versi.ts](../../apps/web/lib/domain/versi.ts), [versi-berlaku.json](../../testdata/versi-berlaku.json) |
| Siklus hidup versi | Draf, Sah, Digantikan, dan Dibatalkan. Versi yang sudah sah terkunci, dan status Digantikan dihitung saat dibaca | [versi-tulis.ts](../../apps/web/lib/data/versi-tulis.ts), [pengesahan.ts](../../apps/web/lib/data/pengesahan.ts) |
| Pembuktian keaslian dokumen | Rangkaian sidik berkas, tag integritas, dan tanda tangan pengesahan, dengan rotasi dan pencabutan kunci | [lib/crypto](../../apps/web/lib/crypto/), [docs/kriptografi](../kriptografi/) |
| Asisten yang bisa menolak | Tanggal acuan dan versi ditentukan kode, lalu setiap kutipan dicocokkan dengan dokumennya sebelum jawaban tampil | [router.py](../../services/ai/kyrion_asisten/router.py), [validator.py](../../services/ai/kyrion_asisten/validator.py) |
| Pengindeks dokumen | Memotong peraturan menurut pasal dan kalender menurut semester, dan hanya memproses versi yang tanda tangannya sah | [kyrion_indexer](../../services/ai/kyrion_indexer/) |

Algoritma kriptografinya sendiri (SHA-256, HMAC, HKDF, dan Ed25519) adalah standar umum dari pustaka Node.js dan Python. Yang dibuat untuk Kyrion adalah cara merangkai dan memakainya.

## Peran penulis dan AI

Sebagian besar kode, rancangan tampilan, dan dokumen ditulis Claude (Anthropic) berdasarkan rencana yang disetujui penulis. Soal evaluasi asisten dan penilaian jawabannya juga dikerjakan Claude, dengan sampel yang diperiksa penulis ([PROTOKOL.md](../evaluasi/PROTOKOL.md)). Catatannya per tanggal ada di [AI_LOG.md](../../AI_LOG.md).

Yang dikerjakan penulis:

- Memilih masalah, pengguna, dan lingkup produk, lalu menetapkan keputusan teknisnya.
- Menelaah rencana dan hasil perubahannya, lalu menyetujui, merevisi, atau menolaknya sebelum digabung ke `main`.
- Menyiapkan server, domain, basis data, dan kunci produksi, serta memasang aplikasinya.
- Menjalankan uji manual, uji di server produksi, dan pengukuran yang menjadi bukti, termasuk menemukan kesalahan yang lolos dari uji otomatis.
