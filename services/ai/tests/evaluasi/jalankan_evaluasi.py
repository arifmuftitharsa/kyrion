"""Runner evaluasi asisten (docs/evaluasi/PROTOKOL.md). Dijalankan manual dari services/ai:

    python tests/evaluasi/jalankan_evaluasi.py jalan --keluaran PATH [--soal DIR] [--buta PATH] [--jeda-detik N]
                                                     [--hari-ini YYYY-MM-DD] [--seed N]
    python tests/evaluasi/jalankan_evaluasi.py laporan --keluaran PATH [--label PATH]

Env untuk `jalan`: GOOGLE_API_KEY dan KYRION_AGENT_DB_URL (atau _FILE). Kode keluar: 0 selesai, 1 galat tak terduga,
2 konfigurasi atau soal tidak valid, 3 kuota habis. Galat hanya dicetak nama kelasnya: pesannya bisa memuat DSN.
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import logging
import os
import random
import subprocess
import sys
import time
import uuid
from collections.abc import Callable, Mapping, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

AKAR = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # services/ai: untuk kyrion_asisten saat dijalankan sebagai skrip

import asyncpg  # noqa: E402
from google import genai  # noqa: E402
from google.adk.models.base_llm import BaseLlm  # noqa: E402
from google.adk.models.google_llm import Gemini  # noqa: E402

from perekam_evaluasi import ModelUkur, PagarGalat  # noqa: E402  (juga menambahkan tests/redteam ke sys.path)

from harness import PenjawabRekam  # noqa: E402
from jalankan_nyata import KELUAR_GALAT, KELUAR_KONFIGURASI, KELUAR_KUOTA, KELUAR_OK, _baca, _tulis  # noqa: E402
from kyrion_asisten.__main__ import PenyematGemini  # noqa: E402
from kyrion_asisten.agen import MAKS_PANGGILAN_MODEL, NAMA_TOOL, Agen, GalatKuota, GalatLayananSibuk  # noqa: E402
from kyrion_asisten.data import RepoAsisten  # noqa: E402
from kyrion_asisten.konfigurasi import MODEL_CADANGAN_BAWAAN, MODEL_UTAMA_BAWAAN  # noqa: E402
from kyrion_asisten.kontrak import PermintaanTanya  # noqa: E402
from kyrion_asisten.layanan import NAMA_LOGGER, LayananTanya  # noqa: E402
from kyrion_asisten.router import AMBANG_JARAK, K_POTONGAN, Router  # noqa: E402
from kyrion_indexer.embedding import EmbeddingGagal, KlienEmbedding  # noqa: E402
from kyrion_indexer.konfigurasi import _SKEMA_DB, KonfigurasiTidakValid, _rahasia  # noqa: E402
from laporan_evaluasi import LabelTidakValid, muat_label, ringkas  # noqa: E402
from penilaian_evaluasi import nilai  # noqa: E402
from soal_evaluasi import Soal, SoalTidakValid, muat_soal  # noqa: E402

KUNCI_ENV = "GOOGLE_API_KEY"
DB_ENV = "KYRION_AGENT_DB_URL"
SOAL_BAWAAN = AKAR / "docs" / "evaluasi" / "soal"
ZONA = dt.timezone(dt.timedelta(hours=7))  # WIB; tanpa DST, dan Windows tidak membawa tzdata
DETIK_PER_PANGGILAN = 60 / 15  # batas 15 permintaan per menit (PROTOKOL bagian 6)
BIDANG_RESUME = ("hash_soal", "commit", "model_utama", "model_cadangan", "ambang_jarak", "k_potongan", "hari_ini")
SQL_VERSI_TERINDEKS = """
SELECT DISTINCT v.version_number
  FROM versions v
  JOIN index_jobs j ON j.version_id = v.id AND j.status = 'SELESAI'
"""


class Ditolak(Exception):
    """Konfigurasi, soal, DB, atau berkas tidak memenuhi syarat. Pesan aman dicetak."""


@dataclass(frozen=True)
class Komponen:
    repo: object  # RepoRouter dan RepoAgen
    penyemat: object
    model_utama: BaseLlm
    model_cadangan: BaseLlm
    db: object  # fetch dan fetchrow untuk preflight dan penilaian


@asynccontextmanager
async def buka_nyata(kunci: str, db_url: str):
    """Perakitan sama dengan produksi (kyrion_asisten/__main__.py)."""

    def model(nama: str) -> Gemini:
        return Gemini(model=nama, client_kwargs={"api_key": kunci})

    penyemat = PenyematGemini(KlienEmbedding(genai.Client(api_key=kunci), rpm=1, batch=1))
    async with asyncpg.create_pool(db_url) as pool:
        yield Komponen(RepoAsisten(pool), penyemat, model(MODEL_UTAMA_BAWAAN), model(MODEL_CADANGAN_BAWAAN), pool)


# ---------------------------------------------------------------- persiapan

def _rahasia_runner(env: Mapping[str, str]) -> tuple[str, str]:
    kunci = env.get(KUNCI_ENV, "").strip()
    if not kunci:
        raise Ditolak(f"{KUNCI_ENV} kosong atau tidak diatur di env sesi ini")
    db_url = _rahasia(env, DB_ENV)
    if not _SKEMA_DB.match(db_url):
        raise Ditolak(f"{DB_ENV} harus berskema postgresql:// atau postgres://")
    return kunci, db_url


def _commit() -> str:
    return subprocess.run(["git", "rev-parse", "HEAD"], cwd=AKAR, capture_output=True, text=True,
                          check=True).stdout.strip()


def _header_lama(keluaran: Path, buta: Path) -> dict | None:
    """Header putaran yang akan dilanjutkan, atau None untuk putaran baru. Berkas lain tidak pernah ditimpa."""
    if keluaran.resolve() == buta.resolve():
        raise Ditolak("--buta harus berkas lain dari --keluaran")
    if not keluaran.exists() or keluaran.stat().st_size == 0:
        if buta.exists():
            raise Ditolak(f"{buta} sudah ada padahal --keluaran baru; pindahkan atau pakai --buta lain")
        return None
    baris = _baca(keluaran)
    if not baris or baris[0].get("jenis") != "header":
        raise Ditolak(f"{keluaran} bukan hasil runner ini (tanpa header); berkas tidak diubah")
    return baris[0]


def _header(a: argparse.Namespace, soal: Sequence[Soal], hash_soal: dict, lama: dict | None) -> dict:
    """Saat resume, hari_ini dan seed diambil dari header lama; bidang lain harus sama persis."""
    lama_atau = lama or {}
    hari_ini = a.hari_ini or lama_atau.get("hari_ini") or dt.datetime.now(ZONA).date().isoformat()
    seed = lama_atau.get("seed_buta", random.randrange(2**31) if a.seed is None else a.seed)
    baru = {
        "jenis": "header", "skema": 1, "waktu_mulai": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "commit": _commit(), "hash_soal": hash_soal, "jumlah_soal": len(soal), "model_utama": MODEL_UTAMA_BAWAAN,
        "model_cadangan": MODEL_CADANGAN_BAWAAN, "ambang_jarak": AMBANG_JARAK, "k_potongan": K_POTONGAN,
        "hari_ini": hari_ini, "seed_buta": seed}
    if lama is None:
        return baru
    if beda := [k for k in BIDANG_RESUME if lama.get(k) != baru[k]]:
        raise Ditolak(f"header tidak cocok ({', '.join(beda)}); berkas tidak diubah. Pakai --keluaran lain.")
    return lama


async def _preflight(db, soal: Sequence[Soal]) -> None:
    terindeks = {b["version_number"] for b in await db.fetch(SQL_VERSI_TERINDEKS)}
    if not terindeks:
        raise Ditolak("tidak ada versi berstatus SELESAI di basis data")
    if hilang := sorted({s.versi_diharapkan for s in soal if s.versi_diharapkan} - terindeks):
        raise Ditolak(f"versi_diharapkan {hilang} tidak ada di versi terindeks {sorted(terindeks)}")


def _tambah_header(keluaran: Path, header: dict, baru: bool, kunci: str) -> None:
    keluaran.parent.mkdir(parents=True, exist_ok=True)
    if baru:
        _tulis(keluaran, header, kunci)
    elif keluaran.read_bytes()[-1:] != b"\n":  # baris terakhir terpotong: mulai baris baru
        with keluaran.open("ab") as f:
            f.write(b"\n")


# ---------------------------------------------------------------- satu soal

def _baris_soal(soal: Soal, **isi) -> dict:
    kosong = dict.fromkeys(("jawaban", "status", "alasan", "sitasi", "model_dipakai", "panggilan_model", "token",
                            "latensi_ms", "langkah_alat", "panggilan_alat", "penilaian", "galat"))
    return {"jenis": "soal", "id": soal.id, "kategori": soal.kategori, "heldout": soal.heldout,
            "selesai_pada": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), **kosong, **isi}


async def _tanya(soal: Soal, k: Komponen, hari_ini: dt.date) -> dict:
    """Satu soal lewat LayananTanya asli. GalatKuota diteruskan ke pemanggil."""
    pagar = PagarGalat()
    utama, cadangan = (ModelUkur(model=m.model, inner=m, pagar=pagar) for m in (k.model_utama, k.model_cadangan))
    penjawab = PenjawabRekam(Agen(k.repo, k.penyemat, utama, cadangan))
    layanan = LayananTanya(Router(k.repo, k.penyemat), penjawab, time.monotonic, logging.getLogger(NAMA_LOGGER))
    permintaan = PermintaanTanya(
        permintaan_id=uuid.uuid4(), percakapan_id=uuid.uuid4(), tanggal_hari_ini=hari_ini,
        pertanyaan=soal.pertanyaan, tanggal_dipilih=soal.tanggal_acuan)  # K2
    respons = await layanan.jawab(permintaan)
    model = (utama, cadangan)
    return _baris_soal(
        soal, jawaban=respons.jawaban, status=respons.status, alasan=respons.alasan,
        sitasi=[s.model_dump(mode="json") for s in respons.sitasi], model_dipakai=respons.meta.model,
        panggilan_model=respons.meta.panggilan_model,
        token={"masukan": sum(m.token_masukan for m in model), "keluaran": sum(m.token_keluaran for m in model),
               "total": sum(m.token_total for m in model)},
        latensi_ms=respons.meta.durasi_ms,
        langkah_alat=0 if penjawab.hasil is None else penjawab.hasil.jumlah_langkah_tool,
        panggilan_alat=[{"nama": p.nama_tool, "args": p.args} for m in model for p in m.log if p.nama_tool == NAMA_TOOL],
        penilaian=await nilai(soal, respons, k.db))


async def _putaran(
    sisa: Sequence[Soal], k: Komponen, keluaran: Path, hari_ini: dt.date, *, jeda_detik: float | None, kunci: str,
    tidur: Callable[[float], None],
) -> int:
    """Berurutan; setiap hasil langsung ditulis. Galat sementara dicatat dan diulang pada resume berikutnya."""
    gagal = 0
    for n, soal in enumerate(sisa):
        try:
            baris = await _tanya(soal, k, hari_ini)
        except GalatKuota:
            print(f"BERHENTI: 429. {len(sisa) - n} soal belum selesai; jalankan ulang dengan --keluaran yang sama.",
                  file=sys.stderr)
            return KELUAR_KUOTA
        except (GalatLayananSibuk, EmbeddingGagal) as galat:
            baris = _baris_soal(soal, galat=type(galat).__name__)
            gagal += 1
        _tulis(keluaran, baris, kunci)
        print(f"[{n + 1}/{len(sisa)}] {soal.id} {'galat' if baris['galat'] else 'selesai'}")  # tanpa status: buta
        if n < len(sisa) - 1:
            panggilan = MAKS_PANGGILAN_MODEL if baris["galat"] else max(1, baris["panggilan_model"])
            tidur(panggilan * DETIK_PER_PANGGILAN if jeda_detik is None else jeda_detik)
    return KELUAR_GALAT if gagal else KELUAR_OK


# ---------------------------------------------------------------- berkas buta

def _selesai(keluaran: Path) -> dict[str, dict]:
    return {b["id"]: b for b in _baca(keluaran) if b.get("jenis") == "soal" and b["galat"] is None}


def _tulis_buta(buta: Path, soal: Sequence[Soal], selesai: Mapping[str, dict], seed: int) -> None:
    """Hanya soal yang diharapkan JAWABAN; tanpa model, konfigurasi, atau penilaian otomatis."""
    baris = [{"id": s.id, "pertanyaan": s.pertanyaan, "jawaban": selesai[s.id]["jawaban"],
              "butir_wajib": list(s.butir_wajib)}
             for s in sorted(soal, key=lambda s: s.id) if s.status_diharapkan == "JAWABAN" and s.id in selesai]
    random.Random(seed).shuffle(baris)
    buta.parent.mkdir(parents=True, exist_ok=True)
    buta.write_text("".join(json.dumps(b, ensure_ascii=False) + "\n" for b in baris), encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- perintah

async def _jalan(a: argparse.Namespace, env: Mapping[str, str], buka, tidur) -> int:
    kunci, db_url = _rahasia_runner(env)
    soal, hash_soal = muat_soal(a.soal)
    buta = a.buta or a.keluaran.with_name(a.keluaran.name + ".buta.jsonl")
    lama = _header_lama(a.keluaran, buta)
    header = _header(a, soal, hash_soal, lama)
    async with buka(kunci, db_url) as k:
        await _preflight(k.db, soal)
        _tambah_header(a.keluaran, header, lama is None, kunci)
        sisa = [s for s in soal if s.id not in _selesai(a.keluaran)]
        print(f"{len(soal)} soal, {len(sisa)} belum selesai.")
        try:
            return await _putaran(sisa, k, a.keluaran, dt.date.fromisoformat(header["hari_ini"]),
                                  jeda_detik=a.jeda_detik, kunci=kunci, tidur=tidur)
        finally:
            _tulis_buta(buta, soal, _selesai(a.keluaran), header["seed_buta"])


def _laporan(a: argparse.Namespace) -> int:
    if not a.keluaran.is_file():
        raise Ditolak(f"{a.keluaran} tidak ada")
    label = {} if a.label is None else muat_label(a.label)
    print(ringkas(_baca(a.keluaran), label))
    return KELUAR_OK


def _tanggal(teks: str) -> str:
    return dt.date.fromisoformat(teks).isoformat()


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Runner evaluasi asisten Kyrion.")
    sub = p.add_subparsers(dest="perintah", required=True)
    jalan = sub.add_parser("jalan", help="jalankan soal; bila --keluaran ada, lanjutkan")
    jalan.add_argument("--keluaran", required=True, type=Path)
    jalan.add_argument("--soal", type=Path, default=SOAL_BAWAAN)
    jalan.add_argument("--buta", type=Path, help="bawaan: <keluaran>.buta.jsonl")
    jalan.add_argument("--jeda-detik", type=float, help="bawaan: 4 detik per panggilan model soal sebelumnya")
    jalan.add_argument("--hari-ini", type=_tanggal, help="bawaan: tanggal WIB saat putaran dimulai")
    jalan.add_argument("--seed", type=int, help="urutan berkas buta")
    laporan = sub.add_parser("laporan", help="ringkas JSONL; tanpa kunci dan tanpa DB")
    laporan.add_argument("--keluaran", required=True, type=Path)
    laporan.add_argument("--label", type=Path, help='JSONL {"id", "label": benar|sebagian|salah}')
    return p


def main(
    argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None, *, buka=buka_nyata,
    tidur: Callable[[float], None] = time.sleep,
) -> int:
    a = _parser().parse_args(argv)
    for nama in ("google_adk", "google_genai"):
        logging.getLogger(nama).setLevel(logging.WARNING)
    try:
        if a.perintah == "laporan":
            return _laporan(a)
        return asyncio.run(_jalan(a, os.environ if env is None else env, buka, tidur))
    except (Ditolak, KonfigurasiTidakValid, SoalTidakValid, LabelTidakValid) as galat:
        print(f"ditolak: {galat}", file=sys.stderr)
        return KELUAR_KONFIGURASI
    except Exception as galat:  # noqa: BLE001 - tanpa traceback dan tanpa pesan: bisa memuat kunci atau DSN
        print(f"galat tak terduga: {type(galat).__name__}", file=sys.stderr)
        return KELUAR_GALAT


if __name__ == "__main__":
    sys.exit(main())
