"""Pemotong kalender akademik: dua format entri, tahun dari tahun akademik, blok Tembusan dibuang.

Gaya 2022-2024: baris entri diawali tanggal bertahun ("1 Juli 2023 s/d 6 Agustus 2023 ...").
Jadwal bertabel ditulis ulang oleh `tabel_kalender` ke gaya yang sama, dengan tahun dari label "Bulan - Tahun".
Jalur lama untuk tanggal tanpa tahun di luar tabel (satu baris di kalender 2023/2024): "[Bulan YYYY] d Bulan [d Bulan]
Uraian". Tahunnya dari tahun akademik pada heading semester (Ganjil: bulan >= Juli tahun awal, selain itu tahun
awal + 1); label "Bulan YYYY" di baris itu hanya pemeriksa silang.
Daftar "Hari Libur Nasional" menjadi bagian sendiri, tiap baris satu entri.
Entri tidak pernah dipecah; satuan potong = kelompok entri berurutan dalam satu bagian.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass

from .ekstraksi import Baris
from .log import NAMA_LOGGER, catat
from .potong import Potongan
from .tabel_kalender import BULAN

# shortcut: 1200 karakter tebakan kualitas retrieval; satu entri lebih panjang dari ini tetap utuh, setel setelah evaluasi.
MAKS_KARAKTER = 1200

# Salah ketik di sumber: hanya untuk mengenali bulan; teks sumber tetap dipertahankan di content.
_ALIAS_BULAN = {"Agusutus": "Agustus"}
_NAMA_BULAN = "(" + "|".join([*BULAN, *_ALIAS_BULAN]) + ")"
_SEMESTER = re.compile(r"Semester (Ganjil|Genap|Pendek)(?: \(SP\))? Tahun Akademik ([0-9]{4})/([0-9]{4})")
_LIBUR = re.compile(r"Hari Libur Nasional(?: Tahun Akademik ([0-9]{4}/[0-9]{4}))?", re.IGNORECASE)
_PROGRAM = re.compile(r"[0-9]+\. (Kalender Akademik .+)")
_TEMBUSAN = re.compile(r"Tembusan\s*:")
_LAMPIRAN = re.compile(r"Lampiran\b")
_LABEL = re.compile(_NAMA_BULAN + r" ([0-9]{4})")
_ENTRI_A = re.compile(r"[0-9]{1,2} " + _NAMA_BULAN + r" [0-9]{4}\b")
_ENTRI_B = re.compile(
    r"(?:" + _NAMA_BULAN + r" ([0-9]{4}) )?"  # label bulan-tahun (opsional)
    r"([0-9]{1,2}) " + _NAMA_BULAN + r"(?! [0-9]{4})"  # tanggal mulai tanpa tahun
    r"(?: ([0-9]{1,2}) " + _NAMA_BULAN + r"(?! [0-9]{4}))?"  # tanggal selesai (opsional)
    r" (.+)"
)


def _tahun(bulan: str, awal: int, jenis: str) -> int:
    """Ganjil: Juli-Desember tahun awal, Januari-Juni tahun awal + 1. Genap dan Pendek seluruhnya tahun akhir
    (termasuk yudisium/wisuda Juli-Oktober)."""
    if jenis == "Ganjil" and BULAN.index(_ALIAS_BULAN.get(bulan, bulan)) + 1 >= 7:
        return awal
    return awal + 1


@dataclass
class _Entri:
    teks: str
    pmin: int
    pmax: int
    entri: bool  # True: baris entri sungguhan, boleh disambung baris lanjutan


def _urai(baris: list[Baris]) -> tuple[list[tuple[str, list[_Entri]]], int]:
    """Daftar (heading, entri) dan jumlah label bulan-tahun yang menyimpang dari tahun akademik."""
    bagian: list[tuple[str, list[_Entri]]] = [("Pembukaan", [])]
    program: str | None = None
    awal: int | None = None
    jenis = ""
    tembusan = False
    libur = False
    selisih = 0

    def periksa_label(bulan: str, tahun: int) -> None:
        nonlocal selisih
        if awal is not None and tahun != _tahun(bulan, awal, jenis):
            selisih += 1

    for b in baris:
        t = b.teks
        if b.salinan:  # tiap baris entri tersendiri; isi gambar tidak membuka atau menutup bagian
            bagian[-1][1].append(_Entri(t, b.halaman, b.halaman, False))
            continue
        judul_libur = _LIBUR.fullmatch(t) if awal is not None else None
        if tembusan:
            if not (_SEMESTER.fullmatch(t) or judul_libur or _PROGRAM.match(t) or _LAMPIRAN.match(t)):
                continue
            tembusan = False
        if _TEMBUSAN.match(t):
            tembusan = True
            continue
        if m := _PROGRAM.fullmatch(t):
            program = m.group(1)
            continue
        if m := _SEMESTER.fullmatch(t):
            awal, jenis, libur = int(m.group(2)), m.group(1), False
            bagian.append((f"{program or 'Kalender Akademik'} {m.group(2)}/{m.group(3)} > Semester {m.group(1)}", []))
            continue
        if judul_libur:
            libur = True
            tahun_akademik = judul_libur.group(1) or f"{awal}/{awal + 1}"
            bagian.append((f"Kalender Akademik {tahun_akademik} > Hari Libur Nasional", []))
            continue
        if libur:
            bagian[-1][1].append(_Entri(t, b.halaman, b.halaman, False))
            continue
        if (m := _LABEL.fullmatch(t)) and awal is not None:
            periksa_label(m.group(1), int(m.group(2)))
            continue

        entri = bagian[-1][1]
        if (m := _ENTRI_B.fullmatch(t)) and awal is not None and not _ENTRI_A.match(t):
            if m.group(1):
                periksa_label(m.group(1), int(m.group(2)))
            teks = f"{m.group(3)} {m.group(4)} {_tahun(m.group(4), awal, jenis)}"
            if m.group(5):
                teks += f" s/d {m.group(5)} {m.group(6)} {_tahun(m.group(6), awal, jenis)}"
            entri.append(_Entri(f"{teks} {m.group(7)}", b.halaman, b.halaman, True))
        elif _ENTRI_A.match(t):
            entri.append(_Entri(t, b.halaman, b.halaman, True))
        elif len(bagian) > 1 and entri and entri[-1].entri:
            terakhir = entri[-1]
            terakhir.teks += " " + t
            terakhir.pmax = max(terakhir.pmax, b.halaman)
        else:
            entri.append(_Entri(t, b.halaman, b.halaman, False))
    return bagian, selisih


def potong_kalender(baris: list[Baris]) -> list[Potongan]:
    bagian, selisih = _urai(baris)
    if selisih:
        catat(logging.getLogger(NAMA_LOGGER), "kalender_label_tahun_selisih", tingkat=logging.WARNING, jumlah=selisih)
    hasil: list[Potongan] = []
    for heading, entri in bagian:
        isi: list[str] = []
        panjang, pa, pb = 0, 0, 0

        def tutup() -> None:
            nonlocal isi, panjang, pa, pb
            if isi:
                hasil.append(Potongan(len(hasil), "\n".join(isi), heading, pa, pb))
            isi, panjang, pa, pb = [], 0, 0, 0

        for e in entri:
            if isi and panjang + 1 + len(e.teks) > MAKS_KARAKTER:
                tutup()
            pa = e.pmin if not isi else min(pa, e.pmin)
            pb = e.pmax if not isi else max(pb, e.pmax)
            panjang += len(e.teks) + (1 if isi else 0)
            isi.append(e.teks)
        tutup()
    return hasil
