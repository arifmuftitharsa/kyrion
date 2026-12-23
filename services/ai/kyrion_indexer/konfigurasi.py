"""Konfigurasi indexer dari variabel lingkungan atau berkas secret (N-13).

Rahasia (URL DB, kunci API) boleh diberikan langsung (NAMA) atau lewat berkas (NAMA_FILE),
tidak keduanya. Pesan galat hanya menyebut nama variabel, tidak pernah nilainya.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field
from pathlib import Path

_SKEMA_DB = re.compile(r"^postgres(ql)?://")
MODEL_SALIN_BAWAAN = "gemini-3.5-flash-lite"


class KonfigurasiTidakValid(Exception):
    """Konfigurasi kurang atau salah; pesan memuat nama variabel saja."""


@dataclass(frozen=True, slots=True)
class Konfigurasi:
    # repr=False: konfigurasi bisa tercetak lewat log atau traceback.
    db_url: str = field(repr=False)
    google_api_key: str = field(repr=False)
    storage_dir: Path
    keyring_file: Path
    # Hanya lokasinya; isi kunci induk dibaca modul verifikasi dan tidak disimpan di sini.
    master_key_file: Path
    embed_rpm: int
    embed_batch: int
    polling_detik: int
    salin_model: str = MODEL_SALIN_BAWAAN


def _rahasia(env: Mapping[str, str], nama: str) -> str:
    langsung = env.get(nama, "").strip()
    lokasi = env.get(f"{nama}_FILE", "").strip()
    if langsung and lokasi:
        raise KonfigurasiTidakValid(f"{nama} dan {nama}_FILE diisi bersamaan; pilih satu")
    if lokasi:
        try:
            nilai = Path(lokasi).read_text(encoding="utf-8").strip()
        except OSError:
            raise KonfigurasiTidakValid(f"{nama}_FILE tidak dapat dibaca") from None
    else:
        nilai = langsung
    if not nilai:
        raise KonfigurasiTidakValid(f"{nama} belum diisi")
    return nilai


def _lokasi(env: Mapping[str, str], nama: str, *, folder: bool) -> Path:
    nilai = env.get(nama, "").strip()
    if not nilai:
        raise KonfigurasiTidakValid(f"{nama} belum diisi")
    path = Path(nilai)
    if not (path.is_dir() if folder else path.is_file()):
        raise KonfigurasiTidakValid(f"{nama} bukan {'folder' if folder else 'berkas'} yang ada")
    return path


def _bilangan(env: Mapping[str, str], nama: str, bawaan: int, minimum: int, maksimum: int) -> int:
    teks = env.get(nama, "").strip()
    if not teks:
        return bawaan
    try:
        nilai = int(teks)
    except ValueError:
        raise KonfigurasiTidakValid(f"{nama} harus bilangan bulat") from None
    if not minimum <= nilai <= maksimum:
        raise KonfigurasiTidakValid(f"{nama} harus antara {minimum} dan {maksimum}")
    return nilai


def muat(env: Mapping[str, str]) -> Konfigurasi:
    """Membangun Konfigurasi dari `env` (mis. os.environ); melempar KonfigurasiTidakValid."""
    db_url = _rahasia(env, "KYRION_INDEXER_DB_URL")
    if not _SKEMA_DB.match(db_url):
        raise KonfigurasiTidakValid("KYRION_INDEXER_DB_URL harus berskema postgresql:// atau postgres://")
    return Konfigurasi(
        db_url=db_url,
        google_api_key=_rahasia(env, "GOOGLE_API_KEY"),
        storage_dir=_lokasi(env, "KYRION_STORAGE_DIR", folder=True),
        keyring_file=_lokasi(env, "KYRION_KEYRING_FILE", folder=False),
        master_key_file=_lokasi(env, "KYRION_MASTER_KEY_FILE", folder=False),
        # shortcut: bawaan konservatif tanpa angka resmi (batas free tier embedding belum tercatat); ganti setelah dicek di AI Studio.
        embed_rpm=_bilangan(env, "KYRION_EMBED_RPM", 10, 1, 1000),
        # shortcut: 16 tebakan konservatif; batas Content per panggilan belum diketahui.
        embed_batch=_bilangan(env, "KYRION_EMBED_BATCH", 16, 1, 100),
        polling_detik=_bilangan(env, "KYRION_POLLING_DETIK", 10, 1, 3600),
        salin_model=env.get("KYRION_SALIN_MODEL", "").strip() or MODEL_SALIN_BAWAAN,
    )
