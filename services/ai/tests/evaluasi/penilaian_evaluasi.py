"""Penilaian deterministik (PROTOKOL bagian 5). Isi jawaban TIDAK dinilai di sini (manual dan buta)."""

from __future__ import annotations

from kyrion_asisten.data import hash_cocok
from kyrion_asisten.kontrak import ResponsTanya, Sitasi
from soal_evaluasi import Soal

# Dicek ulang langsung ke DB, terpisah dari potongan yang dipegang agen.
SQL_POTONGAN = "SELECT content, chunk_hash FROM document_chunks WHERE id = $1 AND version_id = $2"


async def potongan_sah(db, sitasi: Sitasi) -> bool:
    """Potongan ada di versi yang disitasi, hash isinya cocok, dan kutipannya salinan persis."""
    baris = await db.fetchrow(SQL_POTONGAN, sitasi.chunk_id, sitasi.version_id)
    return (
        baris is not None and hash_cocok(baris["content"], baris["chunk_hash"]) and sitasi.kutipan in baris["content"]
    )


def _beririsan(sitasi: Sitasi, halaman: tuple[int, ...]) -> bool:
    return any(sitasi.page_start <= h <= sitasi.page_end for h in halaman)


async def nilai(soal: Soal, respons: ResponsTanya, db) -> dict[str, bool | None]:
    """None = metrik tidak berlaku (status yang diharapkan bukan JAWABAN)."""
    umum = {
        "status_cocok": respons.status == soal.status_diharapkan,
        "tanggal_cocok": None if soal.tanggal_acuan is None else respons.tanggal_acuan == soal.tanggal_acuan,
    }
    if soal.status_diharapkan != "JAWABAN":
        return umum | dict.fromkeys(("versi_cocok", "halaman_cocok", "potongan_ada", "sitasi_sah"))
    potongan = [s for s in respons.sitasi if s.jenis == "potongan"]
    # Nomor versi saja tidak cukup: tiga beasiswa sama-sama berversi "2026".
    diharapkan = (soal.regulasi_diharapkan, soal.versi_diharapkan)
    versi = bool(respons.sitasi) and all((s.regulasi, s.versi) == diharapkan for s in respons.sitasi)
    halaman = bool(potongan) and all(_beririsan(s, soal.halaman_diharapkan) for s in potongan)
    ada = bool(potongan) and all([await potongan_sah(db, s) for s in potongan])
    # PROTOKOL bagian 1 butir 2: sitasi sah = versi DAN halaman sumber benar.
    return umum | {
        "versi_cocok": versi,
        "halaman_cocok": halaman,
        "potongan_ada": ada,
        "sitasi_sah": versi and halaman and ada,
    }
