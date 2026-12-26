"""Antrean indeks (tabel index_jobs) dan penulisan potongan (document_chunks) oleh peran kyrion_indexer.

Hak peran (deploy/db/roles.sql 4c): SELECT index_jobs; UPDATE hanya kolom status, failure_reason, attempts,
started_at, finished_at, updated_at (updated_at harus diisi sendiri, tidak ada pemicu); SELECT/INSERT/DELETE
document_chunks. Aturan CHECK di migrasi antrean_indeks: failure_reason terisi tepat saat GAGAL (maks 500),
finished_at terisi tepat saat SELESAI/GAGAL, attempts >= 0.

Setiap fungsi DB memakai `conn.transaction()`; bila pemanggil sudah dalam transaksi, itu menjadi savepoint,
sehingga pemanggil dapat menggabungkan beberapa langkah (mis. GAGAL + audit) secara atomik.
Semua nilai lewat parameter SQL; tidak ada nilai yang disisipkan ke teks SQL.
"""

from __future__ import annotations

import math
import re
from collections.abc import Sequence
from typing import NamedTuple
from uuid import UUID

import asyncpg

from .embedding import DIMENSI, MODEL
from .normalisasi import chunk_hash
from .penggalan import Potongan

MAX_ATTEMPTS = 3  # satu-satunya sumber (F-44): galat sementara dicoba ulang selama attempts < 3
BASI_MENIT = 15  # BERJALAN lebih lama dari ini dianggap indexer mati; naikkan bila satu dokumen butuh lebih lama
ALASAN_PERCOBAAN_HABIS = "percobaan-habis"

_KODE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
_MAKS_KODE = 100


class PekerjaanTidakBerjalan(Exception):
    """Baris antrean tidak (lagi) BERJALAN: diambil pekerja lain, dipulihkan sebagai basi, atau sudah selesai."""


class Pekerjaan(NamedTuple):
    job_id: UUID
    version_id: UUID
    attempts: int


# ---- fungsi murni (tanpa DB) ----


def periksa_kode(kode: str) -> str:
    """failure_reason hanya boleh kode pendek (huruf kecil, angka, tanda hubung): bukan pesan mentah atau teks dokumen."""
    if not isinstance(kode, str) or len(kode) > _MAKS_KODE or not _KODE.fullmatch(kode):
        raise ValueError("kode galat harus berupa kode pendek huruf kecil-angka-tanda hubung")
    return kode


def format_vektor(vektor: Sequence[float]) -> str:
    """Literal teks pgvector '[x,y,...]' untuk vector(768); dikirim sebagai parameter lalu di-cast ke vector."""
    if len(vektor) != DIMENSI or not all(isinstance(x, float) and math.isfinite(x) for x in vektor):
        raise ValueError(f"vektor harus {DIMENSI} float hingga")
    return "[" + ",".join(repr(x) for x in vektor) + "]"


def baris_potongan(
    version_id: UUID, potongan_dengan_vektor: Sequence[tuple[Potongan, Sequence[float]]], model: str = MODEL
) -> list[tuple]:
    """Parameter INSERT per potongan; semua validasi di sini sehingga kegagalan terjadi sebelum transaksi dibuka."""
    if not potongan_dengan_vektor:
        raise ValueError("tidak ada potongan untuk ditulis")
    return [
        (
            version_id,
            p.ordinal,
            p.content,
            p.page_start,
            p.page_end,
            p.heading,
            chunk_hash(p.content),
            format_vektor(v),
            model,
        )
        for p, v in potongan_dengan_vektor
    ]


# ---- SQL ----

SQL_AMBIL = """
UPDATE index_jobs
   SET status = 'BERJALAN', started_at = now(), attempts = attempts + 1, updated_at = now()
 WHERE id = (SELECT id FROM index_jobs WHERE status = 'MENUNGGU'
              ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1)
RETURNING id, version_id, attempts
"""

# Satu pernyataan: basi dengan jatah tersisa kembali MENUNGGU, selebihnya GAGAL (CHECK: alasan dan finished_at).
SQL_PULIHKAN = """
UPDATE index_jobs
   SET status = CASE WHEN attempts < $1 THEN 'MENUNGGU'::index_job_status ELSE 'GAGAL'::index_job_status END,
       failure_reason = CASE WHEN attempts < $1 THEN NULL ELSE $3::text END,
       finished_at = CASE WHEN attempts < $1 THEN NULL ELSE now() END,
       started_at = CASE WHEN attempts < $1 THEN NULL ELSE started_at END,
       updated_at = now()
 WHERE status = 'BERJALAN' AND started_at < now() - make_interval(mins => $2)
RETURNING status::text
"""

SQL_GAGAL = """
UPDATE index_jobs
   SET status = 'GAGAL', failure_reason = $2, finished_at = now(), updated_at = now()
 WHERE id = $1 AND status = 'BERJALAN'
"""

SQL_KEMBALI = """
UPDATE index_jobs
   SET status = 'MENUNGGU', attempts = GREATEST(attempts - $2, 0), started_at = NULL, updated_at = now()
 WHERE id = $1 AND status = 'BERJALAN'
"""

SQL_HAPUS_POTONGAN = "DELETE FROM document_chunks WHERE version_id = $1"

SQL_SISIPKAN_POTONGAN = """
INSERT INTO document_chunks
  (version_id, ordinal, content, page_start, page_end, heading, chunk_hash, embedding, embedding_model)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8::vector, $9)
"""

SQL_SELESAI = """
UPDATE index_jobs
   SET status = 'SELESAI', failure_reason = NULL, finished_at = now(), updated_at = now()
 WHERE id = $1 AND version_id = $2 AND status = 'BERJALAN'
"""


# ---- fungsi DB ----


async def ambil_pekerjaan(conn: asyncpg.Connection) -> Pekerjaan | None:
    """Klaim satu pekerjaan MENUNGGU tertua; pekerja lain melewati baris yang terkunci (SKIP LOCKED)."""
    async with conn.transaction():
        baris = await conn.fetchrow(SQL_AMBIL)
    return Pekerjaan(baris["id"], baris["version_id"], baris["attempts"]) if baris else None


async def pulihkan_basi(conn: asyncpg.Connection) -> tuple[int, int]:
    """Pekerjaan BERJALAN > BASI_MENIT: (jumlah kembali ke MENUNGGU, jumlah jadi GAGAL 'percobaan-habis')."""
    async with conn.transaction():
        status = [b["status"] for b in await conn.fetch(SQL_PULIHKAN, MAX_ATTEMPTS, BASI_MENIT, ALASAN_PERCOBAAN_HABIS)]
    return status.count("MENUNGGU"), status.count("GAGAL")


async def tandai_gagal(conn: asyncpg.Connection, job_id: UUID, kode: str) -> None:
    periksa_kode(kode)
    async with conn.transaction():
        _harus_satu(await conn.execute(SQL_GAGAL, job_id, kode))


async def kembalikan_ke_menunggu(conn: asyncpg.Connection, job_id: UUID, *, kurangi_percobaan: bool = True) -> None:
    """Kembali ke MENUNGGU. `kurangi_percobaan` (bawaan) mengembalikan jatah yang baru dipakai: untuk masalah
    konfigurasi (kunci API ditolak) yang bukan salah pekerjaan. Galat sementara yang boleh habis jatahnya
    memanggil dengan False. attempts tidak pernah di bawah 0 (CHECK)."""
    async with conn.transaction():
        _harus_satu(await conn.execute(SQL_KEMBALI, job_id, 1 if kurangi_percobaan else 0))


async def selesaikan(
    conn: asyncpg.Connection,
    job_id: UUID,
    version_id: UUID,
    potongan_dengan_vektor: Sequence[tuple[Potongan, Sequence[float]]],
    model: str = MODEL,
) -> None:
    """Ganti seluruh potongan versi itu dan tandai SELESAI dalam satu transaksi; gagal di mana pun = rollback penuh."""
    baris = baris_potongan(version_id, potongan_dengan_vektor, model)  # validasi sebelum transaksi dibuka
    async with conn.transaction():
        await conn.execute(SQL_HAPUS_POTONGAN, version_id)
        await conn.executemany(SQL_SISIPKAN_POTONGAN, baris)
        _harus_satu(await conn.execute(SQL_SELESAI, job_id, version_id))


def _harus_satu(hasil: str) -> None:
    """`hasil` adalah status perintah asyncpg, mis. 'UPDATE 1'. Melempar di dalam transaksi => rollback."""
    if hasil != "UPDATE 1":
        raise PekerjaanTidakBerjalan
