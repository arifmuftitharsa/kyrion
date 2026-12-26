"""Pemotong dokumen peraturan: BAB, Pasal, butir (ayat).

Footer "Halaman X dari Y" sudah dibuang dispatcher (potong.py) sehingga butir yang terpotong footer tersambung;
halaman tiap baris tetap tercatat, jadi rentang halaman potongan mencakup halaman yang disambung.
Satuan potong = satu Pasal; Pasal yang melebihi MAKS_KARAKTER dipecah di batas butir, lalu kalimat,
lalu jendela keras. Tiap potongan diawali "Pasal N Judul" agar berdiri sendiri.
"""

from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass, field, replace
from itertools import islice, takewhile

from .ekstraksi import Baris
from .penggalan import Penggalan, Potongan, kemas, pecah

# Sekitar 450 token. Dipakai pada evaluasi 60 pertanyaan (docs/evaluasi).
MAKS_KARAKTER = 1800

_BAB = re.compile(r"BAB ([0-9]+|[IVXLCDM]+)")
_PASAL = re.compile(r"Pasal ([0-9]+)")
_BUTIR = re.compile(r"(?:([0-9]+)\.|\(([0-9]+)\))\s+.*")
_SUB = re.compile(r"[a-z]\.\s.*")
_ROMAWI = re.compile(r"M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})")
_MAKS_JUDUL_PASAL = 80
_ANGKA_ROMAWI = (
    (1000, "M"),
    (900, "CM"),
    (500, "D"),
    (400, "CD"),
    (100, "C"),
    (90, "XC"),
    (50, "L"),
    (40, "XL"),
    (10, "X"),
    (9, "IX"),
    (5, "V"),
    (4, "IV"),
    (1, "I"),
)


@dataclass
class _Butir:
    baris: list[str]
    awal: int  # halaman pertama
    akhir: int  # halaman terakhir
    salinan: bool  # satu baris salinan gambar: tidak pernah disambung

    def sambung(self, b: Baris) -> None:
        # Sub-butir "a." tetap satu baris sendiri; baris lanjutan kalimat disambung dengan spasi.
        if _SUB.fullmatch(b.teks):
            self.baris.append(b.teks)
        else:
            self.baris[-1] += " " + b.teks
        self.akhir = b.halaman


@dataclass
class _Satuan:
    """Satu Pasal, teks di bawah judul BAB, atau pembukaan."""

    heading: str
    header: str = ""  # "Pasal 3 Kurikulum"; kosong untuk pembukaan dan teks di luar Pasal
    halaman: int = 0  # halaman header
    butir: list[_Butir] = field(default_factory=list)
    nomor_terakhir: int = 0

    def tambah(self, b: Baris) -> None:
        """Butir baru hanya bila nomornya berurutan; selain itu, baris di dalam Pasal melanjutkan butir sebelumnya."""
        m = _cocok(_BUTIR, b)
        if m and int(m[1] or m[2]) == self.nomor_terakhir + 1:
            self.nomor_terakhir += 1
        elif self.header and self.butir and not (b.salinan or self.butir[-1].salinan):
            self.butir[-1].sambung(b)
            return
        self.butir.append(_Butir([b.teks], b.halaman, b.halaman, b.salinan))

    def potong(self) -> list[Penggalan]:
        anggaran = MAKS_KARAKTER - (len(self.header) + 1 if self.header else 0)
        # Bagian dari butir yang dipecah mewarisi seluruh rentang halaman butirnya.
        isi = kemas(
            (Penggalan(t, b.awal, b.akhir) for b in self.butir for t in pecah("\n".join(b.baris), anggaran)), anggaran
        )
        if not self.header:
            return isi
        if not isi:
            return [Penggalan(self.header, self.halaman, self.halaman)]
        isi[0] = replace(isi[0], awal=self.halaman)  # potongan pertama memuat halaman Pasal itu sendiri
        return [replace(p, teks=f"{self.header}\n{p.teks}") for p in isi]


def _cocok(pola: re.Pattern[str], b: Baris) -> re.Match[str] | None:
    """Salinan gambar tidak pernah dibaca sebagai struktur."""
    return None if b.salinan else pola.fullmatch(b.teks)


def _romawi(n: int) -> str:
    keluaran = ""
    for nilai, simbol in _ANGKA_ROMAWI:
        while n >= nilai:
            keluaran += simbol
            n -= nilai
    return keluaran


def _nomor_bab(b: Baris) -> str | None:
    """Nomor BAB sebagai angka Romawi; Arab (2022) dan Romawi (2025) menghasilkan teks yang sama."""
    m = _cocok(_BAB, b)
    if m is None:
        return None
    if m[1].isdigit():
        return _romawi(int(m[1])) if 1 <= int(m[1]) <= 3999 else None
    return m[1] if _ROMAWI.fullmatch(m[1]) else None


def _huruf_besar(teks: str) -> bool:
    return teks == teks.upper() and any(c.isalpha() for c in teks)


def _judul_bab(sesudah: Iterable[Baris]) -> list[str]:
    """Semua baris berhuruf besar tepat sesudah baris BAB."""
    judul = takewhile(lambda b: not b.salinan and _huruf_besar(b.teks) and not _BAB.fullmatch(b.teks), sesudah)
    return [b.teks for b in judul]


def _judul_pasal_sah(b: Baris) -> bool:
    return (
        not b.salinan
        and len(b.teks) <= _MAKS_JUDUL_PASAL
        and not b.teks.endswith((".", ":", ";"))
        and not any(pola.fullmatch(b.teks) for pola in (_BUTIR, _PASAL, _BAB))
    )


def _urai(baris: list[Baris]) -> list[_Satuan]:
    satuan = [_Satuan("Pembukaan")]
    bab = ""
    i = 0
    while i < len(baris):
        b = baris[i]
        i += 1
        if nomor := _nomor_bab(b):
            judul = _judul_bab(islice(baris, i, None))
            i += len(judul)
            bab = " ".join([f"BAB {nomor}", *judul])
            satuan.append(_Satuan(bab))
        elif _cocok(_PASAL, b):
            header = b.teks
            if i < len(baris) and _judul_pasal_sah(baris[i]):
                header += " " + baris[i].teks
                i += 1
            satuan.append(_Satuan(f"{bab} > {header}" if bab else header, header, b.halaman))
        else:
            satuan[-1].tambah(b)
    return [s for s in satuan if s.butir or s.header]


def potong_peraturan(baris: list[Baris]) -> list[Potongan]:
    penggalan = ((satuan.heading, p) for satuan in _urai(baris) for p in satuan.potong())
    return [Potongan(i, p.teks, heading, p.awal, p.akhir) for i, (heading, p) in enumerate(penggalan)]
