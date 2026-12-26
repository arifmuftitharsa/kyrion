"""Pemotong dokumen peraturan: BAB, Pasal, butir (ayat).

Footer "Halaman X dari Y" sudah dibuang dispatcher (potong.py) sehingga butir yang terpotong footer tersambung;
halaman tiap baris tetap tercatat, jadi rentang halaman potongan mencakup halaman yang disambung.
Satuan potong = satu Pasal; Pasal yang melebihi MAKS_KARAKTER dipecah di batas butir, lalu kalimat,
lalu jendela keras. Tiap potongan diawali "Pasal N Judul" agar berdiri sendiri.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .ekstraksi import Baris
from .potong import Potongan

# Sekitar 450 token. Dipakai pada evaluasi 60 pertanyaan (docs/evaluasi).
MAKS_KARAKTER = 1800

_BAB = re.compile(r"BAB ([0-9]+|[IVXLCDM]+)")
_PASAL = re.compile(r"Pasal ([0-9]+)")
_BUTIR = re.compile(r"(?:([0-9]+)\.|\(([0-9]+)\))\s+.*")
_SUB = re.compile(r"[a-z]\.\s.*")
_ROMAWI = re.compile(r"M{0,3}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})")
_KALIMAT = re.compile(r"(?<=[.;])\s+")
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


def _romawi(n: int) -> str:
    keluaran = ""
    for nilai, simbol in _ANGKA_ROMAWI:
        while n >= nilai:
            keluaran += simbol
            n -= nilai
    return keluaran


def _nomor_bab(token: str) -> str | None:
    """Nomor BAB sebagai angka Romawi; Arab (2022) dan Romawi (2025) menghasilkan teks yang sama."""
    if token.isdigit():
        return _romawi(int(token)) if 1 <= int(token) <= 3999 else None
    return token if _ROMAWI.fullmatch(token) else None


@dataclass
class _Butir:
    baris: list[str]
    pmin: int
    pmax: int
    salinan: bool = False  # satu baris salinan gambar: tidak pernah disambung

    def lanjut(self, teks: str, halaman: int, gabung: bool) -> None:
        # Sub-butir "a." tetap satu baris sendiri; baris lanjutan kalimat disambung dengan spasi.
        if gabung and not _SUB.fullmatch(teks):
            self.baris[-1] += " " + teks
        else:
            self.baris.append(teks)
        self.pmin, self.pmax = min(self.pmin, halaman), max(self.pmax, halaman)


@dataclass
class _Satuan:
    heading: str
    header: str | None  # "Pasal 3 Kurikulum"; None untuk pembukaan dan teks di luar Pasal
    halaman_header: int = 0
    butir: list[_Butir] = field(default_factory=list)

    @property
    def gabung(self) -> bool:
        return self.header is not None


def _huruf_besar(teks: str) -> bool:
    return teks == teks.upper() and any(c.isalpha() for c in teks)


def _judul_pasal_sah(teks: str) -> bool:
    return (
        len(teks) <= _MAKS_JUDUL_PASAL
        and not teks.endswith((".", ":", ";"))
        and not _BUTIR.fullmatch(teks)
        and not _PASAL.fullmatch(teks)
        and not _BAB.fullmatch(teks)
    )


def _urai(baris: list[Baris]) -> list[_Satuan]:
    daftar: list[_Satuan] = []
    bab: str | None = None
    saat_ini = _Satuan("Pembukaan", None)
    terakhir = 0  # nomor butir terakhir; butir baru hanya bila nomornya terakhir + 1
    i = 0
    while i < len(baris):
        b = baris[i]
        if b.salinan:
            saat_ini.butir.append(_Butir([b.teks], b.halaman, b.halaman, True))
            i += 1
            continue
        m_bab = _BAB.fullmatch(b.teks)
        nomor = _nomor_bab(m_bab.group(1)) if m_bab else None
        if nomor:
            judul = []
            i += 1
            while (
                i < len(baris)
                and not baris[i].salinan
                and _huruf_besar(baris[i].teks)
                and not _BAB.fullmatch(baris[i].teks)
            ):
                judul.append(baris[i].teks)
                i += 1
            daftar.append(saat_ini)
            bab = " ".join([f"BAB {nomor}", *judul])
            saat_ini, terakhir = _Satuan(bab, None), 0
            continue
        m_pasal = _PASAL.fullmatch(b.teks)
        if m_pasal:
            judul_pasal = ""
            if i + 1 < len(baris) and not baris[i + 1].salinan and _judul_pasal_sah(baris[i + 1].teks):
                judul_pasal = baris[i + 1].teks
                i += 1
            header = f"Pasal {m_pasal.group(1)} {judul_pasal}".strip()
            daftar.append(saat_ini)
            saat_ini, terakhir = _Satuan(f"{bab} > {header}" if bab else header, header, b.halaman), 0
            i += 1
            continue

        m_butir = _BUTIR.fullmatch(b.teks)
        nomor_butir = int(m_butir.group(1) or m_butir.group(2)) if m_butir else None
        if nomor_butir == terakhir + 1:
            terakhir = nomor_butir
            saat_ini.butir.append(_Butir([b.teks], b.halaman, b.halaman))
        elif saat_ini.butir and saat_ini.gabung and not saat_ini.butir[-1].salinan:
            saat_ini.butir[-1].lanjut(b.teks, b.halaman, True)
        else:
            # Awal Pasal tanpa nomor, atau teks di luar Pasal (satu baris satu butir).
            saat_ini.butir.append(_Butir([b.teks], b.halaman, b.halaman))
        i += 1
    daftar.append(saat_ini)
    return [s for s in daftar if s.butir or s.header]


def _pecah_butir(teks: str, anggaran: int) -> list[str]:
    """Butir yang melebihi anggaran: pecah di batas kalimat, lalu jendela keras (di spasi bila ada)."""
    if len(teks) <= anggaran:
        return [teks]
    bagian: list[str] = []
    sedang = ""
    for kalimat in _KALIMAT.split(teks):
        while len(kalimat) > anggaran:
            potong = kalimat.rfind(" ", 0, anggaran + 1)
            potong = potong if potong > 0 else anggaran
            if sedang:
                bagian.append(sedang)
                sedang = ""
            bagian.append(kalimat[:potong])
            kalimat = kalimat[potong:].lstrip()
        if sedang and len(sedang) + 1 + len(kalimat) <= anggaran:
            sedang += " " + kalimat
        else:
            if sedang:
                bagian.append(sedang)
            sedang = kalimat
    if sedang:
        bagian.append(sedang)
    return [b for b in bagian if b]


def _potong_satuan(s: _Satuan) -> list[tuple[str, int, int]]:
    """Daftar (content, page_start, page_end) untuk satu satuan."""
    awal = [s.header] if s.header else []
    penuh = "\n".join([*awal, *("\n".join(b.baris) for b in s.butir)])
    semua_min = min([b.pmin for b in s.butir] + ([s.halaman_header] if s.header else []))
    semua_max = max([b.pmax for b in s.butir] + ([s.halaman_header] if s.header else []))
    if len(penuh) <= MAKS_KARAKTER:
        return [(penuh, semua_min, semua_max)]

    anggaran = MAKS_KARAKTER - (len(s.header) + 1 if s.header else 0)
    hasil: list[tuple[str, int, int]] = []
    isi: list[str] = []
    panjang, pa, pb = 0, 0, 0

    def tutup() -> None:
        nonlocal isi, panjang, pa, pb
        if isi:
            hasil.append(("\n".join([*awal, *isi]), pa, pb))
        isi, panjang, pa, pb = [], 0, 0, 0

    for butir in s.butir:
        # Bagian dari butir yang dipecah mewarisi seluruh rentang halaman butirnya.
        for teks in _pecah_butir("\n".join(butir.baris), anggaran):
            tambahan = len(teks) + (1 if isi else 0)
            if isi and panjang + tambahan > anggaran:
                tutup()
                tambahan = len(teks)
            pa = butir.pmin if not isi else min(pa, butir.pmin)
            pb = butir.pmax if not isi else max(pb, butir.pmax)
            isi.append(teks)
            panjang += tambahan
    tutup()
    if s.header:  # potongan pertama memuat halaman Pasal itu sendiri
        c, a, b = hasil[0]
        hasil[0] = (c, min(a, s.halaman_header), b)
    return hasil


def potong_peraturan(baris: list[Baris]) -> list[Potongan]:
    hasil: list[Potongan] = []
    for satuan in _urai(baris):
        for content, awal, akhir in _potong_satuan(satuan):
            hasil.append(Potongan(len(hasil), content, satuan.heading, awal, akhir))
    return hasil
