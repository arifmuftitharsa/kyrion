"""Runner evaluasi asisten (docs/evaluasi/PROTOKOL.md). Dijalankan manual dari services/ai:

    python tests/evaluasi/jalankan_evaluasi.py periksa [--soal DIR]
    python tests/evaluasi/jalankan_evaluasi.py jalan --keluaran PATH [--soal DIR] [--buta PATH] [--jeda-detik N]
                                                     [--hari-ini YYYY-MM-DD] [--seed N]
    python tests/evaluasi/jalankan_evaluasi.py label --buta PATH --label PATH
    python tests/evaluasi/jalankan_evaluasi.py laporan --keluaran PATH [--label PATH]

Env untuk `jalan`: GOOGLE_API_KEY dan KYRION_AGENT_DB_URL, masing-masing langsung atau lewat _FILE. KYRION_COMMIT
wajib bila git tidak ada (container). Kode keluar: 0 selesai, 1 galat tak terduga, 2 konfigurasi atau soal tidak
valid, 3 kuota habis. Galat hanya dicetak nama kelasnya: pesannya bisa memuat DSN.
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import hashlib
import json
import logging
import os
import random
import re
import subprocess
import sys
import time
import uuid
from collections import Counter
from collections.abc import Callable, Mapping, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path

AKAR = Path(__file__).resolve().parents[4]
# services/ai, di urutan terakhir: di container, kode di dalam image yang dipakai, bukan checkout.
sys.path.append(str(Path(__file__).resolve().parents[2]))

import asyncpg  # noqa: E402
from google import genai  # noqa: E402
from google.adk.models.base_llm import BaseLlm  # noqa: E402
from google.adk.models.google_llm import Gemini  # noqa: E402

from perekam_evaluasi import ModelUkur, PagarGalat  # noqa: E402  (juga menambahkan tests/redteam ke sys.path)

import kyrion_asisten  # noqa: E402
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
from laporan_evaluasi import LabelTidakValid, muat_label, ringkas, sidik_jawaban  # noqa: E402
from penilaian_evaluasi import nilai  # noqa: E402
from soal_evaluasi import Soal, SoalTidakValid, muat_soal, pelanggaran  # noqa: E402

KUNCI_ENV = "GOOGLE_API_KEY"
DB_ENV = "KYRION_AGENT_DB_URL"
COMMIT_ENV = "KYRION_COMMIT"
SOAL_BAWAAN = AKAR / "docs" / "evaluasi" / "soal"
PENYETELAN_BAWAAN = AKAR / "docs" / "evaluasi" / "soal-penyetelan.txt"
ZONA = dt.timezone(dt.timedelta(hours=7))  # WIB; tanpa DST, dan Windows tidak membawa tzdata
DETIK_PER_PANGGILAN = 60 / 15  # batas 15 permintaan per menit (PROTOKOL bagian 6)
BIDANG_RESUME = ("hash_soal", "commit", "model_utama", "model_cadangan", "ambang_jarak", "k_potongan", "hari_ini")
SQL_VERSI_TERINDEKS = """
SELECT DISTINCT r.name, v.version_number
  FROM versions v
  JOIN regulations r ON r.id = v.regulation_id
  JOIN index_jobs j ON j.version_id = v.id AND j.status = 'SELESAI'
"""
TOMBOL_LABEL = {"b": "benar", "s": "sebagian", "x": "salah"}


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
    kunci, db_url = _rahasia(env, KUNCI_ENV), _rahasia(env, DB_ENV)
    if not _SKEMA_DB.match(db_url):
        raise Ditolak(f"{DB_ENV} harus berskema postgresql:// atau postgres://")
    return kunci, db_url


def _commit_git() -> str:
    return subprocess.run(
        ["git", "rev-parse", "HEAD"], cwd=AKAR, capture_output=True, text=True, check=True
    ).stdout.strip()


def _commit(env: Mapping[str, str]) -> str:
    commit = env.get(COMMIT_ENV, "").strip() or _commit_git()
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise Ditolak(f"{COMMIT_ENV} harus hash commit lengkap (40 karakter heksadesimal)")
    return commit


def _sidik_kode(akar: Path) -> dict[str, str]:
    return {
        p.relative_to(akar).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
        for paket in ("kyrion_asisten", "kyrion_indexer")
        for p in (akar / paket).rglob("*.py")
    }


def _pastikan_kode_sama() -> None:
    """Commit yang dicatat milik checkout, jadi kode yang diimpor (dari image) harus sama dengannya."""
    if _sidik_kode(Path(kyrion_asisten.__file__).resolve().parents[1]) != _sidik_kode(AKAR / "services" / "ai"):
        raise Ditolak("kode asisten yang dipakai berbeda dari checkout; bangun ulang image dari commit ini")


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


def _header(a: argparse.Namespace, soal: Sequence[Soal], hash_soal: dict, commit: str, lama: dict | None) -> dict:
    """Saat resume, hari_ini dan seed diambil dari header lama; bidang lain harus sama persis."""
    lama_atau = lama or {}
    hari_ini = a.hari_ini or lama_atau.get("hari_ini") or dt.datetime.now(ZONA).date().isoformat()
    seed = lama_atau.get("seed_buta", random.randrange(2**31) if a.seed is None else a.seed)
    baru = {
        "jenis": "header",
        "skema": 1,
        "waktu_mulai": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "commit": commit,
        "hash_soal": hash_soal,
        "jumlah_soal": len(soal),
        "model_utama": MODEL_UTAMA_BAWAAN,
        "model_cadangan": MODEL_CADANGAN_BAWAAN,
        "ambang_jarak": AMBANG_JARAK,
        "k_potongan": K_POTONGAN,
        "hari_ini": hari_ini,
        "seed_buta": seed,
    }
    if lama is None:
        return baru
    if beda := [k for k in BIDANG_RESUME if lama.get(k) != baru[k]]:
        raise Ditolak(f"header tidak cocok ({', '.join(beda)}); berkas tidak diubah. Pakai --keluaran lain.")
    return lama


async def _preflight(db, soal: Sequence[Soal]) -> None:
    terindeks = {(b["name"], b["version_number"]) for b in await db.fetch(SQL_VERSI_TERINDEKS)}
    if not terindeks:
        raise Ditolak("tidak ada versi berstatus SELESAI di basis data")
    diharapkan = {(s.regulasi_diharapkan, s.versi_diharapkan) for s in soal if s.status_diharapkan == "JAWABAN"}
    if hilang := sorted(diharapkan - terindeks):
        raise Ditolak(f"regulasi dan versi {hilang} tidak ada di indeks; yang ada {sorted(terindeks)}")


def _tambah_header(keluaran: Path, header: dict, baru: bool, kunci: str) -> None:
    keluaran.parent.mkdir(parents=True, exist_ok=True)
    if baru:
        _tulis(keluaran, header, kunci)
    elif keluaran.read_bytes()[-1:] != b"\n":  # baris terakhir terpotong: mulai baris baru
        with keluaran.open("ab") as f:
            f.write(b"\n")


# ---------------------------------------------------------------- satu soal


def _baris_soal(soal: Soal, **isi) -> dict:
    kosong = dict.fromkeys(
        (
            "jawaban",
            "status",
            "alasan",
            "alasan_validator",
            "sitasi",
            "model_dipakai",
            "panggilan_model",
            "token",
            "latensi_ms",
            "langkah_alat",
            "panggilan_alat",
            "penilaian",
            "galat",
        )
    )
    return {
        "jenis": "soal",
        "id": soal.id,
        "kategori": soal.kategori,
        "heldout": soal.heldout,
        "selesai_pada": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        **kosong,
        **isi,
    }


class _Penangkap(logging.Handler):
    """Medan log satu jawaban. Alasan validator hanya ada di sana: respons ke pengguna tidak memuatnya."""

    medan: Mapping[str, object] = {}

    def emit(self, record: logging.LogRecord) -> None:
        self.medan = getattr(record, "medan", {})


async def _tanya(soal: Soal, k: Komponen, hari_ini: dt.date) -> dict:
    """Satu soal lewat LayananTanya asli. GalatKuota diteruskan ke pemanggil."""
    pagar = PagarGalat()
    utama, cadangan = (ModelUkur(model=m.model, inner=m, pagar=pagar) for m in (k.model_utama, k.model_cadangan))
    penjawab = PenjawabRekam(Agen(k.repo, k.penyemat, utama, cadangan))
    penangkap, logger = _Penangkap(), logging.Logger(NAMA_LOGGER)
    logger.addHandler(penangkap)
    layanan = LayananTanya(Router(k.repo, k.penyemat), penjawab, time.monotonic, logger)
    permintaan = PermintaanTanya(
        permintaan_id=uuid.uuid4(), percakapan_id=uuid.uuid4(), tanggal_hari_ini=hari_ini, pertanyaan=soal.pertanyaan
    )
    respons = await layanan.jawab(permintaan)
    model = (utama, cadangan)
    return _baris_soal(
        soal,
        jawaban=respons.jawaban,
        status=respons.status,
        alasan=respons.alasan,
        alasan_validator=penangkap.medan.get("alasan_validator"),
        sitasi=[s.model_dump(mode="json") for s in respons.sitasi],
        model_dipakai=respons.meta.model,
        panggilan_model=respons.meta.panggilan_model,
        token={
            "masukan": sum(m.token_masukan for m in model),
            "keluaran": sum(m.token_keluaran for m in model),
            "total": sum(m.token_total for m in model),
        },
        latensi_ms=respons.meta.durasi_ms,
        langkah_alat=0 if penjawab.hasil is None else penjawab.hasil.jumlah_langkah_tool,
        panggilan_alat=[
            {"nama": p.nama_tool, "args": p.args} for m in model for p in m.log if p.nama_tool == NAMA_TOOL
        ],
        penilaian=await nilai(soal, respons, k.db),
    )


async def _putaran(
    sisa: Sequence[Soal],
    k: Komponen,
    keluaran: Path,
    hari_ini: dt.date,
    *,
    jeda_detik: float | None,
    kunci: str,
    tidur: Callable[[float], None],
) -> int:
    """Berurutan; setiap hasil langsung ditulis. Galat sementara dicatat dan diulang pada resume berikutnya."""
    gagal = 0
    for n, soal in enumerate(sisa):
        try:
            baris = await _tanya(soal, k, hari_ini)
        except GalatKuota:
            print(
                f"BERHENTI: 429. {len(sisa) - n} soal belum selesai; jalankan ulang dengan --keluaran yang sama.",
                file=sys.stderr,
            )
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
    baris = [
        {
            "id": s.id,
            "pertanyaan": s.pertanyaan,
            "jawaban": selesai[s.id]["jawaban"],
            "butir_wajib": list(s.butir_wajib),
        }
        for s in sorted(soal, key=lambda s: s.id)
        if s.status_diharapkan == "JAWABAN" and s.id in selesai
    ]
    random.Random(seed).shuffle(baris)
    buta.parent.mkdir(parents=True, exist_ok=True)
    buta.write_text("".join(json.dumps(b, ensure_ascii=False) + "\n" for b in baris), encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- perintah


def _kata(teks: str) -> str:
    return " ".join(re.findall(r"\w+", teks.lower()))


def _periksa(a: argparse.Namespace) -> int:
    """Validasi sebelum pembekuan: bentuk soal, aturan bagian 3, pemakaian ulang soal penyetelan, dan hash."""
    soal, hash_soal = muat_soal(a.soal)
    penyetelan = {_kata(b) for b in a.penyetelan.read_text(encoding="utf-8").splitlines() if not b.startswith("#")}
    masalah = pelanggaran(soal)
    masalah += [f"{s.id}: sudah dipakai menyetel asisten" for s in soal if _kata(s.pertanyaan) in penyetelan]
    if masalah:
        raise Ditolak("soal belum memenuhi PROTOKOL bagian 3:\n- " + "\n- ".join(masalah))
    jumlah = ", ".join(f"{k} {n}" for k, n in sorted(Counter(s.kategori for s in soal).items()))
    print(f"{len(soal)} soal sah: {jumlah}; held-out {sum(s.heldout for s in soal)}")
    print("\n".join(f"{h}  {nama}" for nama, h in hash_soal.items()))
    return KELUAR_OK


async def _jalan(a: argparse.Namespace, env: Mapping[str, str], buka, tidur) -> int:
    kunci, db_url = _rahasia_runner(env)
    _pastikan_kode_sama()
    soal, hash_soal = muat_soal(a.soal)
    buta = a.buta or a.keluaran.with_name(a.keluaran.name + ".buta.jsonl")
    lama = _header_lama(a.keluaran, buta)
    header = _header(a, soal, hash_soal, _commit(env), lama)
    async with buka(kunci, db_url) as k:
        await _preflight(k.db, soal)
        _tambah_header(a.keluaran, header, lama is None, kunci)
        sisa = [s for s in soal if s.id not in _selesai(a.keluaran)]
        print(f"{len(soal)} soal, {len(sisa)} belum selesai.")
        try:
            return await _putaran(
                sisa,
                k,
                a.keluaran,
                dt.date.fromisoformat(header["hari_ini"]),
                jeda_detik=a.jeda_detik,
                kunci=kunci,
                tidur=tidur,
            )
        finally:
            _tulis_buta(buta, soal, _selesai(a.keluaran), header["seed_buta"])


def _label(a: argparse.Namespace) -> int:
    """Penilaian manual dari berkas buta; setiap label langsung ditulis sehingga bisa dilanjutkan."""
    if not a.buta.is_file():
        raise Ditolak(f"{a.buta} tidak ada")
    baris = _baca(a.buta)
    sudah = muat_label(a.label, {b["id"]: b["jawaban"] for b in baris}) if a.label.exists() else {}
    sisa = [b for b in baris if b["id"] not in sudah]
    for n, b in enumerate(sisa, 1):
        butir = "\n".join(f"- {isi}" for isi in b["butir_wajib"])
        print(f"\n[{n}/{len(sisa)}] {b['pertanyaan']}\n\nJawaban:\n{b['jawaban']}\n\nButir wajib:\n{butir}\n")
        tombol = ""
        while tombol not in (*TOMBOL_LABEL, "q"):
            tombol = input("b = benar, s = sebagian, x = salah, q = berhenti: ").strip().lower()
        if tombol == "q":
            break
        _tulis(a.label, {"id": b["id"], "label": TOMBOL_LABEL[tombol], "sidik": sidik_jawaban(b["jawaban"])}, None)
    return KELUAR_OK


def _laporan(a: argparse.Namespace) -> int:
    if not a.keluaran.is_file():
        raise Ditolak(f"{a.keluaran} tidak ada")
    baris = _baca(a.keluaran)
    jawaban = {i: b["jawaban"] for i, b in _selesai(a.keluaran).items()}
    print(ringkas(baris, {} if a.label is None else muat_label(a.label, jawaban)))
    return KELUAR_OK


def _tanggal(teks: str) -> str:
    return dt.date.fromisoformat(teks).isoformat()


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Runner evaluasi asisten Kyrion.")
    sub = p.add_subparsers(dest="perintah", required=True)
    periksa = sub.add_parser("periksa", help="periksa soal sebelum dibekukan; tanpa kunci dan tanpa DB")
    periksa.add_argument("--soal", type=Path, default=SOAL_BAWAAN)
    periksa.add_argument("--penyetelan", type=Path, default=PENYETELAN_BAWAAN)
    jalan = sub.add_parser("jalan", help="jalankan soal; bila --keluaran ada, lanjutkan")
    jalan.add_argument("--keluaran", required=True, type=Path)
    jalan.add_argument("--soal", type=Path, default=SOAL_BAWAAN)
    jalan.add_argument("--buta", type=Path, help="bawaan: <keluaran>.buta.jsonl")
    jalan.add_argument("--jeda-detik", type=float, help="bawaan: 4 detik per panggilan model soal sebelumnya")
    jalan.add_argument("--hari-ini", type=_tanggal, help="bawaan: tanggal WIB saat putaran dimulai")
    jalan.add_argument("--seed", type=int, help="urutan berkas buta")
    label = sub.add_parser("label", help="nilai isi jawaban secara manual dan buta; tanpa kunci dan tanpa DB")
    label.add_argument("--buta", required=True, type=Path)
    label.add_argument("--label", required=True, type=Path)
    laporan = sub.add_parser("laporan", help="ringkas JSONL; tanpa kunci dan tanpa DB")
    laporan.add_argument("--keluaran", required=True, type=Path)
    laporan.add_argument("--label", type=Path, help='JSONL {"id", "label": benar|sebagian|salah}')
    return p


def main(
    argv: Sequence[str] | None = None,
    env: Mapping[str, str] | None = None,
    *,
    buka=buka_nyata,
    tidur: Callable[[float], None] = time.sleep,
) -> int:
    a = _parser().parse_args(argv)
    for nama in ("google_adk", "google_genai"):
        logging.getLogger(nama).setLevel(logging.WARNING)
    try:
        if tanpa_jaringan := {"periksa": _periksa, "label": _label, "laporan": _laporan}.get(a.perintah):
            return tanpa_jaringan(a)
        return asyncio.run(_jalan(a, os.environ if env is None else env, buka, tidur))
    except (Ditolak, KonfigurasiTidakValid, SoalTidakValid, LabelTidakValid) as galat:
        print(f"ditolak: {galat}", file=sys.stderr)
        return KELUAR_KONFIGURASI
    except Exception as galat:  # noqa: BLE001 - tanpa traceback dan tanpa pesan: bisa memuat kunci atau DSN
        print(f"galat tak terduga: {type(galat).__name__}", file=sys.stderr)
        return KELUAR_GALAT


if __name__ == "__main__":
    sys.exit(main())
