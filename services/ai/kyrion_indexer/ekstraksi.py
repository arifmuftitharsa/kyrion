"""Ekstraksi teks PDF per halaman dengan pdfplumber (MIT).

Urutan baca geometris: footer jatuh di akhir halaman. Teks tiap baris dinormalisasi dan baris kosong
dibuang; pembuangan footer dan segmentasi dilakukan pemotong. Halaman fisik = indeks PDF + 1
(untuk dokumen peraturan sama dengan nomor cetak "Halaman X dari Y").

Gambar isi (tabel, rumus) disalin menjadi teks lewat `salin` yang disuntik, lalu disisipkan di posisi vertikalnya.
Panggilan `salin` sengaja di luar penangkap galat parser, supaya galat kuota dan konfigurasi naik apa adanya.
"""

from __future__ import annotations

import io
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass

import pdfplumber

from .normalisasi import normalisasi
from .tabel_kalender import PENANDA_TABEL, PembacaKalender

# Halaman bergambar dengan teks lebih sedikit dari ini dianggap hampir tanpa teks.
MIN_KARAKTER_HALAMAN = 50
# Gambar isi bila lebar DAN tinggi (poin) melebihi ambang; menyingkirkan QR dan logo (mis. 81x58).
MIN_LEBAR_GAMBAR = 100
MIN_TINGGI_GAMBAR = 30
# Objek gambar yang dipakai di sebanyak ini halaman adalah hiasan (kop, pita footer).
MIN_HALAMAN_HIASAN = 3
# Gambar di bawah teks sebanyak ini adalah latar surat; longgar agar satu baris di tepi tabel tidak membuangnya.
MAKS_HURUF_DI_ATAS_GAMBAR = 150
RESOLUSI_SALIN = 200  # dpi render gambar yang dikirim ke model


class EkstraksiGagal(Exception):
    """`kode` adalah kode pendek untuk failure_reason; pesan tidak memuat isi berkas atau galat mentah."""

    def __init__(self, kode: str) -> None:
        super().__init__(kode)
        self.kode = kode


class SalinGagal(Exception):
    """Satu gambar tidak bisa disalin (galat permanen). `kode` untuk log; pekerjaan tidak digagalkan."""

    def __init__(self, kode: str) -> None:
        super().__init__(kode)
        self.kode = kode


@dataclass(frozen=True, slots=True)
class Baris:
    halaman: int
    teks: str
    salinan: bool = False  # berasal dari gambar: pemotong tidak membacanya sebagai struktur


@dataclass(frozen=True, slots=True)
class Dokumen:
    baris: tuple[Baris, ...]
    jumlah_halaman: int
    # Halaman yang berisi gambar tetapi hampir tanpa teks (mis. tabel berupa gambar); tidak terindeks, tidak menggagalkan.
    halaman_minim_teks: tuple[int, ...]
    gambar_gagal: tuple[tuple[int, str], ...] = ()  # (halaman, kode)


def _bersih(teks: str) -> list[str]:
    return [b for b in normalisasi(teks).split("\n") if b]


def _objek_hiasan(pdf) -> set[int]:
    """Id objek gambar yang muncul di MIN_HALAMAN_HIASAN halaman atau lebih."""
    pemakaian = Counter(objid for halaman in pdf.pages for objid in {g["stream"].objid for g in halaman.images})
    return {objid for objid, jumlah in pemakaian.items() if objid is not None and jumlah >= MIN_HALAMAN_HIASAN}


def _kotak_gambar_isi(halaman, hiasan: set[int]) -> list[tuple[float, float, float, float]]:
    """Kotak (x0, atas, x1, bawah) gambar isi, dijepit ke halaman, urut dari atas; hiasan dan latar dilewati."""
    hx0, hatas, hx1, hbawah = halaman.bbox
    kotak = [
        (max(g["x0"], hx0), max(g["top"], hatas), min(g["x1"], hx1), min(g["bottom"], hbawah))
        for g in halaman.images
        if g["stream"].objid not in hiasan
    ]
    isi = [
        k
        for k in kotak
        if k[2] - k[0] > MIN_LEBAR_GAMBAR
        and k[3] - k[1] > MIN_TINGGI_GAMBAR
        and len(halaman.within_bbox(k).chars) <= MAKS_HURUF_DI_ATAS_GAMBAR
    ]
    return sorted(isi, key=lambda k: (k[1], k[0]))


def _render(halaman, kotak: tuple[float, float, float, float]) -> bytes | None:
    try:
        keluar = io.BytesIO()
        halaman.crop(kotak).to_image(resolution=RESOLUSI_SALIN).save(keluar, format="PNG")
        return keluar.getvalue()
    except Exception:  # noqa: BLE001 - perender pihak ketiga; satu gambar rusak tidak menggagalkan pekerjaan
        return None


def _salinan(nomor: int, png: bytes | None, salin: Callable[[bytes], str]) -> tuple[list[Baris], str | None]:
    """(baris salinan beserta penandanya, None), atau (penanda gagal, kode)."""
    kode = "render-gagal"
    if png is not None:
        try:
            isi = [b for b in _bersih(salin(png)) if not b.startswith("```")]
        except SalinGagal as galat:
            kode = galat.kode
        else:
            if isi:
                penanda = f"[Salinan otomatis dari gambar di halaman {nomor}]"
                return [Baris(nomor, b, True) for b in (penanda, *isi)], None
            kode = "salin-kosong"
    return [Baris(nomor, f"[Gambar di halaman {nomor} belum dapat dibaca]", True)], kode


def ekstrak(berkas: bytes, salin: Callable[[bytes], str] | None = None) -> Dokumen:
    """Melempar EkstraksiGagal('ekstraksi-gagal') untuk PDF rusak dan ('ekstraksi-kosong') bila tanpa teks.
    `salin` (PNG -> teks) boleh melempar SalinGagal; galat lainnya diteruskan ke pemanggil."""
    # Per halaman: nomor, [(posisi atas, teks)], [(posisi atas, PNG)].
    halaman_terbaca: list[tuple[int, list[tuple[float, str]], list[tuple[float, bytes | None]]]] = []
    minim: list[int] = []
    try:
        with pdfplumber.open(io.BytesIO(berkas)) as pdf:
            jumlah = len(pdf.pages)
            hiasan = _objek_hiasan(pdf) if salin else set()
            kalender = PembacaKalender() if any(PENANDA_TABEL in (h.extract_text() or "") for h in pdf.pages) else None
            for nomor, halaman in enumerate(pdf.pages, start=1):
                kotak = _kotak_gambar_isi(halaman, hiasan) if salin else []
                if kalender:
                    teks = [(atas, b) for atas, t in kalender.baris(halaman) for b in _bersih(t)]
                elif kotak:  # textmap yang sama dengan extract_text, ditambah posisi tiap baris
                    teks = [
                        (l["top"], b)
                        for l in halaman.extract_text_lines(return_chars=False)
                        for b in _bersih(l["text"])
                    ]
                else:
                    teks = [(0.0, b) for b in _bersih(halaman.extract_text() or "")]
                halaman_terbaca.append((nomor, teks, [(k[1], _render(halaman, k)) for k in kotak]))
                if halaman.images and not kotak and sum(len(b) for _, b in teks) < MIN_KARAKTER_HALAMAN:
                    minim.append(nomor)
    except Exception:  # noqa: BLE001 - parser pihak ketiga bisa melempar apa saja; hanya kode tetap yang keluar
        raise EkstraksiGagal("ekstraksi-gagal") from None

    baris: list[Baris] = []
    gagal: list[tuple[int, str]] = []
    ada_isi = False
    for nomor, teks, gambar in halaman_terbaca:
        ada_isi = ada_isi or bool(teks)
        i = 0
        for atas, png in gambar:
            while i < len(teks) and teks[i][0] < atas:
                baris.append(Baris(nomor, teks[i][1]))
                i += 1
            salinan, kode = _salinan(nomor, png, salin)
            baris.extend(salinan)
            if kode:
                gagal.append((nomor, kode))
            else:
                ada_isi = True
        baris.extend(Baris(nomor, b) for _, b in teks[i:])
    if not ada_isi:  # penanda gagal saja bukan isi dokumen
        raise EkstraksiGagal("ekstraksi-kosong")
    return Dokumen(tuple(baris), jumlah, tuple(minim), tuple(gagal))
