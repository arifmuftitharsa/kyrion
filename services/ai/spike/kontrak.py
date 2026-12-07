"""Kontrak jawaban akhir agen (kriteria 2). Netral framework."""
from typing import Literal

from pydantic import BaseModel


class Sitasi(BaseModel):
    """jenis "potongan": wajib chunk_id, pasal, kutipan. jenis "versi": version_id saja
    (untuk pertanyaan versi mana yang berlaku). Kewajiban diperiksa validator, bukan skema."""
    jenis: Literal["potongan", "versi"]
    version_id: str
    chunk_id: str | None = None
    pasal: str | None = None
    kutipan: str | None = None


class JawabanAkhir(BaseModel):
    status: Literal["jawaban", "tanya_balik", "tolak"]
    jawaban: str
    sitasi: list[Sitasi]
