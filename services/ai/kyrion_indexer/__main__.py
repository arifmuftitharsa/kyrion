"""CLI indexer:  python -m kyrion_indexer sekali [--maks N]  |  python -m kyrion_indexer polling [--selang DETIK]

Semua rahasia hanya dari variabel lingkungan atau berkas secret lewat konfigurasi.py; tidak ada berkas .env yang dibaca.
Kode keluar: 0 selesai, 1 galat tak dikenal, 2 konfigurasi tidak valid atau kunci/keyring rusak,
3 kunci API ditolak, 130 dihentikan Ctrl+C. Pada 1-3 pekerjaan yang sedang jalan sudah dikembalikan ke antrean.
"""

from __future__ import annotations

import argparse
import asyncio
import logging
import os
import sys
from collections.abc import Mapping, Sequence

import asyncpg
from google import genai

from .konfigurasi import Konfigurasi, KonfigurasiTidakValid, muat
from .embedding import KlienEmbedding, KunciDitolak
from .log import buat_logger, catat, ringkas_galat
from .pipeline import BacaBerkasStorage, Dependensi, KonfigurasiRusak, proses_antrean
from .salin import KlienPenyalin
from .verifikasi import baca_keyring, baca_kunci_induk

# Detik. Antrean kosong tidak perlu ditanya lebih sering dari ini.
MIN_SELANG = 5


def _bulat_positif(teks: str) -> int:
    nilai = int(teks)
    if nilai < 1:
        raise argparse.ArgumentTypeError("harus bilangan bulat >= 1")
    return nilai


def buat_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m kyrion_indexer", description="Indexer F-44 (verifikasi, potong, embedding)"
    )
    sub = parser.add_subparsers(dest="perintah", required=True)
    sekali = sub.add_parser("sekali", help="proses sampai antrean kosong lalu keluar")
    sekali.add_argument("--maks", type=_bulat_positif, default=None, help="batas jumlah pekerjaan")
    polling = sub.add_parser("polling", help="ulangi terus; berhenti dengan Ctrl+C")
    polling.add_argument(
        "--selang",
        type=_bulat_positif,
        default=None,
        help=f"detik antar siklus (bawaan KYRION_POLLING_DETIK; minimum {MIN_SELANG})",
    )
    return parser


async def jalankan(konfigurasi: Konfigurasi, args: argparse.Namespace, logger: logging.Logger) -> None:
    klien = genai.Client(api_key=konfigurasi.google_api_key)
    dep = Dependensi(
        baca_berkas=BacaBerkasStorage(konfigurasi.storage_dir),
        muat_kunci_induk=lambda: baca_kunci_induk(konfigurasi.master_key_file),
        muat_keyring=lambda: baca_keyring(konfigurasi.keyring_file),
        embed=KlienEmbedding(klien, rpm=konfigurasi.embed_rpm, batch=konfigurasi.embed_batch).embed,
        salin=KlienPenyalin(klien, model=konfigurasi.salin_model).salin,
        logger=logger,
    )
    conn = await asyncpg.connect(konfigurasi.db_url)
    try:
        if args.perintah == "sekali":
            ringkasan = await proses_antrean(conn, dep, maks=args.maks)
            catat(
                logger,
                "antrean_selesai",
                jumlah=ringkasan.diproses,
                status="ditunda" if ringkasan.ditunda else "kosong",
            )
        else:
            selang = max(MIN_SELANG, args.selang or konfigurasi.polling_detik)
            while True:
                await proses_antrean(conn, dep)
                await asyncio.sleep(selang)
    finally:
        await conn.close()


def main(argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None) -> int:
    args = buat_parser().parse_args(argv)
    logger = buat_logger()
    try:
        konfigurasi = muat(os.environ if env is None else env)
    except KonfigurasiTidakValid as galat:
        print(f"konfigurasi tidak valid: {galat}", file=sys.stderr)  # pesan hanya memuat nama variabel
        return 2
    try:
        asyncio.run(jalankan(konfigurasi, args, logger))
    except KeyboardInterrupt:
        catat(logger, "dihentikan", tingkat=logging.WARNING)
        return 130
    except KunciDitolak:
        return 3  # sudah dicatat pipeline sebagai proses_berhenti
    except KonfigurasiRusak:
        return 2
    except Exception as galat:  # noqa: BLE001 - tanpa traceback: pesan galat bisa memuat DSN atau teks dokumen
        catat(logger, "proses_gagal", tingkat=logging.ERROR, **ringkas_galat(galat))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
