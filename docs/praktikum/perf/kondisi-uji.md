# Kondisi Uji Modul 14

Dicatat pada 25 Desember 2026. Pengukuran "sesudah" memakai kondisi yang sama.

| Butir | Nilai |
|---|---|
| Alat | Lighthouse 13.9.1 (kategori performa), Chrome 159, panel Performance dan Network |
| Mode | mobile, throttling simulate (bawaan Lighthouse) |
| URL lokal | http://localhost:3000/ (`npm run build` lalu `npm run start`, bukan `npm run dev`) |
| URL produksi | https://kyrion.app/ |
| Halaman yang diukur | `/`, daftar regulasi (padanan "katalog" di modul) |
| Commit sebelum | lokal `6aca19a`; produksi menjalankan `010d37e` (setelahnya hanya dokumen) |
| Commit sesudah | lokal dan produksi `f060e81` |
| Data lokal | 34 regulasi: 4 data seed dan 30 data sintetis dari [`prisma/data-perf.ts`](https://github.com/arifmuftitharsa/kyrion/blob/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/apps/web/prisma/data-perf.ts) |
| Data produksi | 5 regulasi |
| Perangkat | Laptop Windows 11, RAM 16 GB, GPU RTX 5060 8 GB |
| Ulangan | 5 kali, diambil median ([`ukur-lh.mjs`](https://github.com/arifmuftitharsa/kyrion/blob/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/apps/web/scripts/ukur-lh.mjs), [`median-lh.mjs`](https://github.com/arifmuftitharsa/kyrion/blob/0b646b507eb11c2170ac3f4d3b1dbf52e191142f/apps/web/scripts/median-lh.mjs)). Ketiga skrip sudah dihapus dari `main` |

Penyesuaian dari modul:

- Seluruh halaman Kyrion butuh login, jadi Lighthouse dijalankan pada Chrome dengan profil khusus yang sudah masuk (bukan jendela penyamaran; profilnya baru dan tanpa ekstensi).
- Trace panel Performance dan ukuran JavaScript diambil di localhost dengan profil yang sama. INP diukur dengan CPU diperlambat 4 kali.
- Butir regulasi tidak punya gambar, jadi data uji tidak memuat gambar.
- Satu jalannya Lighthouse lokal gagal (NO_FCP, jendela Chrome tertutup) dan diulang.
