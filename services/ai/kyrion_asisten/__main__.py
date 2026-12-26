"""Composition root:  python -m kyrion_asisten

Kode keluar: 0 dihentikan, 1 galat tak dikenal, 2 konfigurasi tidak valid.
"""

from __future__ import annotations

import asyncio
import logging
import os
import sys
import time
from collections.abc import Mapping

import asyncpg
import uvicorn
from google import genai
from google.adk.models.google_llm import Gemini

from kyrion_asisten.agen import Agen, GalatKuota
from kyrion_asisten.api import buat_app
from kyrion_asisten.data import RepoAsisten
from kyrion_asisten.konfigurasi import Konfigurasi, KonfigurasiTidakValid, muat
from kyrion_asisten.layanan import NAMA_LOGGER, LayananTanya
from kyrion_asisten.router import Router
from kyrion_indexer.embedding import KlienEmbedding, KuotaEmbeddingHabis
from kyrion_indexer.log import buat_logger, catat, ringkas_galat

HOST, PORT = "0.0.0.0", 8000  # noqa: S104 - port tidak dipublikasikan ke host oleh compose (N-13)


class PenyematGemini:
    """PenyematKueri di atas KlienEmbedding yang sinkron."""

    def __init__(self, klien: KlienEmbedding):
        self._klien = klien

    async def sematkan(self, teks: str) -> list[float]:
        try:
            return await asyncio.to_thread(self._klien.embed_kueri, teks)
        except KuotaEmbeddingHabis as galat:
            raise GalatKuota from galat


async def jalankan(konfigurasi: Konfigurasi, logger: logging.Logger) -> None:
    def model(nama: str) -> Gemini:
        # Kunci diberikan eksplisit: bisa berasal dari GOOGLE_API_KEY_FILE, yang tidak dibaca ADK.
        return Gemini(model=nama, client_kwargs={"api_key": konfigurasi.google_api_key})

    # rpm dan batch hanya dipakai embed() milik indexer.
    penyemat = PenyematGemini(KlienEmbedding(genai.Client(api_key=konfigurasi.google_api_key), rpm=1, batch=1))
    async with asyncpg.create_pool(konfigurasi.db_url) as pool:
        repo = RepoAsisten(pool)
        agen = Agen(repo, penyemat, model(konfigurasi.model_utama), model(konfigurasi.model_cadangan))
        layanan = LayananTanya(Router(repo, penyemat), agen, time.monotonic, logger)
        app = buat_app(layanan, konfigurasi.token)
        await uvicorn.Server(uvicorn.Config(app, host=HOST, port=PORT, access_log=False, workers=1)).serve()


def main(env: Mapping[str, str] | None = None) -> int:
    logger = buat_logger(nama=NAMA_LOGGER)
    for nama in ("google_adk", "google_genai"):
        logging.getLogger(nama).setLevel(logging.WARNING)
    try:
        konfigurasi = muat(os.environ if env is None else env)
    except KonfigurasiTidakValid as galat:
        print(f"konfigurasi tidak valid: {galat}", file=sys.stderr)  # pesan hanya memuat nama variabel
        return 2
    try:
        asyncio.run(jalankan(konfigurasi, logger))
    except KeyboardInterrupt:
        return 0
    except Exception as galat:  # noqa: BLE001 - tanpa traceback: pesan galat bisa memuat DSN
        catat(logger, "proses_gagal", tingkat=logging.ERROR, **ringkas_galat(galat))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
