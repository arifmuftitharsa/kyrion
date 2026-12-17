"""Tanggal acuan dari pertanyaan terbaru (F-41 butir 1, K5-f: riwayat tidak dibaca). Fungsi murni.

[ASUMSI] Ungkapan waktu kabur ("tahun ajaran", "T.A. yyyy/yyyy", "angkatan", "semester ganjil/genap/depan/lalu",
"tahun lalu/depan", tahun berdiri sendiri 1990-2100) tidak diterjemahkan menjadi tanggal, karena kalender akademik
tidak tersedia; router bertanya balik. Juga kabur: "<d> <bulan>" tanpa tahun, "bulan lalu/depan", "semester
kemarin", "tahun kemarin". Bukan kabur: tahun dalam "Nomor <x> Tahun <yyyy>" (juga "No"/"No.", titik dua opsional),
tahun bagian tanggal lengkap, nilai "Rp", dan angka yang lebih panjang atau berpemisah ribuan.
[ASUMSI] "kemarin" dan "besok" yang berdiri sendiri tetap hari_ini: selisih satu hari diabaikan.

Prioritas: tidak_sah > ambigu > kabur > eksplisit > hari_ini.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict

# Nama lengkap di urutan pertama tiap entri.
_DAFTAR_BULAN = ("januari jan", "februari feb", "maret mar", "april apr", "mei", "juni jun", "juli jul",
                 "agustus agu agt", "september sep", "oktober okt", "november nov", "desember des")
_BULAN = {nama: nomor for nomor, daftar in enumerate(_DAFTAR_BULAN, start=1) for nama in daftar.split()}
# Nama terpanjang dulu agar "januari" tidak terpotong menjadi "jan".
_NAMA_BULAN = "|".join(sorted(_BULAN, key=len, reverse=True))


def _pola(teks: str) -> re.Pattern[str]:
    return re.compile(teks, re.IGNORECASE)


_TANGGAL = (
    _pola(rf"\b(?P<d>\d{{1,2}})\s+(?P<b>{_NAMA_BULAN})\b\.?\s+(?P<y>\d{{4}})\b"),
    _pola(r"(?<![\d/-])(?P<y>\d{4})-(?P<m>\d{1,2})-(?P<d>\d{1,2})(?![\d/-])"),
    _pola(r"(?<![\d/-])(?P<d>\d{1,2})(?P<p>[/-])(?P<m>\d{1,2})(?P=p)(?P<y>\d{4})(?![\d/-])"),
)
# Dibuang sebelum mencari ungkapan kabur: nama peraturan dan nilai rupiah.
_BUKAN_WAKTU = (
    _pola(r"\b(?:nomor|no(?![a-z])\.?)\s*:?\s*\S+\s+tahun\s*\d{4}\b"),
    _pola(r"\brp\.?\s*\d[\d.,]*"),
)
_KABUR = (
    _pola(r"\btahun\s+ajaran\b"),
    _pola(r"(?<!\w)(?:t\.\s?a\.?|ta)\s*\d{4}\s*/\s*\d{4}\b"),
    _pola(r"\bangkatan\s+\d{4}\b"),
    _pola(r"\bsemester\s+(?:ganjil|genap|depan|lalu|\d{4})\b"),
    _pola(r"\btahun\s+(?:lalu|depan|kemarin)\b"),
    _pola(r"\bbulan\s+(?:lalu|depan)\b"),
    _pola(r"\bsemester\s+kemarin\b"),
    # Tanggal lengkap sudah dibuang lebih dulu, jadi yang tersisa di sini tidak bertahun.
    _pola(rf"\b\d{{1,2}}\s+(?:{_NAMA_BULAN})\b"),
)
_TAHUN_SENDIRI = _pola(r"(?<!\w)(?<!\d[.,])(?:199\d|20\d\d|2100)(?!\w|[.,]\d)")


class HasilTanggal(BaseModel):
    model_config = ConfigDict(frozen=True)

    jenis: Literal["hari_ini", "eksplisit", "ambigu", "tidak_sah", "kabur"]
    tanggal: date | None = None
    temuan: list[str]  # potongan teks yang cocok, untuk log


def format_tanggal(tanggal: date) -> str:
    """Misalnya "1 Maret 2026"; hasilnya dikenali lagi sebagai tanggal eksplisit."""
    return f"{tanggal.day} {_DAFTAR_BULAN[tanggal.month - 1].split()[0].capitalize()} {tanggal.year}"


def _ambil(pola: re.Pattern[str], teks: str) -> tuple[list[re.Match[str]], str]:
    """Kecocokan pola, dan teks dengan bagian itu diganti spasi agar tidak terhitung dua kali."""
    return list(pola.finditer(teks)), pola.sub(" ", teks)


def _ke_tanggal(m: re.Match[str]) -> date | None:
    isi = m.groupdict()
    bulan = _BULAN[isi["b"].lower()] if "b" in isi else int(isi["m"])
    try:
        return date(int(isi["y"]), bulan, int(isi["d"]))
    except ValueError:
        return None


def tentukan_tanggal_acuan(pertanyaan: str, tanggal_hari_ini: date) -> HasilTanggal:
    sisa = pertanyaan
    lengkap: list[tuple[str, date | None]] = []
    for pola in _TANGGAL:
        cocok, sisa = _ambil(pola, sisa)
        lengkap += [(m[0], _ke_tanggal(m)) for m in cocok]

    if tidak_sah := [teks for teks, nilai in lengkap if nilai is None]:
        return HasilTanggal(jenis="tidak_sah", temuan=tidak_sah)
    nilai_unik = {nilai for _, nilai in lengkap}
    if len(nilai_unik) > 1:
        return HasilTanggal(jenis="ambigu", temuan=[teks for teks, _ in lengkap])

    for pola in _BUKAN_WAKTU:
        sisa = pola.sub(" ", sisa)
    kabur: list[str] = []
    for pola in (*_KABUR, _TAHUN_SENDIRI):
        cocok, sisa = _ambil(pola, sisa)
        kabur += [m[0] for m in cocok]

    if kabur:
        return HasilTanggal(jenis="kabur", temuan=kabur)
    if nilai_unik:
        return HasilTanggal(jenis="eksplisit", tanggal=nilai_unik.pop(), temuan=[teks for teks, _ in lengkap])
    return HasilTanggal(jenis="hari_ini", tanggal=tanggal_hari_ini, temuan=[])
