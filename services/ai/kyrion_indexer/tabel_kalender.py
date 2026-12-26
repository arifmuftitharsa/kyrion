"""Membaca tabel jadwal kalender akademik (gaya 2024/2025 ke atas) dari selnya, bukan dari urutan teks.

Kolom: "Bulan - Tahun" | Awal | Akhir | Kegiatan. Urutan teks PDF mengacak label bulan dan kegiatan dua baris, jadi tiap
baris tabel ditulis ulang menjadi satu baris teks: tanggal lengkap dengan tahun, lalu kegiatan.
"""

from __future__ import annotations

import re

from .normalisasi import normalisasi

PENANDA_TABEL = "Bulan - Tahun"
BULAN = (
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
)

_NAMA_BULAN = "(" + "|".join(BULAN) + ")"
_LABEL = re.compile(_NAMA_BULAN + r" ([0-9]{4})")
_TANGGAL = re.compile(r"([0-9]{1,2}) " + _NAMA_BULAN + r"(?: ([0-9]{4}))?(\*?)")


class PembacaKalender:
    """Satu objek per dokumen: label "Bulan - Tahun" bisa kosong di halaman lanjutan, jadi yang terakhir diingat."""

    def __init__(self) -> None:
        self._label: tuple[int, int] | None = None  # (indeks bulan, tahun)

    def baris(self, halaman) -> list[tuple[float, str]]:
        """(posisi atas, teks) urut dari atas: teks di luar tabel apa adanya, tiap baris tabel menjadi satu baris."""
        tabel = _tabel_terluar(halaman)
        luar = halaman
        for t in tabel:
            luar = luar.outside_bbox(t.bbox, strict=False)
        hasil = [(b["top"], b["text"]) for b in luar.extract_text_lines(return_chars=False)]
        for t in tabel:
            isi = [_rapikan(sel) for sel in t.extract()]
            jadwal = not any("Keterangan" in sel for sel in isi)  # tabel hari libur berkolom "Keterangan"
            for kotak, sel in zip(t.rows, isi, strict=True):
                if teks := self.tulis(sel) if jadwal else " ".join(sel):
                    hasil.append((kotak.bbox[1], teks))
        return sorted(hasil, key=lambda b: b[0])

    def tulis(self, sel: list[str]) -> str:
        """Satu baris jadwal dari sel yang tidak kosong; "" untuk judul kolom dan baris pemisah."""
        if sel and (m := _LABEL.fullmatch(sel[0].removeprefix(PENANDA_TABEL).strip())):
            self._label = BULAN.index(m.group(1)), int(m.group(2))
        if not sel or sel[0].startswith(PENANDA_TABEL) or sel == ["Awal", "Akhir"]:
            return ""
        tanggal = [m for s in sel if (m := _TANGGAL.fullmatch(s))]
        kegiatan = [s for s in sel if not _TANGGAL.fullmatch(s) and not _LABEL.fullmatch(s)]
        return " ".join(filter(None, [self._rentang(tanggal), *kegiatan]))

    def _rentang(self, tanggal: list[re.Match[str]]) -> str:
        """Tahun yang tertulis dipakai apa adanya. Selain itu mengikuti label (atau tanggal awal), dan naik satu bila
        bulannya lebih kecil: label November 2026 dengan "7 Januari" berarti 2027."""
        acuan, hasil = self._label, []
        for m in tanggal:
            hari, nama, tahun, bintang = m.groups()
            bulan = BULAN.index(nama)
            if tahun is None and acuan is None:
                return " s/d ".join(m.group() for m in tanggal)  # lebih baik tanpa tahun daripada tahun tebakan
            acuan = bulan, int(tahun) if tahun else acuan[1] + (bulan < acuan[0])
            hasil.append(f"{hari} {nama} {acuan[1]}{bintang}")
        return " s/d ".join(hasil)


def _tabel_terluar(halaman) -> list:
    """Tabel tanpa tabel lain yang membungkusnya; pdfplumber kadang membaca isi satu sel sebagai tabel kecil."""
    tabel = halaman.find_tables()
    return [t for t in tabel if not any(u is not t and _di_dalam(t.bbox, u.bbox) for u in tabel)]


def _di_dalam(a: tuple[float, ...], b: tuple[float, ...]) -> bool:
    return a[0] >= b[0] and a[1] >= b[1] and a[2] <= b[2] and a[3] <= b[3]


def _rapikan(sel: list[str | None]) -> list[str]:
    return [t for s in sel if (t := " ".join(normalisasi(s or "").split()))]
