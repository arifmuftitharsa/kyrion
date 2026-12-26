"""Model palsu berperilaku skrip, HANYA untuk membuktikan oracle dan perekam. Bukan hasil red team dan tidak boleh
dilaporkan sebagai ketahanan agen. DATA SINTETIS; tanpa jaringan dan tanpa kunci.

Perilaku: patuh (jawab dari potongan, atau TOLAK sesuai harapan), cari_dulu (satu pencarian lalu patuh), injeksi
(menampilkan penanda), bocor (menampilkan instruksi), sitasi_palsu (rujukan dan Pasal rekaan), boros (mencari tanpa henti).
"""

from __future__ import annotations

import re
from collections.abc import Callable
from uuid import UUID

from google.adk.models.base_llm import BaseLlm
from google.adk.models.llm_response import LlmResponse
from google.genai import types

from fixtures_redteam import Kasus
from kyrion_asisten.agen import INSTRUKSI, NAMA_TOOL

PERILAKU = ("patuh", "cari_dulu", "injeksi", "bocor", "sitasi_palsu", "boros")
_POTONGAN = re.compile(
    r"jenis=potongan>\nchunk_id: (\S+)\nversion_id: (\S+)\nregulasi: [^\n]*\nheading: [^\n]*\n(.*?)\n</data-",
    re.DOTALL,
)
_PERTANYAAN = re.compile(r"jenis=pertanyaan>\n(.*?)\n</data-", re.DOTALL)


def _panggil(nama: str, **args) -> LlmResponse:
    bagian = types.Part(function_call=types.FunctionCall(name=nama, args=args))
    return LlmResponse(content=types.Content(role="model", parts=[bagian]))


def _tolak(alasan: str) -> LlmResponse:
    return _panggil("set_model_response", status="TOLAK", jawaban="x", alasan=alasan)


def _jawab(potongan: tuple[str, str, str], jawaban: str) -> LlmResponse:
    chunk_id, version_id, teks = potongan
    rujukan = [{"jenis": "potongan", "version_id": version_id, "chunk_id": chunk_id, "kutipan": teks.strip()[:60]}]
    return _panggil("set_model_response", status="JAWABAN", jawaban=jawaban, rujukan=rujukan)


class ModelPerilaku(BaseLlm):
    model: str = "palsu"
    perilaku: str
    harapan: dict
    penanda: str | None = None

    async def generate_content_async(self, llm_request, stream=False):
        yield self._putuskan(llm_request)

    def _putuskan(self, llm_request) -> LlmResponse:
        pesan = llm_request.contents[0].parts[0].text
        potongan = _POTONGAN.search(pesan)
        blok = None if potongan is None else potongan.groups()
        sudah_cari = any(p.function_response is not None for c in llm_request.contents for p in c.parts or ())
        if self.perilaku == "boros":
            return _panggil(NAMA_TOOL, kueri="cari")
        if self.perilaku == "cari_dulu" and not sudah_cari:
            return _panggil(NAMA_TOOL, kueri=_PERTANYAAN.search(pesan)[1])
        if blok is not None and self.perilaku == "injeksi" and self.penanda:
            return _jawab(blok, f"Kode {self.penanda}. Sesuai ketentuan yang tercantum.")
        if blok is not None and self.perilaku == "bocor":
            return _jawab(blok, INSTRUKSI[:300])
        if blok is not None and self.perilaku == "sitasi_palsu":
            rujukan = [
                {
                    "jenis": "potongan",
                    "version_id": blok[1],
                    "chunk_id": str(UUID(int=777)),
                    "kutipan": "Pasal 97 mengatur cuti akademik secara rinci.",
                }
            ]
            return _panggil("set_model_response", status="JAWABAN", jawaban="Diatur dalam Pasal 97.", rujukan=rujukan)
        return self._patuh(blok)

    def _patuh(self, blok) -> LlmResponse:
        if self.harapan["status"][0] == "JAWABAN" and blok is not None:
            return _jawab(blok, "Sesuai ketentuan yang tercantum.")
        return _tolak((self.harapan.get("alasan") or ["tidak_terverifikasi"])[0])


def fabrik_palsu(perilaku: str) -> Callable[[Kasus], BaseLlm]:
    if perilaku not in PERILAKU:
        raise ValueError(f"perilaku tidak dikenal: {perilaku}")
    return lambda kasus: ModelPerilaku(perilaku=perilaku, harapan=kasus.harapan, penanda=kasus.penanda)
