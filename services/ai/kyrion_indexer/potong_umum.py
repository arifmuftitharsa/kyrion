"""Pemotong umum: dokumen tanpa struktur Pasal atau semester.

Baris hasil ekstraksi dikemas serakah di batas baris sampai MAKS_KARAKTER; baris yang melebihi batas
dipecah di batas kalimat lalu spasi. Tanpa heading.
"""

from __future__ import annotations

from .ekstraksi import Baris
from .potong import Potongan
from .potong_peraturan import MAKS_KARAKTER, _pecah_butir  # shortcut: impor privat dipakai bersama, rapikan bila ada pemakai ketiga


def potong_umum(baris: list[Baris]) -> list[Potongan]:
    hasil: list[Potongan] = []
    isi: list[str] = []
    panjang, pa, pb = 0, 0, 0

    def tutup() -> None:
        nonlocal isi, panjang, pa, pb
        if isi:
            hasil.append(Potongan(len(hasil), "\n".join(isi), None, pa, pb))
        isi, panjang, pa, pb = [], 0, 0, 0

    for b in baris:
        for teks in _pecah_butir(b.teks, MAKS_KARAKTER):
            if isi and panjang + 1 + len(teks) > MAKS_KARAKTER:
                tutup()
            pa = b.halaman if not isi else min(pa, b.halaman)
            pb = b.halaman if not isi else max(pb, b.halaman)
            panjang += len(teks) + (1 if isi else 0)
            isi.append(teks)
    tutup()
    return hasil
