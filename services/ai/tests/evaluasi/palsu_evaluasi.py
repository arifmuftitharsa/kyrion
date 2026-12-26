"""Tiruan untuk uji runner evaluasi: repo, DB, penyemat, dan model. DATA SINTETIS; tanpa jaringan, Gemini, atau DB."""

from __future__ import annotations

import datetime as dt
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import UUID

import yaml
from google.adk.models.base_llm import BaseLlm
from google.adk.models.llm_response import LlmResponse
from google.genai import errors, types
from pydantic import Field

from kyrion_asisten.data import HasilPencarian, PotonganTerambil, VersiBerlaku
from kyrion_indexer.normalisasi import chunk_hash

REGULASI = UUID(int=1)
NAMA_REGULASI = "Peraturan Akademik Sintetis"
VERSI = UUID(int=2025)
CHUNK = UUID(int=9)
TEKS = "Pasal 5 ayat 1: beban studi maksimal adalah 24 SKS per semester."
KUTIPAN = TEKS[14:54]
POTONGAN = PotonganTerambil(CHUNK, VERSI, TEKS, "Pasal 5", 9, 10, 0.1)


# ---------------------------------------------------------------- soal


def blok(id_: str = "ISI-01", kategori: str = "isi", **ubah) -> dict:
    status = {
        "isi": "JAWABAN",
        "tanggal": "JAWABAN",
        "antarversi": "TOLAK",
        "luar_cakupan": "TOLAK",
        "ambigu": "TANYA_BALIK",
    }.get(kategori, "JAWABAN")  # kategori asing: untuk uji penolakan
    isi = {
        "id": id_,
        "kategori": kategori,
        "pertanyaan": "Berapa beban studi maksimal?",
        "tanggal_acuan": None,
        "status_diharapkan": status,
        "heldout": False,
        "ditulis_oleh": "Penulis",
        "diverifikasi_oleh": "Pemeriksa",
    }
    if status == "JAWABAN":
        isi |= {
            "regulasi_diharapkan": NAMA_REGULASI,
            "versi_diharapkan": "2025",
            "halaman_diharapkan": [9],
            "butir_wajib": ["Menyebut 24 SKS"],
            "kunci_jawaban": "24 SKS.",
        }
    if kategori == "tanggal":
        isi |= {"tanggal_acuan": "2025-10-01", "pertanyaan": "Per 1 Oktober 2025, berapa beban studi maksimal?"}
    return isi | ubah


def tulis_soal(direktori: Path, soal: list[dict], nama: str = "isi.yaml") -> Path:
    direktori.mkdir(parents=True, exist_ok=True)
    (direktori / nama).write_text(yaml.safe_dump(soal, sort_keys=False, allow_unicode=True), encoding="utf-8")
    return direktori


# ---------------------------------------------------------------- repo, DB, penyemat


class RepoPalsu:
    def __init__(self):
        self.tanggal: list[dt.date] = []

    async def versi_berlaku_semua(self, tanggal):
        self.tanggal.append(tanggal)
        return [VersiBerlaku(REGULASI, VERSI, "2025", dt.date(2025, 9, 15), "SELESAI", NAMA_REGULASI)]

    async def cari_potongan(self, version_ids, vektor_kueri, k=5):
        return HasilPencarian([POTONGAN], 0)


class DbPalsu:
    """`fetch`: regulasi dan versi terindeks. `fetchrow`: satu potongan menurut (chunk_id, version_id)."""

    def __init__(self, versi=("2022", "2025"), potongan=None, regulasi=NAMA_REGULASI):
        self.regulasi = regulasi
        self.versi = versi
        self.potongan = {(CHUNK, VERSI): (TEKS, chunk_hash(TEKS))} if potongan is None else potongan

    async def fetch(self, sql, *args):
        return [{"name": self.regulasi, "version_number": v} for v in self.versi]

    async def fetchrow(self, sql, chunk_id, version_id):
        baris = self.potongan.get((chunk_id, version_id))
        return None if baris is None else {"content": baris[0], "chunk_hash": baris[1]}


class PenyematPalsu:
    async def sematkan(self, teks):
        return [0.0, 0.0, 1.0]


# ---------------------------------------------------------------- model


def _panggil(nama: str, **args) -> LlmResponse:
    return LlmResponse(
        content=types.Content(role="model", parts=[types.Part(function_call=types.FunctionCall(name=nama, args=args))]),
        usage_metadata=types.GenerateContentResponseUsageMetadata(
            prompt_token_count=100, candidates_token_count=20, total_token_count=120
        ),
    )


class ModelSkrip(BaseLlm):
    """skrip: "jawab", "kutipan-salah", "cari" (satu pencarian lalu jawab), "429", "503", atau "503-sekali" (lalu
    jawab)."""

    model: str = "utama-palsu"
    skrip: str = "jawab"
    panggilan: list = Field(default_factory=list)

    async def generate_content_async(self, llm_request, stream=False):
        self.panggilan.append(1)
        if self.skrip == "429":
            raise errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "x"}})
        if self.skrip == "503" or (self.skrip == "503-sekali" and len(self.panggilan) == 1):
            raise errors.ServerError(503, {"error": {"code": 503, "status": "UNAVAILABLE", "message": "x"}})
        sudah_cari = any(p.function_response is not None for c in llm_request.contents for p in c.parts or ())
        if self.skrip == "cari" and not sudah_cari:
            yield _panggil("kyrion_cari_potongan", kueri="beban studi")
            return
        kutipan = KUTIPAN.replace("24", "26") if self.skrip == "kutipan-salah" else KUTIPAN
        yield _panggil(
            "set_model_response",
            status="JAWABAN",
            jawaban="Beban studi maksimal 24 SKS.",
            rujukan=[{"jenis": "potongan", "version_id": str(VERSI), "chunk_id": str(CHUNK), "kutipan": kutipan}],
        )


def pembuka(*, utama=None, cadangan=None, repo=None, penyemat=None, db=None):
    """Pengganti `buka_nyata`: context manager asinkron yang menghasilkan Komponen palsu."""

    @asynccontextmanager
    async def buka(kunci: str, db_url: str):
        from jalankan_evaluasi import Komponen

        yield Komponen(
            repo=repo or RepoPalsu(),
            penyemat=penyemat or PenyematPalsu(),
            model_utama=utama or ModelSkrip(),
            model_cadangan=cadangan or ModelSkrip(model="cadangan-palsu"),
            db=db or DbPalsu(),
        )

    return buka
