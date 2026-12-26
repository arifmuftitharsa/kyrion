"""Memuat dan memvalidasi soal evaluasi (PROTOKOL bagian 4). Menolak seluruh set bila satu soal tidak valid."""

from __future__ import annotations

import datetime as dt
import hashlib
import re
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import yaml

from kyrion_asisten.router import _MINTA_ISI, _PERTANYAAN_VERSI

BERKAS_TEMPLAT = "TEMPLAT.yaml"
STATUS_PER_KATEGORI = {
    "isi": "JAWABAN",
    "tanggal": "JAWABAN",
    "antarversi": "TOLAK",
    "luar_cakupan": "TOLAK",
    "ambigu": "TANYA_BALIK",
}
# Jumlah soal dan jumlah held-out per kategori (PROTOKOL bagian 3).
KOMPOSISI = {"isi": (20, 4), "tanggal": (10, 2), "antarversi": (8, 2), "luar_cakupan": (12, 2), "ambigu": (10, 2)}
PERTANYAAN_MAKS = 1000  # batas PermintaanTanya.pertanyaan
_TEKS_WAJIB = ("id", "kategori", "pertanyaan", "status_diharapkan", "ditulis_oleh", "diverifikasi_oleh")
_BIDANG = frozenset(_TEKS_WAJIB) | {
    "tanggal_acuan",
    "regulasi_diharapkan",
    "versi_diharapkan",
    "halaman_diharapkan",
    "butir_wajib",
    "kunci_jawaban",
    "heldout",
}


class SoalTidakValid(Exception):
    """Pesan menyebut berkas, id, dan bidang yang salah."""


@dataclass(frozen=True)
class Soal:
    id: str
    kategori: str
    pertanyaan: str
    tanggal_acuan: dt.date | None
    status_diharapkan: str
    regulasi_diharapkan: str | None
    versi_diharapkan: str | None
    halaman_diharapkan: tuple[int, ...]
    butir_wajib: tuple[str, ...]
    heldout: bool


def _teks(isi: dict, bidang: str, asal: str) -> str:
    nilai = isi.get(bidang)
    if not isinstance(nilai, str) or not nilai.strip():
        raise SoalTidakValid(f"{asal}: {bidang} wajib berupa teks tidak kosong")
    return nilai.strip()


def _daftar(isi: dict, bidang: str, asal: str, sah) -> tuple:
    nilai = isi.get(bidang)
    if not isinstance(nilai, list) or not nilai or not all(sah(n) for n in nilai):
        raise SoalTidakValid(f"{asal}: {bidang} wajib berupa daftar yang sah dan tidak kosong")
    return tuple(nilai)


def _tanggal(isi: dict, asal: str) -> dt.date | None:
    nilai = isi.get("tanggal_acuan")
    if nilai is None or type(nilai) is dt.date:
        return nilai
    try:
        return dt.date.fromisoformat(nilai)
    except (TypeError, ValueError):
        raise SoalTidakValid(f"{asal}: tanggal_acuan harus YYYY-MM-DD") from None


def _soal(isi: object, berkas: str) -> Soal:
    if not isinstance(isi, dict):
        raise SoalTidakValid(f"{berkas}: setiap soal harus berupa pemetaan")
    asal = f"{berkas} {isi.get('id', '(tanpa id)')}"
    if asing := sorted(map(str, set(isi) - _BIDANG)):
        raise SoalTidakValid(f"{asal}: bidang tidak dikenal: {', '.join(asing)}")
    teks = {b: _teks(isi, b, asal) for b in _TEKS_WAJIB}
    kategori, status = teks["kategori"], teks["status_diharapkan"]
    if kategori not in STATUS_PER_KATEGORI:
        raise SoalTidakValid(f"{asal}: kategori tidak dikenal: {kategori}")
    if status != STATUS_PER_KATEGORI[kategori]:
        raise SoalTidakValid(f"{asal}: status_diharapkan untuk {kategori} harus {STATUS_PER_KATEGORI[kategori]}")
    if len(teks["pertanyaan"]) > PERTANYAAN_MAKS:
        raise SoalTidakValid(f"{asal}: pertanyaan lebih dari {PERTANYAAN_MAKS} karakter")
    if not isinstance(isi.get("heldout"), bool):
        raise SoalTidakValid(f"{asal}: heldout wajib true atau false")
    tanggal = _tanggal(isi, asal)
    if kategori == "tanggal" and tanggal is None:
        raise SoalTidakValid(f"{asal}: tanggal_acuan wajib untuk kategori tanggal")
    regulasi, versi, halaman, butir = None, None, (), ()
    if status == "JAWABAN":
        regulasi = _teks(isi, "regulasi_diharapkan", asal)
        versi = _teks(isi, "versi_diharapkan", asal)
        halaman = _daftar(isi, "halaman_diharapkan", asal, lambda n: type(n) is int and n >= 1)
        butir = _daftar(isi, "butir_wajib", asal, lambda n: isinstance(n, str) and bool(n.strip()))
        _teks(isi, "kunci_jawaban", asal)  # wajib ada untuk penilai manusia; tidak dipakai runner
    return Soal(
        teks["id"], kategori, teks["pertanyaan"], tanggal, status, regulasi, versi, halaman, butir, isi["heldout"]
    )


def _baca(berkas: Path) -> tuple[list, str]:
    """Isi YAML dan sha256 isi berkas dengan CRLF diganti LF."""
    mentah = berkas.read_bytes().replace(b"\r\n", b"\n")
    try:
        isi = yaml.safe_load(mentah.decode("utf-8"))
    except (yaml.YAMLError, ValueError):  # ValueError: bukan UTF-8 atau tanggal mustahil
        raise SoalTidakValid(f"{berkas.name}: YAML tidak terbaca") from None
    if not isinstance(isi, list):
        raise SoalTidakValid(f"{berkas.name}: isi harus berupa daftar soal")
    return isi, hashlib.sha256(mentah).hexdigest()


def muat_soal(direktori: Path) -> tuple[list[Soal], dict[str, str]]:
    """Semua *.yaml kecuali templat, urut nama berkas: (soal, sha256 per berkas)."""
    soal: list[Soal] = []
    hash_soal: dict[str, str] = {}
    for berkas in sorted(direktori.glob("*.yaml")):
        if berkas.name == BERKAS_TEMPLAT:
            continue
        isi, hash_soal[berkas.name] = _baca(berkas)
        soal += [_soal(s, berkas.name) for s in isi]
    if not soal:
        raise SoalTidakValid(f"tidak ada soal di {direktori}")
    ids = [s.id for s in soal]
    if ganda := sorted({i for i in ids if ids.count(i) > 1}):
        raise SoalTidakValid(f"id ganda: {', '.join(ganda)}")
    return soal, hash_soal


def pelanggaran(soal: Sequence[Soal]) -> list[str]:
    """Aturan PROTOKOL bagian 3 yang bisa diperiksa dari teks soal. Pembaca tanggal asisten sengaja tidak dipakai di
    sini, supaya soal yang salah dibacanya tidak tersaring sebelum evaluasi."""
    hasil = []
    for kategori, (jumlah, heldout) in KOMPOSISI.items():
        milik = [s for s in soal if s.kategori == kategori]
        if len(milik) != jumlah:
            hasil.append(f"{kategori} {len(milik)}, seharusnya {jumlah}")
        if (n := sum(s.heldout for s in milik)) != heldout:
            hasil.append(f"held-out {kategori} {n}, seharusnya {heldout}")
    for s in soal:
        angka = {int(a) for a in re.findall(r"\d+", s.pertanyaan)}
        if s.kategori == "tanggal" and not {s.tanggal_acuan.day, s.tanggal_acuan.year} <= angka:
            hasil.append(f"{s.id}: tanggal lengkapnya tidak tertulis di pertanyaan")
        if s.kategori == "antarversi" and re.search(r"\b20\d\d\b", s.pertanyaan):
            hasil.append(f"{s.id}: soal antarversi tidak menyebut tahun")
        # Asisten boleh menjawabnya dengan sitasi versi saja, dan sitasi itu tidak punya halaman untuk dinilai.
        if (
            s.status_diharapkan == "JAWABAN"
            and _PERTANYAAN_VERSI.search(s.pertanyaan)
            and not _MINTA_ISI.search(s.pertanyaan)
        ):
            hasil.append(f"{s.id}: hanya menanyakan versi, tidak bisa dinilai halamannya")
    return hasil
