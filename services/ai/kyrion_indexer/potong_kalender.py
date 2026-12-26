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
from dataclasses import dataclass, field

from .ekstraksi import Baris
from .log import NAMA_LOGGER, catat
from .penggalan import Penggalan, Potongan, kemas
from .tabel_kalender import BULAN

# Dipakai pada evaluasi 60 pertanyaan (docs/evaluasi). Satu entri yang lebih panjang dari ini tetap utuh.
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
_ENTRI_BERTAHUN = re.compile(r"[0-9]{1,2} " + _NAMA_BULAN + r" [0-9]{4}\b")
_ENTRI_TANPA_TAHUN = re.compile(
    r"(?:" + _NAMA_BULAN + r" ([0-9]{4}) )?"  # label bulan-tahun (opsional)
    r"([0-9]{1,2}) " + _NAMA_BULAN + r"(?! [0-9]{4})"  # tanggal mulai tanpa tahun
    r"(?: ([0-9]{1,2}) " + _NAMA_BULAN + r"(?! [0-9]{4}))?"  # tanggal selesai (opsional)
    r" (.+)"
)


@dataclass(frozen=True, slots=True)
class _TahunAkademik:
    awal: int
    jenis: str  # Ganjil, Genap, atau Pendek

    def tahun(self, bulan: str) -> int:
        """Ganjil: Juli-Desember tahun awal, Januari-Juni tahun awal + 1. Genap dan Pendek seluruhnya tahun akhir
        (termasuk yudisium/wisuda Juli-Oktober)."""
        if self.jenis == "Ganjil" and BULAN.index(_ALIAS_BULAN.get(bulan, bulan)) + 1 >= 7:
            return self.awal
        return self.awal + 1


@dataclass
class _Entri:
    teks: str
    awal: int  # halaman pertama
    akhir: int  # halaman terakhir
    bertanggal: bool = False  # hanya entri bertanggal yang boleh disambung baris lanjutan


@dataclass
class _Bagian:
    heading: str
    tahun: _TahunAkademik | None = None  # None: tiap baris satu entri (pembukaan dan hari libur)
    entri: list[_Entri] = field(default_factory=list)


class _Pengurai:
    """Membaca baris berurutan; mengingat program, tahun akademik, dan blok Tembusan yang sedang dilewati."""

    def __init__(self) -> None:
        self.bagian = [_Bagian("Pembukaan")]
        self.selisih = 0  # label bulan-tahun yang menyimpang dari tahun akademik
        self._program = "Kalender Akademik"
        self._tahun: _TahunAkademik | None = None
        self._tembusan = False

    def baca(self, b: Baris) -> None:
        if b.salinan:  # isi gambar tidak membuka atau menutup bagian
            self._tambah(b, b.teks)
        elif self._buka_bagian(b.teks):
            self._tembusan = False
        elif not self._di_tembusan(b.teks):
            self._baca_entri(b)

    def _tambah(self, b: Baris, teks: str, bertanggal: bool = False) -> None:
        self.bagian[-1].entri.append(_Entri(teks, b.halaman, b.halaman, bertanggal))

    def _buka_bagian(self, t: str) -> bool:
        if m := _PROGRAM.fullmatch(t):
            self._program = m[1]
        elif m := _SEMESTER.fullmatch(t):
            jenis, awal, akhir = m.groups()
            self._tahun = _TahunAkademik(int(awal), jenis)
            self.bagian.append(_Bagian(f"{self._program} {awal}/{akhir} > Semester {jenis}", self._tahun))
        elif self._tahun and (m := _LIBUR.fullmatch(t)):
            tahun = m[1] or f"{self._tahun.awal}/{self._tahun.awal + 1}"
            self.bagian.append(_Bagian(f"Kalender Akademik {tahun} > Hari Libur Nasional"))
        else:
            return False
        return True

    def _di_tembusan(self, t: str) -> bool:
        """Blok Tembusan berakhir di lampiran atau bagian baru."""
        if _TEMBUSAN.match(t):
            self._tembusan = True
        elif _LAMPIRAN.match(t):
            self._tembusan = False
        return self._tembusan

    def _baca_entri(self, b: Baris) -> None:
        tahun, entri = self.bagian[-1].tahun, self.bagian[-1].entri
        if tahun is None:
            self._tambah(b, b.teks)
        elif m := _LABEL.fullmatch(b.teks):
            self._periksa_label(tahun, m[1], m[2])
        elif teks := self._teks_bertahun(tahun, b.teks):
            self._tambah(b, teks, bertanggal=True)
        elif entri and entri[-1].bertanggal:
            entri[-1].teks += " " + b.teks
            entri[-1].akhir = b.halaman
        else:
            self._tambah(b, b.teks)

    def _teks_bertahun(self, tahun: _TahunAkademik, t: str) -> str | None:
        """Entri dengan tanggal bertahun, atau None bila barisnya bukan entri."""
        if _ENTRI_BERTAHUN.match(t):
            return t
        m = _ENTRI_TANPA_TAHUN.fullmatch(t)
        if m is None:
            return None
        bulan_label, tahun_label, hari, bulan, hari_akhir, bulan_akhir, uraian = m.groups()
        if bulan_label:
            self._periksa_label(tahun, bulan_label, tahun_label)
        tanggal = f"{hari} {bulan} {tahun.tahun(bulan)}"
        if hari_akhir:
            tanggal += f" s/d {hari_akhir} {bulan_akhir} {tahun.tahun(bulan_akhir)}"
        return f"{tanggal} {uraian}"

    def _periksa_label(self, tahun: _TahunAkademik, bulan: str, tahun_label: str) -> None:
        self.selisih += int(tahun_label) != tahun.tahun(bulan)


def potong_kalender(baris: list[Baris]) -> list[Potongan]:
    pengurai = _Pengurai()
    for b in baris:
        pengurai.baca(b)
    if pengurai.selisih:
        logger = logging.getLogger(NAMA_LOGGER)
        catat(logger, "kalender_label_tahun_selisih", tingkat=logging.WARNING, jumlah=pengurai.selisih)
    penggalan = (
        (bagian.heading, p)
        for bagian in pengurai.bagian
        for p in kemas((Penggalan(e.teks, e.awal, e.akhir) for e in bagian.entri), MAKS_KARAKTER)
    )
    return [Potongan(i, p.teks, heading, p.awal, p.akhir) for i, (heading, p) in enumerate(penggalan)]
