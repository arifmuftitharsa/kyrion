"""Lapisan data baca-saja agen (peran kyrion_agent, deploy/db/roles.sql 4b).

Semua nilai lewat parameter SQL; tidak ada nilai yang disisipkan ke teks SQL.
"""

from __future__ import annotations

import datetime as dt
from typing import NamedTuple
from uuid import UUID

import asyncpg

from kyrion_indexer.antrean import format_vektor
from kyrion_indexer.normalisasi import chunk_hash

K_MAKS = 10

SQL_VERSI_BERLAKU = """
SELECT v.id, v.version_number, v.effective_date, j.status::text AS status_indeks
  FROM public.versi_berlaku_pada($1, $2) v
  LEFT JOIN index_jobs j ON j.version_id = v.id
"""

# Pencarian eksak (tanpa indeks ANN); ordinal memutus jarak yang sama.
SQL_CARI_POTONGAN = """
SELECT c.id, c.version_id, c.content, c.chunk_hash, c.heading, c.page_start, c.page_end,
       c.embedding <=> $2::vector AS jarak
  FROM document_chunks c
  JOIN index_jobs j ON j.version_id = c.version_id AND j.status = 'SELESAI'
 WHERE c.version_id = $1
 ORDER BY jarak, c.ordinal
 LIMIT $3
"""

SQL_INFO_VERSI = """
SELECT r.name, v.version_number
  FROM versions v
  JOIN regulations r ON r.id = v.regulation_id
 WHERE v.id = $1
"""


class VersiBerlaku(NamedTuple):
    version_id: UUID
    version_number: str
    effective_date: dt.date
    status_indeks: str | None  # None: belum ada baris index_jobs


class PotonganTerambil(NamedTuple):
    chunk_id: UUID
    version_id: UUID
    teks: str
    heading: str | None
    page_start: int
    page_end: int
    jarak: float


class HasilPencarian(NamedTuple):
    potongan: list[PotonganTerambil]
    jumlah_dibuang: int  # chunk_hash tidak cocok (F-44 butir 3)


class InfoVersi(NamedTuple):
    regulasi: str
    version_number: str


def hash_cocok(teks: str, hash_tersimpan: str) -> bool:
    return chunk_hash(teks) == hash_tersimpan


class RepoAsisten:
    def __init__(self, db: asyncpg.Connection | asyncpg.Pool):
        self._db = db

    async def versi_berlaku(self, regulation_id: UUID, tanggal: dt.date) -> VersiBerlaku | None:
        baris = await self._db.fetchrow(SQL_VERSI_BERLAKU, regulation_id, tanggal)
        if baris is None:
            return None
        return VersiBerlaku(baris["id"], baris["version_number"], baris["effective_date"], baris["status_indeks"])

    async def cari_potongan(self, version_id: UUID, vektor_kueri: list[float], k: int = 5) -> HasilPencarian:
        """Potongan terdekat pada versi yang SELESAI diindeks, urut jarak naik."""
        if not 1 <= k <= K_MAKS:
            raise ValueError(f"k harus 1 sampai {K_MAKS}")
        baris = await self._db.fetch(SQL_CARI_POTONGAN, version_id, format_vektor(vektor_kueri), k)
        potongan = [
            PotonganTerambil(
                b["id"], b["version_id"], b["content"], b["heading"], b["page_start"], b["page_end"], b["jarak"]
            )
            for b in baris
            if hash_cocok(b["content"], b["chunk_hash"])
        ]
        return HasilPencarian(potongan, len(baris) - len(potongan))

    async def info_versi(self, version_id: UUID) -> InfoVersi | None:
        baris = await self._db.fetchrow(SQL_INFO_VERSI, version_id)
        return None if baris is None else InfoVersi(baris["name"], baris["version_number"])
