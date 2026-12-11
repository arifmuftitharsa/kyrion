"""Ekstraksi teks PDF per halaman dengan pdfplumber (MIT).

Urutan baca geometris: footer jatuh di akhir halaman. Teks tiap baris dinormalisasi dan baris kosong
dibuang; pembuangan footer dan segmentasi dilakukan pemotong. Halaman fisik = indeks PDF + 1
(untuk dokumen peraturan sama dengan nomor cetak "Halaman X dari Y").
"""

from __future__ import annotations

import io
from dataclasses import dataclass

import pdfplumber

from .normalisasi import normalisasi

# shortcut: ambang 50 karakter tebakan; halaman bergambar dengan teks lebih sedikit dianggap hampir tanpa teks.
MIN_KARAKTER_HALAMAN = 50


class EkstraksiGagal(Exception):
    """`kode` adalah kode pendek untuk failure_reason; pesan tidak memuat isi berkas atau galat mentah."""

    def __init__(self, kode: str) -> None:
        super().__init__(kode)
        self.kode = kode


@dataclass(frozen=True, slots=True)
class Baris:
    halaman: int
    teks: str


@dataclass(frozen=True, slots=True)
class Dokumen:
    baris: tuple[Baris, ...]
    jumlah_halaman: int
    # Halaman yang berisi gambar tetapi hampir tanpa teks (mis. tabel berupa gambar); tidak terindeks, tidak menggagalkan.
    halaman_minim_teks: tuple[int, ...]


def ekstrak(berkas: bytes) -> Dokumen:
    """Melempar EkstraksiGagal('ekstraksi-gagal') untuk PDF rusak dan ('ekstraksi-kosong') bila tanpa teks."""
    baris: list[Baris] = []
    minim: list[int] = []
    try:
        with pdfplumber.open(io.BytesIO(berkas)) as pdf:
            jumlah = len(pdf.pages)
            for nomor, halaman in enumerate(pdf.pages, start=1):
                teks = [b for b in normalisasi(halaman.extract_text() or "").split("\n") if b]
                baris.extend(Baris(nomor, b) for b in teks)
                if halaman.images and sum(map(len, teks)) < MIN_KARAKTER_HALAMAN:
                    minim.append(nomor)
    except Exception:  # noqa: BLE001 - parser pihak ketiga bisa melempar apa saja; hanya kode tetap yang keluar
        raise EkstraksiGagal("ekstraksi-gagal") from None
    if not baris:
        raise EkstraksiGagal("ekstraksi-kosong")
    return Dokumen(tuple(baris), jumlah, tuple(minim))
