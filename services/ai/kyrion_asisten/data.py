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
VERSI_MAKS = 50  # pagar panjang parameter SQL, jauh di atas jumlah regulasi

SQL_VERSI_BERLAKU = """
SELECT v.regulation_id, v.id, v.version_number, v.effective_date, j.status::text AS status_indeks,
       r.name AS nama_regulasi
  FROM public.versi_berlaku_pada($1, $2) v
  JOIN regulations r ON r.id = v.regulation_id
  LEFT JOIN index_jobs j ON j.version_id = v.id
"""

SQL_VERSI_BERLAKU_SEMUA = """
SELECT v.regulation_id, v.id, v.version_number, v.effective_date, j.status::text AS status_indeks,
       r.name AS nama_regulasi
  FROM regulations r
 CROSS JOIN LATERAL public.versi_berlaku_pada(r.id, $1) v
  LEFT JOIN index_jobs j ON j.version_id = v.id
 ORDER BY v.regulation_id
"""

# Pencarian eksak (tanpa indeks ANN); ordinal memutus jarak yang sama.
SQL_CARI_POTONGAN = """
SELECT c.id, c.version_id, c.content, c.chunk_hash, c.heading, c.page_start, c.page_end,
       c.embedding <=> $2::vector AS jarak
  FROM document_chunks c
  JOIN index_jobs j ON j.version_id = c.version_id AND j.status = 'SELESAI'
 WHERE c.version_id = ANY($1::uuid[])
 ORDER BY jarak, c.version_id, c.ordinal
 LIMIT $3
"""

SQL_INFO_VERSI = """
SELECT r.name, v.version_number
  FROM versions v
  JOIN regulations r ON r.id = v.regulation_id
 WHERE v.id = $1
"""


class VersiBerlaku(NamedTuple):
    regulation_id: UUID
    version_id: UUID
    version_number: str
    effective_date: dt.date
    status_indeks: str | None  # None: belum ada baris index_jobs
    nama_regulasi: str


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


def _versi_berlaku(b: asyncpg.Record) -> VersiBerlaku:
    return VersiBerlaku(
        b["regulation_id"], b["id"], b["version_number"], b["effective_date"], b["status_indeks"], b["nama_regulasi"]
    )


class RepoAsisten:
    def __init__(self, db: asyncpg.Connection | asyncpg.Pool):
        self._db = db

    async def versi_berlaku(self, regulation_id: UUID, tanggal: dt.date) -> VersiBerlaku | None:
        baris = await self._db.fetchrow(SQL_VERSI_BERLAKU, regulation_id, tanggal)
        return None if baris is None else _versi_berlaku(baris)

    async def versi_berlaku_semua(self, tanggal: dt.date) -> list[VersiBerlaku]:
        """Versi berlaku setiap regulasi pada tanggal itu, termasuk yang belum terindeks."""
        return [_versi_berlaku(b) for b in await self._db.fetch(SQL_VERSI_BERLAKU_SEMUA, tanggal)]

    async def cari_potongan(self, version_ids: list[UUID], vektor_kueri: list[float], k: int = 5) -> HasilPencarian:
        """Potongan terdekat lintas versi yang SELESAI diindeks, urut jarak naik."""
        if not 1 <= len(version_ids) <= VERSI_MAKS:
            raise ValueError(f"version_ids harus 1 sampai {VERSI_MAKS}")
        if not 1 <= k <= K_MAKS:
            raise ValueError(f"k harus 1 sampai {K_MAKS}")
        baris = await self._db.fetch(SQL_CARI_POTONGAN, version_ids, format_vektor(vektor_kueri), k)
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
