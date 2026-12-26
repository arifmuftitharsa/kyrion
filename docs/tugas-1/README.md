# Tugas 1: antarmuka dengan data tiruan (v0.1)

Bukti pengujian pada tag [`v0.1`](https://github.com/arifmuftitharsa/kyrion/tree/v0.1). Keadaan sekarang ada di [README](../../README.id.md).

## Lighthouse Accessibility

Kondisi uji (tanggal, versi Lighthouse dan Chrome, perangkat emulasi, mode server) tercatat di [KONDISI-UJI.md](lighthouse/KONDISI-UJI.md).

| Halaman | URL | Skor Accessibility | Laporan |
|---|---|---|---|
| Beranda | `/` | 100 | [beranda.html](lighthouse/beranda.html) |
| Detail regulasi | `/regulasi/pedoman-akademik` | 100 | [detail.html](lighthouse/detail.html) |
| Verifikasi | `/verifikasi` | 100 | [verifikasi.html](lighthouse/verifikasi.html) |

## Tangkapan Layar

Tangkapan layar diambil pada tiga lebar layar: 375 px (ponsel), 768 px (tablet), dan 1280 px (desktop).

**Beranda (Daftar Regulasi)**

![Beranda pada lebar 375 px](screenshots/beranda-375.png)
*Beranda di ponsel (375 px): kartu regulasi tersusun satu kolom.*

![Beranda pada lebar 768 px](screenshots/beranda-768.png)
*Beranda di tablet (768 px): kartu regulasi tersusun dua kolom.*

![Beranda pada lebar 1280 px](screenshots/beranda-1280.png)
*Beranda di desktop (1280 px): kartu regulasi tersusun tiga kolom.*

**Detail Regulasi**

![Detail regulasi pada lebar 375 px](screenshots/detail-375.png)
*Detail regulasi di ponsel (375 px) beserta linimasa riwayat versi.*

![Detail regulasi pada lebar 768 px](screenshots/detail-768.png)
*Detail regulasi di tablet (768 px).*

![Detail regulasi pada lebar 1280 px](screenshots/detail-1280.png)
*Detail regulasi di desktop (1280 px).*

**Verifikasi Dokumen**

![Halaman verifikasi pada lebar 375 px](screenshots/verifikasi-375.png)
*Formulir verifikasi di ponsel (375 px).*

![Halaman verifikasi pada lebar 768 px](screenshots/verifikasi-768.png)
*Formulir verifikasi di tablet (768 px).*

![Halaman verifikasi pada lebar 1280 px](screenshots/verifikasi-1280.png)
*Formulir verifikasi di desktop (1280 px).*

**Validasi Formulir**

![Validasi formulir kosong](screenshots/validasi-formulir-kosong.png)
*Formulir dikirim dalam keadaan kosong. Setiap field menampilkan pesan galat: "Regulasi wajib dipilih.", "Versi wajib dipilih.", dan "Dokumen PDF wajib diunggah."*

![Validasi berkas bukan PDF](screenshots/validasi-file-salah.png)
*Berkas `test.txt` diunggah dan ditolak dengan pesan "Berkas harus berformat PDF."*
