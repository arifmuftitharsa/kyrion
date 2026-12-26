"""Log terstruktur: satu objek JSON per baris, tanpa rahasia dan tanpa isi dokumen.

Aman karena bentuknya dibatasi, bukan karena disaring belakangan: nama peristiwa harus kode
pendek, nama medan harus ada di daftar izin, nilai harus skalar pendek, dan galat hanya
dicatat sebagai nama kelas dan SQLSTATE (pesan galat mentah bisa memuat DSN atau teks).
"""

from __future__ import annotations

import json
import logging
import re
import sys
from datetime import UTC, datetime
from typing import IO

NAMA_LOGGER = "kyrion_indexer"

# Daftar izin medan. Menambah medan = keputusan sadar; "isi", "teks", "url", "kunci" tidak ada di sini.
MEDAN_DIIZINKAN = frozenset(
    {
        "job_id",
        "version_id",
        "halaman",
        "jumlah",
        "durasi_ms",
        "percobaan",
        "status",
        "kode",
        "galat",
        "sqlstate",
        # kyrion_asisten.layanan
        "permintaan_id",
        "alasan",
        "kejadian",
        "jumlah_langkah_tool",
        "panggilan_model",
        "jumlah_potongan",
        "alasan_validator",
    }
)
_PERISTIWA = re.compile(r"^[a-z][a-z0-9_]*$")
_MAKS_PANJANG_TEKS = 100
# Pesan validator dibuat server (id dan jenis pelanggaran), bisa beberapa sekaligus.
MAKS_PANJANG_KHUSUS = {"alasan_validator": 500}


class _FormatJson(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        baris = {
            "waktu": datetime.fromtimestamp(record.created, UTC)
            .isoformat(timespec="milliseconds")
            .replace("+00:00", "Z"),
            "tingkat": record.levelname.lower(),
            "peristiwa": record.getMessage(),
            **getattr(record, "medan", {}),
        }
        return json.dumps(baris, ensure_ascii=False, separators=(",", ":"))


def buat_logger(stream: IO[str] | None = None, nama: str = NAMA_LOGGER) -> logging.Logger:
    """Logger ke `stream` (bawaan stderr). Aman dipanggil ulang: handler lama diganti."""
    logger = logging.getLogger(nama)
    logger.handlers.clear()
    logger.propagate = False
    logger.setLevel(logging.INFO)
    handler = logging.StreamHandler(stream if stream is not None else sys.stderr)
    handler.setFormatter(_FormatJson())
    logger.addHandler(handler)
    return logger


def catat(logger: logging.Logger, peristiwa: str, *, tingkat: int = logging.INFO, **medan: object) -> None:
    """Mencatat satu peristiwa. Melempar ValueError bila bentuknya melanggar aturan modul ini."""
    if not _PERISTIWA.match(peristiwa):
        raise ValueError("peristiwa harus kode huruf kecil, mis. 'pekerjaan_selesai'")
    bersih: dict[str, object] = {}
    for nama, nilai in medan.items():
        if nama not in MEDAN_DIIZINKAN:
            raise ValueError(f"medan log tidak diizinkan: {nama}")
        if nilai is None:
            continue
        if not isinstance(nilai, (bool, int, float, str)):
            raise ValueError(f"nilai medan log harus skalar: {nama}")
        if isinstance(nilai, str) and len(nilai) > MAKS_PANJANG_KHUSUS.get(nama, _MAKS_PANJANG_TEKS):
            raise ValueError(f"nilai medan log terlalu panjang: {nama}")
        bersih[nama] = nilai
    logger.log(tingkat, peristiwa, extra={"medan": bersih})


def ringkas_galat(galat: BaseException) -> dict[str, str | None]:
    """Medan log untuk sebuah galat: nama kelas dan SQLSTATE saja, tanpa pesan."""
    return {"galat": type(galat).__name__, "sqlstate": getattr(galat, "sqlstate", None)}
