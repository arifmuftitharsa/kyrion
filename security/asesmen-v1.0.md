# Asesmen kerentanan dan uji penetrasi terbatas Kyrion v1.0

Mata kuliah Keamanan Komputasi dan Siber (052353). Dokumen ini di-commit **sebelum** pengujian asesmen pertama. Temuan ditambahkan sesudahnya, di bawah bagian 7.

## 1. Izin

Saya, Arif Mufti Tharsa, pemilik produk Kyrion dan pemilik VM `kyrion-staging` yang berjalan di laptop saya sendiri, mengizinkan pengujian keamanan terhadap sasaran pada bagian 2 dengan batas pada bagian 2 sampai 5. Saya sendiri yang menjalankan pengujian. Claude (AI) membantu menyusun perintah dan membaca hasilnya.

- Pemberi izin dan penguji: Arif Mufti Tharsa
- Tanggal izin: 25 Desember 2026 (waktu pasti mengikuti commit dokumen ini)
- Masa berlaku: 25 Desember 2026 sampai 3 Januari 2027 pukul 23:59 WIB

## 2. Lingkup

| Unsur | Isi |
|---|---|
| Sasaran | VM `kyrion-staging`, `192.168.56.101` (`kyrion.test`), jaringan host-only VirtualBox |
| Sumber pengujian | Laptop penguji, `192.168.56.1`, dan pemindaian image di dalam VM |
| Versi | Rilis v1.0, commit `45eec74`. Sesudahnya hanya bukti, dokumen, dan skrip uji yang berubah |
| Image | `kyrion-web:hardened`, `kyrion-web:tools`, `kyrion-ai:hardened` (dibangun saja, tidak dijalankan) |
| Akun | Akun uji dengan alamat fiktif. Satu akun di staging memakai alamat penguji sendiri (dibuat saat verifikasi pemasangan) |
| Data | Data sintetis. Berkas unggahan uji dibuat sendiri |

**Di luar lingkup:**

- `kyrion.app` dan server produksinya.
- Layanan pihak ketiga (Mailtrap, Gemini, Google, GitHub, Oracle, Grafana Labs) dan jaringan kampus atau jaringan lain.
- Serangan yang bertujuan melumpuhkan layanan (DoS) dan rekayasa sosial.
- Asisten tidak dipasang di staging. Hasil red team asisten ada di `security/ai-red-team/HASIL-run2.md` dan hanya dirujuk, tidak diulang.

## 3. Yang diuji

| No | Bagian | Uji | Alat |
|---|---|---|---|
| A-1 | Jaringan dan TLS | Port terbuka, protokol lama, HSTS, pengalihan HTTP | nmap, openssl, curl |
| A-2 | Masuk dan sesi | Tebakan kode, batas laju, `X-Forwarded-For` palsu, atribut cookie | `curl.exe` |
| A-3 | Hak akses | Halaman dan API tanpa login, dari situs lain, dan data milik pengguna lain | `docs/evaluasi/alat/uji-keamanan.mjs` |
| A-4 | Unggahan | Berkas bukan PDF, lebih dari 10 MB, nama berkas berisi jalur | Manual sebagai Admin uji |
| A-5 | Image dan paket | Kerentanan yang diketahui | Trivy 0.69.3 (tidak dinaikkan), `npm audit`, `pip-audit` |

## 4. Aturan pelaksanaan

- Waktu dicatat dalam UTC.
- Bukti adalah keluaran perintah apa adanya, disimpan di `security/bukti/v1.0/`.
- Rahasia, kode OTP, token, dan nilai cookie tidak ditulis ke bukti atau tangkapan layar.
- Pengujian dihentikan bila VM tidak stabil, data rusak, atau lalu lintas terlihat menuju alamat di luar lingkup.
- Snapshot VirtualBox `pra-v1.0` tersedia untuk memulihkan keadaan sebelum pemasangan.

## 5. Kejadian sebelum dokumen ini

Pada 25 Desember 2026, sebelum dokumen ini di-commit, sudah dijalankan uji ulang kontrol sec-0.3 (firewall, TLS, rahasia, peran basis data, cadangan dan pemulihan) serta simulasi deteksi D-1 sampai D-3. Itu verifikasi kontrol, bukan bagian asesmen ini, dan tidak dihitung sebagai hasil uji penetrasi. Uji A-1 dijalankan lagi sesudah dokumen ini di-commit.

## 6. Penilaian dan status temuan

- Nilai keparahan memakai CVSS v4.0, disertai satu kalimat tentang arti temuan itu bagi Kyrion.
- Status: **Diperbaiki** (dengan bukti uji ulang), **Diterima** (dengan alasan), **Ditunda** (dengan rencana), atau **Bukan temuan** (dengan alasan).
- Temuan High dan Critical harus ditutup atau diterima dengan alasan tertulis.
- Kode aplikasi v1.0 dibekukan. Bila ada temuan yang butuh perubahan kode, keputusannya dicatat di sini.

## 7. Temuan

Belum ada pengujian asesmen yang dijalankan saat dokumen ini di-commit.
