"""Alur satu pekerjaan indeks (F-44): verifikasi -> ekstraksi -> pemotongan -> embedding -> penulisan.

Sumber byte PDF adalah berkas di KYRION_STORAGE_DIR (kunci `versions.file_key`, dibuat apps/web oleh
lib/penyimpanan.ts), bukan basis data; peran kyrion_indexer hanya membaca kolom verifikasi `versions`.
Folder itu dipasang baca-saja untuk indexer.

Dependensi I/O (berkas, kunci, embedding, verifikasi) disuntik lewat `Dependensi` supaya alur bisa diuji dengan tiruan.
Log hanya memuat id, kode, dan jumlah; tidak pernah isi dokumen, kunci, atau URL DB.
"""

from __future__ import annotations

import asyncio
import logging
import re
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
from uuid import UUID

import asyncpg

from . import antrean
from .antrean import ALASAN_PERCOBAAN_HABIS, MAX_ATTEMPTS, Pekerjaan, PekerjaanTidakBerjalan
from .ekstraksi import EkstraksiGagal, ekstrak
from .embedding import EmbeddingGagal, KunciDitolak
from .log import NAMA_LOGGER, catat, ringkas_galat
from .potong import Potongan, potong
from .verifikasi import (
    MAX_INPUT_BYTES,
    BarisKunciDb,
    HasilVerifikasi,
    KandidatVersi,
    Keyring,
    KeyringTidakValid,
    KunciIndukTidakValid,
    verifikasi_versi,
)

SELESAI, GAGAL, DITUNDA, HILANG = "selesai", "gagal", "ditunda", "hilang"

_POLA_KUNCI_BERKAS = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.pdf")
_MAKS_LOG_HALAMAN = 20

SQL_VERSI = """
SELECT id, regulation_id, version_number, effective_date, status::text AS status, file_key, file_name, file_size,
       file_sha256, integrity_tag, signature, signing_key_id, approved_by_id, approved_at
  FROM versions WHERE id = $1
"""
SQL_KUNCI = "SELECT id, public_key, status::text AS status, created_at, rotated_at, revoked_at FROM signing_keys"
# Aksi sistem: pelaku NULL (CHECK audit_logs_actor_check), tanpa teks dokumen; keterangan hanya kode galat.
SQL_AUDIT_GAGAL_VERIFIKASI = (
    "INSERT INTO audit_logs (actor_id, action, object_type, object_id, keterangan) "
    "VALUES (NULL, 'GAGAL_VERIFIKASI', 'version', $1, $2)"
)


class BerkasBermasalah(Exception):
    """Berkas versi tidak bisa dibaca dari penyimpanan; `kode` dipakai sebagai alasan gagal verifikasi."""

    def __init__(self, kode: str) -> None:
        super().__init__(kode)
        self.kode = kode


class StorageTidakTersedia(Exception):
    """Root penyimpanan tidak ada, bukan direktori, atau tidak terbaca: galat lingkungan, bukan salah satu versi."""


class KonfigurasiRusak(Exception):
    """Keyring, kunci induk, atau root penyimpanan tidak tersedia: masalah lingkungan, bukan salah pekerjaan.
    Proses berhenti; pekerjaan dikembalikan ke antrean tanpa GAGAL dan tanpa audit."""

    def __init__(self, kode: str) -> None:
        super().__init__(kode)
        self.kode = kode


class BacaBerkasStorage:
    """Membaca `<root>/<file_key>`; kunci divalidasi (format UUID.pdf, tanpa keluar dari root) dan ukuran dibatasi.

    Dua jenis kegagalan dibedakan: root bermasalah -> StorageTidakTersedia (lingkungan); root sehat tetapi berkas
    versi itu tidak ada, terlalu besar, atau kuncinya tidak valid -> BerkasBermasalah (gagal verifikasi per versi)."""

    def __init__(self, root: Path) -> None:
        self._root = root.resolve()

    def _pastikan_root(self) -> None:
        try:
            ada = self._root.is_dir()
        except OSError:
            ada = False
        if not ada:
            raise StorageTidakTersedia

    def __call__(self, key: str) -> bytes:
        self._pastikan_root()
        if not _POLA_KUNCI_BERKAS.fullmatch(key):
            raise BerkasBermasalah("berkas-tidak-valid")
        lokasi = (self._root / key).resolve()
        if lokasi.parent != self._root or lokasi.is_dir():  # di Windows membuka folder memberi PermissionError
            raise BerkasBermasalah("berkas-tidak-valid")
        try:
            with lokasi.open("rb") as f:
                data = f.read(MAX_INPUT_BYTES + 1)  # tidak pernah memuat lebih dari batas + 1 byte
        except FileNotFoundError:
            self._pastikan_root()  # root bisa hilang di antara pemeriksaan dan pembukaan (mount lepas)
            raise BerkasBermasalah("berkas-tidak-ada") from None
        except OSError:
            # Izin ditolak, galat I/O, mount rusak: bukan sifat versi ini, jadi jangan menandainya GAGAL.
            raise StorageTidakTersedia from None
        if len(data) > MAX_INPUT_BYTES:
            raise BerkasBermasalah("berkas-terlalu-besar")
        return data


@dataclass(frozen=True)
class Dependensi:
    baca_berkas: Callable[[str], bytes]
    muat_kunci_induk: Callable[[], bytes]  # dibaca per pekerjaan: rotasi/pemasangan ulang berlaku tanpa restart
    muat_keyring: Callable[[], Keyring]
    embed: Callable[[Sequence[Potongan]], list[list[float]]]
    verifikasi: Callable[..., HasilVerifikasi] = verifikasi_versi
    salin: Callable[[bytes], str] | None = None  # PNG gambar isi -> teks; None = gambar tidak disalin
    logger: logging.Logger = field(default_factory=lambda: logging.getLogger(NAMA_LOGGER))


@dataclass(frozen=True)
class Ringkasan:
    diproses: int
    ditunda: bool  # berhenti karena galat sementara; lanjut pada siklus berikutnya


# ---- pembacaan DB ----


async def muat_versi(conn: asyncpg.Connection, version_id: UUID) -> tuple[KandidatVersi, str | None]:
    r = await conn.fetchrow(SQL_VERSI, version_id)
    if r is None:
        raise LookupError("versi tidak ditemukan")
    kandidat = KandidatVersi(
        id=str(r["id"]),
        regulation_id=str(r["regulation_id"]),
        version_number=r["version_number"],
        effective_date=r["effective_date"].isoformat(),
        status=r["status"],
        file_sha256=r["file_sha256"],
        file_name=r["file_name"],
        file_size=r["file_size"],
        integrity_tag=r["integrity_tag"],
        signature=bytes(r["signature"]) if r["signature"] is not None else None,
        signing_key_id=r["signing_key_id"],
        approved_by_id=str(r["approved_by_id"]) if r["approved_by_id"] is not None else None,
        approved_at=r["approved_at"],
    )
    return kandidat, r["file_key"]


async def muat_kunci_db(conn: asyncpg.Connection) -> list[BarisKunciDb]:
    return [
        BarisKunciDb(r["id"], bytes(r["public_key"]), r["status"], r["created_at"], r["rotated_at"], r["revoked_at"])
        for r in await conn.fetch(SQL_KUNCI)
    ]


# ---- langkah ----


def _verifikasi(
    dep: Dependensi, kandidat: KandidatVersi, file_key: str | None, kunci_db: list[BarisKunciDb]
) -> tuple[bytes | None, str | None]:
    """(byte berkas, None) bila lolos; (None, kode alasan) bila gagal. Satu pembacaan berkas dipakai seluruh langkah."""
    if file_key is None:
        return None, "tanpa-berkas"
    try:
        berkas = dep.baca_berkas(file_key)
    except BerkasBermasalah as galat:
        return None, galat.kode
    hasil = dep.verifikasi(
        berkas=berkas,
        kandidat=kandidat,
        kunci_induk=dep.muat_kunci_induk(),
        keyring=dep.muat_keyring(),
        kunci_db=kunci_db,
    )
    return (berkas, None) if hasil.lolos else (None, hasil.alasan)


async def _gagal_verifikasi(conn: asyncpg.Connection, job: Pekerjaan, kode: str) -> None:
    """GAGAL dan audit GAGAL_VERIFIKASI dalam SATU transaksi: keduanya tercatat atau tidak sama sekali."""
    async with conn.transaction():
        await antrean.tandai_gagal(conn, job.job_id, kode)
        await conn.execute(SQL_AUDIT_GAGAL_VERIFIKASI, job.version_id, kode)


async def _alur(conn: asyncpg.Connection, dep: Dependensi, job: Pekerjaan) -> str:
    awal = time.monotonic()
    ids = {"job_id": str(job.job_id), "version_id": str(job.version_id)}
    catat(dep.logger, "pekerjaan_mulai", percobaan=job.attempts, **ids)

    if job.attempts > MAX_ATTEMPTS:
        return await _gagal(conn, dep, job, ALASAN_PERCOBAAN_HABIS)

    kandidat, file_key = await muat_versi(conn, job.version_id)
    kunci_db = await muat_kunci_db(conn)
    berkas, alasan = await asyncio.to_thread(_verifikasi, dep, kandidat, file_key, kunci_db)
    if berkas is None:
        await _gagal_verifikasi(conn, job, alasan)
        catat(dep.logger, "verifikasi_gagal", tingkat=logging.WARNING, kode=alasan, **ids)
        return GAGAL

    dokumen = await asyncio.to_thread(ekstrak, berkas, dep.salin)
    for halaman, kode in dokumen.gambar_gagal[:_MAKS_LOG_HALAMAN]:
        catat(dep.logger, "gambar_tak_terbaca", tingkat=logging.WARNING, halaman=halaman, kode=kode, **ids)
    for halaman in dokumen.halaman_minim_teks[:_MAKS_LOG_HALAMAN]:
        catat(dep.logger, "halaman_minim_teks", halaman=halaman, **ids)
    potongan = potong(dokumen)
    if not potongan:
        return await _gagal(conn, dep, job, "potongan-kosong")
    vektor = await asyncio.to_thread(dep.embed, potongan)
    await antrean.selesaikan(conn, job.job_id, job.version_id, list(zip(potongan, vektor, strict=True)))
    catat(dep.logger, "pekerjaan_selesai", jumlah=len(potongan), durasi_ms=int((time.monotonic() - awal) * 1000), **ids)
    return SELESAI


async def _gagal(conn: asyncpg.Connection, dep: Dependensi, job: Pekerjaan, kode: str) -> str:
    await antrean.tandai_gagal(conn, job.job_id, kode)
    catat(
        dep.logger,
        "pekerjaan_gagal",
        tingkat=logging.WARNING,
        kode=kode,
        job_id=str(job.job_id),
        version_id=str(job.version_id),
    )
    return GAGAL


async def _dengan_galat_dikenal(conn: asyncpg.Connection, dep: Dependensi, job: Pekerjaan) -> str:
    ids: dict[str, Any] = {"job_id": str(job.job_id), "version_id": str(job.version_id)}
    try:
        return await _alur(conn, dep, job)
    except PekerjaanTidakBerjalan:
        raise
    except EkstraksiGagal as galat:
        return await _gagal(conn, dep, job, galat.kode)
    except EmbeddingGagal as galat:
        if not galat.sementara:
            return await _gagal(conn, dep, job, galat.kode)
        # Jatah percobaan tetap terpakai: galat sementara yang terus berulang akhirnya 'percobaan-habis'.
        await antrean.kembalikan_ke_menunggu(conn, job.job_id, kurangi_percobaan=False)
        catat(dep.logger, "pekerjaan_ditunda", tingkat=logging.WARNING, kode=galat.kode, **ids)
        return DITUNDA
    except KunciDitolak as galat:
        # Masalah konfigurasi, bukan salah pekerjaan: jatah dikembalikan, proses berhenti.
        await antrean.kembalikan_ke_menunggu(conn, job.job_id, kurangi_percobaan=True)
        catat(dep.logger, "proses_berhenti", tingkat=logging.ERROR, kode=galat.kode, **ids)
        raise
    except (KunciIndukTidakValid, KeyringTidakValid, StorageTidakTersedia) as galat:
        kode = {
            KunciIndukTidakValid: "kunci-induk-tidak-valid",
            KeyringTidakValid: "keyring-tidak-valid",
            StorageTidakTersedia: "storage-tidak-tersedia",
        }[type(galat)]
        await antrean.kembalikan_ke_menunggu(conn, job.job_id, kurangi_percobaan=True)
        catat(dep.logger, "proses_berhenti", tingkat=logging.ERROR, kode=kode, **ids)
        raise KonfigurasiRusak(kode) from None
    except Exception as galat:
        catat(dep.logger, "galat_tak_dikenal", tingkat=logging.ERROR, **ids, **ringkas_galat(galat))
        try:
            await antrean.kembalikan_ke_menunggu(conn, job.job_id, kurangi_percobaan=False)
        except Exception as galat_kembali:  # noqa: BLE001 - koneksi bisa sudah putus; galat asli tetap naik
            catat(dep.logger, "kembalikan_gagal", tingkat=logging.ERROR, **ids, **ringkas_galat(galat_kembali))
        raise


async def proses_pekerjaan(conn: asyncpg.Connection, dep: Dependensi, job: Pekerjaan) -> str:
    """Memproses satu pekerjaan yang sudah diklaim. Mengembalikan SELESAI/GAGAL/DITUNDA/HILANG.
    Naik: KunciDitolak, KonfigurasiRusak, dan galat tak dikenal (pemanggil menghentikan proses)."""
    try:
        return await _dengan_galat_dikenal(conn, dep, job)
    except PekerjaanTidakBerjalan:
        # Sudah dipulihkan sebagai basi atau diambil pihak lain: pemilik barunya yang menentukan nasibnya.
        catat(
            dep.logger,
            "pekerjaan_hilang",
            tingkat=logging.WARNING,
            job_id=str(job.job_id),
            version_id=str(job.version_id),
        )
        return HILANG


async def proses_antrean(conn: asyncpg.Connection, dep: Dependensi, *, maks: int | None = None) -> Ringkasan:
    """Satu siklus: pulihkan pekerjaan basi, lalu proses sampai antrean kosong (atau `maks`).
    Berhenti lebih awal setelah galat sementara supaya pekerjaan yang sama tidak diklaim ulang seketika."""
    dipulihkan, gagal = await antrean.pulihkan_basi(conn)
    if dipulihkan:
        catat(dep.logger, "antrean_dipulihkan", tingkat=logging.WARNING, jumlah=dipulihkan)
    if gagal:
        catat(dep.logger, "antrean_basi_gagal", tingkat=logging.WARNING, jumlah=gagal)
    diproses = 0
    while maks is None or diproses < maks:
        job = await antrean.ambil_pekerjaan(conn)
        if job is None:
            break
        hasil = await proses_pekerjaan(conn, dep, job)
        diproses += 1
        if hasil == DITUNDA:
            return Ringkasan(diproses, True)
    return Ringkasan(diproses, False)
