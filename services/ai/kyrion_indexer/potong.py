"""Pemotongan teks dokumen menjadi potongan siap-indeks; memilih strategi dari isi dokumen."""

from __future__ import annotations

import re
from dataclasses import dataclass

from .ekstraksi import Dokumen


@dataclass(frozen=True, slots=True)
class Potongan:
    ordinal: int
    content: str  # sudah ternormalisasi; chunk_hash dihitung atas string ini
    heading: str | None
    page_start: int
    page_end: int


_FOOTER = re.compile(r"Halaman [0-9]+ dari [0-9]+")
_BARIS_PASAL = re.compile(r"Pasal [0-9]+")
_BARIS_SEMESTER = re.compile(r"Semester (Ganjil|Genap|Pendek)(?: \(SP\))? Tahun Akademik [0-9]{4}/[0-9]{4}")


def potong(dokumen: Dokumen) -> list[Potongan]:
    # Impor di dalam fungsi: modul strategi mengimpor Potongan dari sini.
    from .potong_kalender import potong_kalender
    from .potong_peraturan import potong_peraturan
    from .potong_umum import potong_umum

    # Footer halaman bukan isi untuk strategi mana pun; membuangnya juga menyambung baris yang terpotong footer.
    # Salinan gambar tidak ikut dibuang maupun menentukan strategi.
    baris = [b for b in dokumen.baris if b.salinan or not _FOOTER.fullmatch(b.teks)]
    asli = [b.teks for b in baris if not b.salinan]
    if sum(1 for t in asli if _BARIS_PASAL.fullmatch(t)) >= 3:
        return potong_peraturan(baris)
    if sum(1 for t in asli if _BARIS_SEMESTER.match(t)) >= 3:
        return potong_kalender(baris)
    return potong_umum(baris)
