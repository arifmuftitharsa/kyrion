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


class FormatTidakDikenal(Exception):
    """Isi dokumen tidak cocok dengan strategi pemotong mana pun."""


_BARIS_PASAL = re.compile(r"Pasal [0-9]+")


def potong(dokumen: Dokumen) -> list[Potongan]:
    # Impor di dalam fungsi: modul strategi mengimpor Potongan dari sini.
    from .potong_peraturan import potong_peraturan

    if sum(1 for b in dokumen.baris if _BARIS_PASAL.fullmatch(b.teks)) >= 3:
        return potong_peraturan(dokumen.baris)
    raise FormatTidakDikenal
