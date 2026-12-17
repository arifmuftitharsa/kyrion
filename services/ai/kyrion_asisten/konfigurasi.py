"""Konfigurasi layanan asisten; pola NAMA atau NAMA_FILE sama dengan indexer (N-13)."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field

# _rahasia dipakai bersama agar aturan secret indexer dan asisten tidak menyimpang.
from kyrion_indexer.konfigurasi import _SKEMA_DB, KonfigurasiTidakValid, _rahasia

PANJANG_TOKEN_MIN = 32
MODEL_UTAMA_BAWAAN = "gemini-3.5-flash-lite"
MODEL_CADANGAN_BAWAAN = "gemini-3.1-flash-lite"


@dataclass(frozen=True, slots=True)
class Konfigurasi:
    # repr=False: konfigurasi bisa tercetak lewat log atau traceback.
    token: str = field(repr=False)
    db_url: str = field(repr=False)
    google_api_key: str = field(repr=False)
    model_utama: str
    model_cadangan: str


def muat(env: Mapping[str, str]) -> Konfigurasi:
    """Membangun Konfigurasi dari `env`; melempar KonfigurasiTidakValid (pesan memuat nama variabel saja)."""
    token = _rahasia(env, "KYRION_AI_TOKEN")
    if len(token) < PANJANG_TOKEN_MIN:
        raise KonfigurasiTidakValid(f"KYRION_AI_TOKEN minimal {PANJANG_TOKEN_MIN} karakter")
    db_url = _rahasia(env, "KYRION_AGENT_DB_URL")
    if not _SKEMA_DB.match(db_url):
        raise KonfigurasiTidakValid("KYRION_AGENT_DB_URL harus berskema postgresql:// atau postgres://")
    return Konfigurasi(
        token=token,
        db_url=db_url,
        google_api_key=_rahasia(env, "GOOGLE_API_KEY"),
        model_utama=env.get("KYRION_MODEL_UTAMA", "").strip() or MODEL_UTAMA_BAWAAN,
        model_cadangan=env.get("KYRION_MODEL_CADANGAN", "").strip() or MODEL_CADANGAN_BAWAAN,
    )
