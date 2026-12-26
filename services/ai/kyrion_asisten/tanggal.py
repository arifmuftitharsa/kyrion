"""Tanggal acuan dari pertanyaan terbaru (F-41 butir 1); riwayat percakapan tidak dibaca. Fungsi murni.

Prioritas: tidak_sah > ambigu atau eksplisit (tanggal lengkap) > kabur > ambigu (periode) > hari_ini.
- Periode ("2023/2024", "Agustus 2025", "semester genap 2025", "2024") yang sudah lewat selalu ambigu: bisa berarti
  aturan waktu itu, bisa juga cerita tentang diri sendiri ("lulus SMA tahun 2024"). Pilihannya hari ini atau hari
  terakhir periode itu. Tahun akademik dan semester genap dianggap berakhir 31 Juli. Periode yang belum lewat
  memakai hari ini.
- Kabur, sehingga router meminta tanggal lengkap: waktu lampau tanpa tahun ("semester lalu", "waktu saya baru masuk")
  dan tahun yang terlalu jauh ke depan.
- Bukan petunjuk waktu: "angkatan 2023", lama waktu ("2 tahun sebelumnya"), tahun dalam "Nomor <x> Tahun <yyyy>",
  nilai "Rp", angka di luar 2015-2099, angka yang lebih panjang atau berpemisah ribuan. Waktu tanpa tahun yang bukan
  lampau ("semester ganjil", "semester depan", "25 Desember") tetap hari_ini, begitu juga "kemarin" dan
  "besok".
"""

from __future__ import annotations

import re
from calendar import monthrange
from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict

# Nama lengkap di urutan pertama tiap entri.
_DAFTAR_BULAN = (
    "januari jan",
    "februari feb",
    "maret mar",
    "april apr",
    "mei",
    "juni jun",
    "juli jul",
    "agustus agu agt",
    "september sep",
    "oktober okt",
    "november nov",
    "desember des",
)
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
# Dibuang sebelum mencari periode: nama peraturan, nilai rupiah, angkatan mahasiswa, dan lama waktu.
_BUKAN_WAKTU = (
    _pola(r"\b(?:nomor|no(?![a-z])\.?)\s*:?\s*\S+\s+tahun\s*\d{4}\b"),
    _pola(r"\brp\.?\s*\d[\d.,]*"),
    _pola(r"\b(?:angkatan|maba|masuk)\s+(?:tahun\s+)?\d{4}(?:\s*/\s*\d{4})?\b"),
    _pola(r"\b(?:berapa|\d{1,2}|satu|dua|tiga)\s+(?:tahun|semester|bulan)\s+sebelumnya\b"),
)
_LAMPAU = (
    _pola(
        r"\b(?:tahun|semester|bulan)(?:\s+(?:ajaran|akademik|ganjil|genap))?"
        r"\s+(?:(?:yang|yg)\s+)?(?:lalu|kemarin|sebelumnya)\b"
    ),
    # Masa masuk kuliah penanya: tahunnya hanya dia yang tahu.
    _pola(
        r"\b(?:waktu|saat|ketika|pas)\s+(?:saya|aku|gue|gua|gw|kami|kita)\s+(?:(?:dulu|masih|baru|jadi)\s+)*"
        r"(?:masuk(?!\s+(?:semester|tahun))|maba|mahasiswa\s+baru)\b"
    ),
)
_AKHIR_TAHUN_AKADEMIK = (7, 31)
_THN = r"20(?:1[5-9]|[2-9]\d)"
# Yang lebih khusus dulu; bagian yang cocok dibuang agar tahunnya tidak terbaca lagi.
_PERIODE = (
    _pola(rf"(?<![\d/]){_THN}\s*/\s*(?P<akademik>{_THN})(?![\d/])"),
    _pola(rf"\b(?P<b>{_NAMA_BULAN})\b\.?\s+(?:tahun\s+)?(?P<y>{_THN})\b"),
    _pola(rf"\bsemester\s+genap\s+(?:tahun\s+)?(?P<akademik>{_THN})\b"),
    _pola(rf"(?<!\w)(?<!\d[.,])(?P<y>{_THN})(?!\w|[.,]\d)"),
)


class HasilTanggal(BaseModel):
    model_config = ConfigDict(frozen=True)

    jenis: Literal["hari_ini", "eksplisit", "ambigu", "tidak_sah", "kabur"]
    tanggal: date | None = None
    temuan: list[str]  # potongan teks yang cocok, untuk log
    pilihan: dict[date, str] = {}  # hanya untuk ambigu: tanggal dan labelnya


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


def _akhir_periode(m: re.Match[str]) -> date:
    isi = m.groupdict()
    if "akademik" in isi:
        return date(int(isi["akademik"]), *_AKHIR_TAHUN_AKADEMIK)
    tahun = int(isi["y"])
    bulan = _BULAN[isi["b"].lower()] if "b" in isi else 12
    return date(tahun, bulan, monthrange(tahun, bulan)[1])


def _periode(teks: str) -> list[tuple[str, date]]:
    hasil: list[tuple[str, date]] = []
    for pola in _PERIODE:
        cocok, teks = _ambil(pola, teks)
        hasil += [(" ".join(m[0].split()), _akhir_periode(m)) for m in cocok]
    return hasil


def tentukan_tanggal_acuan(pertanyaan: str, tanggal_hari_ini: date) -> HasilTanggal:
    sisa = pertanyaan
    lengkap: list[tuple[str, date | None]] = []
    for pola in _TANGGAL:
        cocok, sisa = _ambil(pola, sisa)
        lengkap += [(m[0], _ke_tanggal(m)) for m in cocok]
    return _dari_tanggal_lengkap(lengkap) if lengkap else _dari_periode(sisa, tanggal_hari_ini)


def _dari_tanggal_lengkap(lengkap: list[tuple[str, date | None]]) -> HasilTanggal:
    if tidak_sah := [teks for teks, nilai in lengkap if nilai is None]:
        return HasilTanggal(jenis="tidak_sah", temuan=tidak_sah)
    temuan = [teks for teks, _ in lengkap]
    pilihan = {nilai: format_tanggal(nilai) for _, nilai in lengkap}
    if len(pilihan) > 1:
        return HasilTanggal(jenis="ambigu", temuan=temuan, pilihan=pilihan)
    return HasilTanggal(jenis="eksplisit", tanggal=lengkap[0][1], temuan=temuan)


def _dari_periode(sisa: str, tanggal_hari_ini: date) -> HasilTanggal:
    for pola in _BUKAN_WAKTU:
        sisa = pola.sub(" ", sisa)
    periode = _periode(sisa)
    kabur = [m[0] for pola in _LAMPAU for m in pola.finditer(sisa)]
    kabur += [teks for teks, akhir in periode if akhir.year > tanggal_hari_ini.year + 1]
    if kabur:
        return HasilTanggal(jenis="kabur", temuan=kabur)
    if lewat := [(teks, akhir) for teks, akhir in periode if akhir < tanggal_hari_ini]:
        pilihan = {tanggal_hari_ini: f"Hari ini ({format_tanggal(tanggal_hari_ini)})"}
        pilihan |= {akhir: f"Akhir {teks} ({format_tanggal(akhir)})" for teks, akhir in lewat}
        return HasilTanggal(jenis="ambigu", temuan=[teks for teks, _ in lewat], pilihan=pilihan)
    return HasilTanggal(jenis="hari_ini", tanggal=tanggal_hari_ini, temuan=[])
