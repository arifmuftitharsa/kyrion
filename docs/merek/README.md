# Logo Kyrion

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="kyrion-logo-gelap.svg">
  <img src="kyrion-logo.svg" alt="Kyrion" width="360" height="72">
</picture>

Simbolnya dua mata rantai yang saling mengunci, karena regulasi yang berlaku itu mengikat.

| Bagian | Arti |
|---|---|
| Mata rantai gelap | Regulasinya. Judulnya tetap walau isinya berganti. |
| Mata rantai biru | Versi yang berlaku pada tanggal yang ditanyakan. |

## Berkas

| Berkas | Dipakai untuk |
|---|---|
| [kyrion-logo.svg](kyrion-logo.svg) | Latar terang |
| [kyrion-logo-gelap.svg](kyrion-logo-gelap.svg) | Latar gelap |
| [LogoKyrion.tsx](../../apps/web/components/LogoKyrion.tsx) | Bilah sisi, bilah atas, dan halaman masuk |
| [SimbolKyrion.tsx](../../apps/web/components/SimbolKyrion.tsx) | Simbol saja: layar asisten |
| [icon.svg](../../apps/web/app/icon.svg) | Ikon tab, mengikuti mode terang dan gelap |
| [favicon.ico](../../apps/web/app/favicon.ico) | Ikon cadangan: 16, 32, dan 48 piksel |

## Bentuk

Simbol dibuat dari satu bentuk kait yang diputar empat kali (45, 135, 225, dan 315 derajat): tebal 4,5, celah 1, jari-jari luar 9. Ikon kecil memakai gambar sendiri tanpa celah, supaya bagiannya tetap bersih pada 16 piksel. Untuk tinggi simbol di bawah 20 piksel, pakai ikon, bukan logo utama.

## Warna

| Bagian | Latar terang (`#ffffff`) | Latar gelap (`#0f172b`) |
|---|---|---|
| Mata rantai pertama dan huruf | `#0f172b`, kontras 17,8:1 | `#ffffff`, kontras 17,8:1 |
| Mata rantai kedua | `#1447e6`, kontras 6,8:1 | `#51a2ff`, kontras 6,8:1 |

Birunya sama dengan penanda "Berlaku hari ini" di aplikasi. Hijau tidak dipakai pada logo karena di aplikasi sudah berarti status Sah.

## Asal dan pemeriksaan

- Motif dasarnya sudah dikenal sejak zaman kuno sebagai [simpul Salomo](https://en.wikipedia.org/wiki/Solomon%27s_knot), jadi motif itu sendiri bukan milik Kyrion. Yang dibuat untuk Kyrion adalah proporsi, warna, dan paduannya dengan huruf.
- Huruf KYRION berasal dari Outfit (SIL Open Font License 1.1), dengan jarak antarhuruf yang disetel ulang.
- Saat merancang, AI membandingkan siluet simbol dengan 4.962 ikon merek dari paket npm `simple-icons`, `cryptocurrency-icons`, dan `@lobehub/icons-static-svg` (24 Desember 2026) dan tidak menemukan yang serupa. Ini bukan penelusuran merek resmi.
