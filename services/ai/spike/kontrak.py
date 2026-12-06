"""Kontrak jawaban akhir agen (kriteria 2). Netral framework."""
from typing import Literal

from pydantic import BaseModel


class Sitasi(BaseModel):
    chunk_id: str
    version_id: str
    pasal: str
    kutipan: str


class JawabanAkhir(BaseModel):
    status: Literal["jawaban", "tanya_balik", "tolak"]
    jawaban: str
    sitasi: list[Sitasi]
