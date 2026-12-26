# Penggunaan AI

Pengembangan Kyrion dibantu oleh Claude, asisten AI dari Anthropic. Dokumen ini menjelaskan untuk apa Claude dipakai, apa yang tetap menjadi tanggung jawab saya, dan bagaimana hasilnya diverifikasi. Catatan per sesi tercatat di [AI_LOG.md](../AI_LOG.md).

## Peran Claude

1. **Memahami konsep dan tugas.** Claude membantu saya memahami konsep yang baru bagi saya, seperti Next.js App Router, Server Component dan Server Action, Prisma, validasi Zod, serta sesi berbasis cookie. Claude juga membantu menafsirkan ketentuan setiap tugas dari RPS, slide, dan halaman LMS.
2. **Merencanakan alur pengerjaan.** Claude membantu memecah setiap tugas menjadi langkah kecil yang berurutan, sehingga saya dapat mengeksekusi dan memeriksa hasilnya satu per satu.
3. **Menyusun dan menyesuaikan PRD.** Claude membantu menyusun dokumen kebutuhan produk Kyrion dan menyesuaikannya ketika ada keputusan baru.
4. **Menulis kode.** Sebagian besar kode ditulis oleh Claude berdasarkan instruksi dan rencana yang terlebih dahulu saya telaah dan setujui. Claude juga menjalankan pemeriksaan otomatis, yaitu uji Vitest, pemeriksaan tipe, lint, dan build.
5. **Merancang pengujian.** Claude membantu merancang skenario uji manual, termasuk kasus penolakan dan uji keamanan, yang kemudian saya jalankan sendiri.
6. **Merancang tampilan v1.0.** Claude membuat purwarupa, mengukur, dan membangun tampilan baru. Arah dan logonya saya pilih, dan rancangannya saya setujui sebelum dibangun.

## Peran dan tanggung jawab saya

- **Menetapkan keputusan.** Kebutuhan produk dan keputusan teknis ditetapkan oleh saya. Sampai v0.3, setiap rencana perubahan kode saya telaah sebelum dijalankan, lalu saya setujui, revisi, atau tolak. Contohnya, masukan tanggal diganti menjadi tiga kolom setelah saya menilai format tanggal bawaan browser membingungkan. Pada v1.0, sebagian besar perubahan disiapkan Claude sebagai patch: saya menyetujui rencananya, memasangnya, dan menggabungkannya ke `main` setelah CI lulus.
- **Menjalankan pengujian.** Pada v0.1 saya menjalankan audit Lighthouse dan memeriksa tampilan di tiga ukuran layar. Pada v0.2 saya menjalankan 20 skenario CRUD dan relasi, 4 uji penolakan Zod, serta pengecekan langsung ke basis data dengan `psql`. Uji manual ini menemukan masalah yang lolos dari uji otomatis, yaitu dua bug pada tahap awal, dua bug pada unggah PDF, dan satu masalah tata letak formulir perubahan, ditambah satu kejadian pada skenario 16 yang penyebabnya belum dipastikan (lihat [Tugas 2](tugas-2/README.md), bagian 7).
- **Memahami kode.** Saya memastikan dapat menjelaskan setiap bagian kode yang dikumpulkan, termasuk alasan di balik setiap keputusan rancangan.

## Batasan penggunaan

- Claude tidak menerima isi berkas `.env`, kata sandi, token, maupun kredensial lain.
- Bukti yang dinilai, yaitu uji di server, skor Lighthouse, dan hasil evaluasi, berasal dari perintah yang saya jalankan sendiri atau dari CI. Uji yang dijalankan Claude ditandai "di lingkungan AI" di [AI_LOG.md](../AI_LOG.md), dan gambar di panduan pengguna diambilnya dari aplikasi dengan data sintetis. Claude tidak mengarang data bukti.
- Pada evaluasi asisten v1.0, soal, kunci, dan penilaian isi jawaban disusun Claude, dan saya memeriksa sampelnya ([PROTOKOL.md](evaluasi/PROTOKOL.md) bagian 9 dan 11).
- Commit memakai identitas saya, tanpa mencantumkan Claude sebagai kontributor.
- Penggunaan AI mengikuti ketentuan setiap mata kuliah dan arahan dosennya.
