"""PDF sintetis minimal (stdlib saja) untuk uji; dibuat saat uji, tidak disimpan di repo.

Setiap halaman memuat penanda "DATA SINTETIS" (F-35). Font Helvetica WinAnsi: teks harus muat di cp1252
dan tiap baris cukup pendek untuk satu baris halaman A4.

Pakai dari baris perintah (langkah 7 e2e): python -m tests.pdf_sintetis buat --keluar berkas.pdf
"""

from __future__ import annotations

import argparse
from collections.abc import Iterable, Mapping, Sequence
from pathlib import Path

PENANDA = "DATA SINTETIS"


def _teks(baris: str) -> bytes:
    return baris.encode("cp1252").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def _isi_halaman(baris: Sequence[str], footer: str | None, tanda: bool, gambar: Sequence[tuple[int, ...]]) -> bytes:
    bagian = [b"BT /F1 11 Tf 14 TL 50 780 Td"]
    bagian += [b"(" + _teks(b) + b") Tj T*" for b in baris]
    bagian.append(b"ET")
    if footer:
        bagian.append(b"BT /F1 11 Tf 50 60 Td (" + _teks(footer) + b") Tj ET")
    if tanda:
        bagian.append(b"BT /F1 9 Tf 50 30 Td (" + _teks(PENANDA) + b") Tj ET")
    bagian += [
        b"q %d 0 0 %d %d %d cm /Im%d Do Q" % (lebar, tinggi, x, y, 1 + sum(objek))  # objek: () atau (indeks,)
        for x, y, lebar, tinggi, *objek in gambar
    ]
    return b"\n".join(bagian)


def _isi_tabel(baris_awal: int, lebar: Sequence[int], isi: Sequence[Sequence[str]]) -> bytes:
    """Kotak bergaris per sel; baris tabel ke-j menempati baris teks ke-(baris_awal + j) halaman."""
    bagian = []
    for j, sel in enumerate(isi):
        dasar = 780 - 14 * (baris_awal + j)
        for k, teks in enumerate(sel):
            x = 50 + sum(lebar[:k])
            bagian.append(b"%d %d %d 14 re S" % (x, dasar - 4, lebar[k]))
            if teks:
                bagian.append(b"BT /F1 11 Tf %d %d Td (" % (x + 3, dasar) + _teks(teks) + b") Tj ET")
    return b"\n".join(bagian)


def buat_pdf(
    halaman: Sequence[Sequence[str]],
    *,
    footer: bool = True,
    tanda: bool = True,
    gambar_pada: Iterable[int] = (),
    gambar: Mapping[int, Sequence[tuple[int, ...]]] | None = None,
    tabel: Mapping[int, Sequence[tuple[int, Sequence[int], Sequence[Sequence[str]]]]] | None = None,
) -> bytes:
    """`halaman`: daftar halaman, tiap halaman daftar baris. `footer` menambah 'Halaman X dari Y' di dasar halaman.
    `gambar_pada`: nomor halaman (mulai 1) yang diberi gambar 1x1.
    `gambar`: per halaman, daftar (x, y bawah, lebar, tinggi[, indeks objek gambar, bawaan 0]) dalam poin.
    `tabel`: per halaman, daftar (indeks baris awal, lebar tiap kolom, baris sel); kosongkan baris teks yang ditempati."""
    total = len(halaman)
    letak = {n: [(400, 500, 100, 100)] for n in gambar_pada} | dict(gambar or {})
    # Gambar pertama = objek 4; objek gambar tambahan ditaruh setelah semua halaman, hanya bila dipakai.
    tambahan = max((g[4] for daftar in letak.values() for g in daftar if len(g) > 4), default=0)
    xobject = b" /Im1 4 0 R" + b"".join(b" /Im%d %d 0 R" % (k + 1, 4 + 2 * total + k) for k in range(1, tambahan + 1))
    objek: list[bytes] = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids ["
        + b" ".join(b"%d 0 R" % (5 + 2 * i) for i in range(total))
        + b"] /Count %d >>" % total,
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\x80\nendstream",
    ]
    for i, baris in enumerate(halaman):
        nomor = i + 1
        sumber = b"/Font << /F1 3 0 R >>" + (b" /XObject <<" + xobject + b" >>" if nomor in letak else b"")
        objek.append(
            b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << "
            + sumber
            + b" >> /Contents %d 0 R >>" % (6 + 2 * i)
        )
        isi = _isi_halaman(baris, f"Halaman {nomor} dari {total}" if footer else None, tanda, letak.get(nomor, ()))
        for t in (tabel or {}).get(nomor, ()):
            isi += b"\n" + _isi_tabel(*t)
        objek.append(b"<< /Length %d >>\nstream\n" % len(isi) + isi + b"\nendstream")
    objek += [objek[3]] * tambahan  # isi sama, nomor objek berbeda

    keluar = bytearray(b"%PDF-1.4\n")
    offset = []
    for n, badan in enumerate(objek, start=1):
        offset.append(len(keluar))
        keluar += b"%d 0 obj\n" % n + badan + b"\nendobj\n"
    awal_xref = len(keluar)
    keluar += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objek) + 1)
    keluar += b"".join(b"%010d 00000 n \n" % o for o in offset)
    keluar += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objek) + 1, awal_xref)
    return bytes(keluar)


def _contoh() -> bytes:
    return buat_pdf(
        [
            ["BAB I", "KETENTUAN UMUM", "Pasal 1", "Definisi", "1. Dokumen ini hanya contoh sintetis."],
            ["Pasal 2", "Ruang Lingkup", "1. Contoh kedua."],
        ]
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("perintah", choices=["buat"])
    ap.add_argument("--keluar", required=True, type=Path)
    args = ap.parse_args()
    with args.keluar.open("xb") as f:  # x: tidak menimpa berkas yang sudah ada
        f.write(_contoh())
