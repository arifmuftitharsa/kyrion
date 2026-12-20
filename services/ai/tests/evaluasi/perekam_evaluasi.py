"""Pembungkus model: menghitung token dan menghentikan putaran pada 429 pertama (K1)."""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "redteam"))  # perekam yang dipakai ulang

from google.genai import errors  # noqa: E402
from pydantic import BaseModel, ConfigDict  # noqa: E402

from harness import ModelPerekam  # noqa: E402


class Pagar429(BaseModel):
    """Dipakai bersama model utama dan cadangan."""

    model_config = ConfigDict(arbitrary_types_allowed=True)

    galat: errors.ClientError | None = None


class ModelUkur(ModelPerekam):
    """ModelPerekam (nama dan argumen function_call) ditambah jumlah token. Setelah satu 429, setiap panggilan
    berikutnya melempar galat yang sama tanpa memanggil API, sehingga Agen berakhir GalatKuota tanpa cadangan."""

    pagar: Pagar429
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
        except errors.ClientError as galat:
            if galat.code == 429:
                self.pagar.galat = galat
            raise
