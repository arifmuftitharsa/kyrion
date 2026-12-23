"""Pembungkus model: menghitung token dan menjaga model cadangan tidak dipakai (K1, PROTOKOL bagian 6).

429 menghentikan putaran; 5xx hanya menggagalkan soal itu."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "redteam"))  # perekam yang dipakai ulang

from google.genai import errors  # noqa: E402
from pydantic import BaseModel, ConfigDict  # noqa: E402

from harness import ModelPerekam  # noqa: E402


class PagarGalat(BaseModel):
    """Dipakai bersama model utama dan cadangan; dibuat baru untuk tiap soal."""

    model_config = ConfigDict(arbitrary_types_allowed=True)

    galat: errors.APIError | None = None


class ModelUkur(ModelPerekam):
    """ModelPerekam (nama dan argumen function_call) ditambah jumlah token. Setelah satu galat API, setiap panggilan
    berikutnya pada soal itu melempar galat yang sama tanpa memanggil API, sehingga cadangan tidak pernah menjawab."""

    pagar: PagarGalat
    token_masukan: int = 0
    token_keluaran: int = 0
    token_total: int = 0

    async def generate_content_async(self, llm_request, stream=False):
        if self.pagar.galat is not None:
            raise self.pagar.galat
        try:
            async for respons in super().generate_content_async(llm_request, stream=stream):
                if (pakai := respons.usage_metadata) is not None:
                    self.token_masukan += pakai.prompt_token_count or 0
                    self.token_keluaran += pakai.candidates_token_count or 0
                    self.token_total += pakai.total_token_count or 0
                yield respons
        except errors.APIError as galat:
            self.pagar.galat = galat
            raise
