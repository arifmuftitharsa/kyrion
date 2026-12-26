"""Alat bersama ketiga pemotong: memecah teks panjang, lalu mengemasnya sampai batas karakter beserta halamannya."""

from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass

_BATAS_KALIMAT = re.compile(r"(?<=[.;])\s+")


@dataclass(frozen=True, slots=True)
class Penggalan:
    teks: str
    awal: int  # halaman pertama
    akhir: int  # halaman terakhir


@dataclass(frozen=True, slots=True)
class Potongan:
    """Satu potongan siap-indeks."""

    ordinal: int
    content: str  # sudah ternormalisasi; chunk_hash dihitung atas string ini
    heading: str | None
    page_start: int
    page_end: int


def kemas(penggalan: Iterable[Penggalan], maks: int) -> list[Penggalan]:
    """Penggalan berurutan disambung dengan baris baru selama muat. Yang sudah melebihi `maks` dibiarkan utuh."""
    hasil: list[Penggalan] = []
    for p in penggalan:
        if hasil and len(hasil[-1].teks) + 1 + len(p.teks) <= maks:
            sebelum = hasil[-1]
            hasil[-1] = Penggalan(f"{sebelum.teks}\n{p.teks}", min(sebelum.awal, p.awal), max(sebelum.akhir, p.akhir))
        else:
            hasil.append(p)
    return hasil


def pecah(teks: str, maks: int) -> list[str]:
    """Teks yang melebihi `maks` dipecah di batas kalimat; kalimat yang masih terlalu panjang dipecah di spasi."""
    if len(teks) <= maks:
        return [teks]
    bagian: list[str] = []
    sedang = ""
    for kalimat in _BATAS_KALIMAT.split(teks):
        *penuh, sisa = _iris(kalimat, maks)
        if penuh:
            bagian += [sedang, *penuh]
            sedang = ""
        if sedang and len(sedang) + 1 + len(sisa) <= maks:
            sedang += " " + sisa
        else:
            bagian.append(sedang)
            sedang = sisa
    return [b for b in (*bagian, sedang) if b]


def _iris(kalimat: str, maks: int) -> list[str]:
    """Irisan penuh lalu sisanya. Kata yang lebih panjang dari `maks` terpaksa dipotong di tengah."""
    irisan: list[str] = []
    while len(kalimat) > maks:
        batas = kalimat.rfind(" ", 0, maks + 1)
        if batas <= 0:
            batas = maks
        irisan.append(kalimat[:batas])
        kalimat = kalimat[batas:].lstrip()
    return [*irisan, kalimat]
