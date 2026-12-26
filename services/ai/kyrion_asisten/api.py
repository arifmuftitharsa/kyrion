"""HTTP internal services/ai (docs/arsitektur.md bagian 2). Tidak membaca env.

Badan diurai sendiri, bukan lewat parameter FastAPI: autentikasi dan batas ukuran harus lebih dulu,
dan galat validasi tidak boleh memantulkan isi masukan.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
from typing import Protocol

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from kyrion_asisten.agen import GalatKuota, GalatLayananSibuk
from kyrion_asisten.kontrak import Galat, KodeGalat, PermintaanTanya, ResponsTanya
from kyrion_asisten.layanan import NAMA_LOGGER
from kyrion_indexer.log import catat, ringkas_galat

BATAS_BADAN_BYTE = 64 * 1024
BATAS_WAKTU_DETIK = 40.0  # di bawah batas tunggu klien di apps/web/lib/asisten/klien.ts

_GALAT: dict[KodeGalat, tuple[int, str]] = {
    "permintaan_tidak_valid": (400, "permintaan tidak sesuai kontrak"),
    "tidak_terautentikasi": (401, "token antarlayanan hilang atau salah"),
    "kuota_habis": (429, "kuota model habis"),
    "layanan_sibuk": (503, "layanan model sedang sibuk"),
    "asisten_tidak_tersedia": (503, "asisten tidak tersedia"),
    "waktu_habis": (504, "batas waktu terlampaui"),
}


class Penjawab(Protocol):
    async def jawab(self, permintaan: PermintaanTanya) -> ResponsTanya: ...


def _galat(kode: KodeGalat) -> JSONResponse:
    status, pesan = _GALAT[kode]
    return JSONResponse(Galat(kode=kode, pesan=pesan).model_dump(), status_code=status)


async def _baca_badan(request: Request) -> bytes | None:
    """None bila lebih dari batas; berhenti membaca begitu terlampaui (termasuk tanpa Content-Length)."""
    badan = bytearray()
    async for potongan in request.stream():
        badan += potongan
        if len(badan) > BATAS_BADAN_BYTE:
            return None
    return bytes(badan)


def buat_app(layanan: Penjawab, token: str, *, batas_waktu_detik: float = BATAS_WAKTU_DETIK) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    logger = logging.getLogger(NAMA_LOGGER)
    harapan = f"Bearer {token}".encode()

    @app.get("/healthz")
    async def healthz() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/v1/tanya")
    async def tanya(request: Request) -> JSONResponse:
        # Header ASGI berupa byte latin-1; dibandingkan sebagai byte agar karakter non-ASCII tidak melempar.
        if not hmac.compare_digest(request.headers.get("authorization", "").encode("latin-1"), harapan):
            return _galat("tidak_terautentikasi")
        badan = await _baca_badan(request)
        if badan is None:
            return _galat("permintaan_tidak_valid")
        try:
            permintaan = PermintaanTanya.model_validate_json(badan)
        except ValidationError:
            return _galat("permintaan_tidak_valid")

        batas = asyncio.timeout(batas_waktu_detik)
        try:
            async with batas:
                respons = await layanan.jawab(permintaan)
            return JSONResponse(respons.model_dump(mode="json"))
        except GalatKuota as galat:
            kode, sebab = "kuota_habis", galat
        except GalatLayananSibuk as galat:
            kode, sebab = "layanan_sibuk", galat
        except Exception as galat:  # noqa: BLE001 - pesan galat bisa memuat DSN atau teks: hanya nama kelas
            kode, sebab = "waktu_habis" if batas.expired() else "asisten_tidak_tersedia", galat
        catat(
            logger,
            "permintaan_gagal",
            tingkat=logging.ERROR,
            permintaan_id=str(permintaan.permintaan_id),
            kode=kode,
            **ringkas_galat(sebab),
        )
        return _galat(kode)

    return app
