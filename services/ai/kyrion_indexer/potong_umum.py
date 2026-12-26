"""Pemotong umum: dokumen tanpa struktur Pasal atau semester.

Baris hasil ekstraksi dikemas di batas baris sampai MAKS_KARAKTER; baris yang melebihi batas dipecah di batas kalimat
lalu spasi. Tanpa heading.
"""

from __future__ import annotations

from .ekstraksi import Baris
from .penggalan import Penggalan, Potongan, kemas, pecah
from .potong_peraturan import MAKS_KARAKTER


def potong_umum(baris: list[Baris]) -> list[Potongan]:
    penggalan = (Penggalan(teks, b.halaman, b.halaman) for b in baris for teks in pecah(b.teks, MAKS_KARAKTER))
    return [Potongan(i, p.teks, None, p.awal, p.akhir) for i, p in enumerate(kemas(penggalan, MAKS_KARAKTER))]
