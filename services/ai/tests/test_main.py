"""Uji CLI: argumen, kode keluar, batas selang polling, dan tidak adanya rahasia di keluaran. Tanpa DB, tanpa Gemini."""

import asyncio
import io
import json
import logging

import pytest

import kyrion_indexer.__main__ as cli
from kyrion_indexer.embedding import KunciDitolak
from kyrion_indexer.log import NAMA_LOGGER
from kyrion_indexer.pipeline import KonfigurasiRusak, Ringkasan

# DATA SINTETIS. Nilai rahasia di bawah hanya untuk membuktikan tidak tercetak.
SANDI_DB = "SANDI-DB-SINTETIS"
KUNCI_API = "AIzaSy-KUNCI-SINTETIS"


@pytest.fixture
def env(tmp_path):
    (tmp_path / "keyring.json").write_text("{}", encoding="utf-8")
    (tmp_path / "induk.key").write_text("00" * 32, encoding="utf-8")
    return {
        "KYRION_INDEXER_DB_URL": f"postgresql://kyrion_indexer:{SANDI_DB}@127.0.0.1:1/db",
        "GOOGLE_API_KEY": KUNCI_API,
        "KYRION_STORAGE_DIR": str(tmp_path),
        "KYRION_KEYRING_FILE": str(tmp_path / "keyring.json"),
        "KYRION_MASTER_KEY_FILE": str(tmp_path / "induk.key"),
    }


@pytest.fixture(autouse=True)
def bersihkan_logger():
    yield
    logging.getLogger(NAMA_LOGGER).handlers.clear()


def pasang_jalankan(monkeypatch, coba):
    async def palsu(konfigurasi, args, logger):
        return await coba(konfigurasi, args, logger)

    monkeypatch.setattr(cli, "jalankan", palsu)


def test_argumen_sekali_dan_polling():
    p = cli.buat_parser()
    assert (p.parse_args(["sekali"]).maks, p.parse_args(["sekali", "--maks", "5"]).maks) == (None, 5)
    assert p.parse_args(["polling"]).selang is None and p.parse_args(["polling", "--selang", "30"]).selang == 30


@pytest.mark.parametrize(
    "argv", [[], ["lain"], ["sekali", "--maks", "0"], ["sekali", "--maks", "x"], ["polling", "--selang", "-1"]]
)
def test_argumen_tidak_sah_keluar_dengan_kode_2(argv):
    with pytest.raises(SystemExit) as g:
        cli.buat_parser().parse_args(argv)
    assert g.value.code == 2


def test_konfigurasi_kurang_keluar_2_dan_pesan_hanya_nama_variabel(capsys, env):
    del env["GOOGLE_API_KEY"]
    assert cli.main(["sekali"], env=env) == 2
    kesalahan = capsys.readouterr().err
    assert "GOOGLE_API_KEY" in kesalahan and SANDI_DB not in kesalahan and KUNCI_API not in kesalahan


@pytest.mark.parametrize(
    ("galat", "kode"),
    [
        (None, 0),
        (KunciDitolak(), 3),
        (KonfigurasiRusak("keyring-tidak-valid"), 2),
        (RuntimeError(f"{SANDI_DB} {KUNCI_API}"), 1),
    ],
)
def test_kode_keluar_dan_keluaran_tanpa_rahasia(monkeypatch, capsys, env, galat, kode):
    async def coba(k, a, logger):
        if galat:
            raise galat

    pasang_jalankan(monkeypatch, coba)
    assert cli.main(["sekali"], env=env) == kode
    keluar = capsys.readouterr()
    for rahasia in (SANDI_DB, KUNCI_API):
        assert rahasia not in keluar.out and rahasia not in keluar.err


def test_galat_tak_dikenal_dilog_sebagai_nama_kelas_saja(monkeypatch, capsys, env):
    async def coba(k, a, logger):
        raise ConnectionRefusedError(f"{SANDI_DB}")

    pasang_jalankan(monkeypatch, coba)
    assert cli.main(["sekali"], env=env) == 1
    baris = [json.loads(b) for b in capsys.readouterr().err.splitlines()]
    assert baris[-1]["peristiwa"] == "proses_gagal" and baris[-1]["galat"] == "ConnectionRefusedError"


def test_ctrl_c_keluar_130(monkeypatch, env):
    async def coba(k, a, logger):
        raise KeyboardInterrupt

    pasang_jalankan(monkeypatch, coba)
    assert cli.main(["sekali"], env=env) == 130


# ---- jalankan(): sambungan antar bagian dengan tiruan ----


class KoneksiTiruan:
    def __init__(self):
        self.tertutup = False

    async def close(self):
        self.tertutup = True


@pytest.fixture
def tiruan(monkeypatch):
    kon = KoneksiTiruan()
    dibuat = {}

    async def sambung(dsn):
        dibuat["dsn"] = dsn
        return kon

    class KlienGenai:
        def __init__(self, api_key):
            dibuat["api_key"] = api_key

    monkeypatch.setattr(cli.asyncpg, "connect", sambung)
    monkeypatch.setattr(cli.genai, "Client", KlienGenai)
    return kon, dibuat


def konfigurasi_dari(env):
    return cli.muat(env)


def test_sekali_memproses_lalu_menutup_koneksi_dan_mencatat(monkeypatch, env, tiruan):
    kon, dibuat = tiruan
    panggilan = []

    async def proses(conn, dep, maks=None):
        panggilan.append((conn, maks))
        return Ringkasan(3, False)

    monkeypatch.setattr(cli, "proses_antrean", proses)
    aliran = io.StringIO()
    logger = cli.buat_logger(aliran)
    args = cli.buat_parser().parse_args(["sekali", "--maks", "7"])
    asyncio.run(cli.jalankan(konfigurasi_dari(env), args, logger))
    assert panggilan == [(kon, 7)] and kon.tertutup
    assert dibuat["dsn"].startswith("postgresql://") and dibuat["api_key"] == KUNCI_API
    akhir = json.loads(aliran.getvalue().splitlines()[-1])
    assert (akhir["peristiwa"], akhir["jumlah"], akhir["status"]) == ("antrean_selesai", 3, "kosong")
    assert SANDI_DB not in aliran.getvalue() and KUNCI_API not in aliran.getvalue()


@pytest.mark.parametrize(
    ("selang_cli", "env_detik", "dipakai"),
    [(None, None, 10), (1, None, cli.MIN_SELANG), (None, "2", cli.MIN_SELANG), (30, None, 30), (None, "60", 60)],
)
def test_polling_selang_punya_batas_bawah_dan_menutup_koneksi_saat_dihentikan(
    monkeypatch, env, tiruan, selang_cli, env_detik, dipakai
):
    kon, _ = tiruan
    if env_detik:
        env["KYRION_POLLING_DETIK"] = env_detik
    tidur, siklus = [], []

    async def proses(conn, dep, maks=None):
        siklus.append(1)
        return Ringkasan(0, False)

    async def tidur_palsu(detik):
        tidur.append(detik)
        if len(tidur) == 2:
            raise KeyboardInterrupt  # Ctrl+C di tengah jeda

    monkeypatch.setattr(cli, "proses_antrean", proses)
    monkeypatch.setattr(cli.asyncio, "sleep", tidur_palsu)
    argv = ["polling"] + (["--selang", str(selang_cli)] if selang_cli else [])
    with pytest.raises(KeyboardInterrupt):
        asyncio.run(
            cli.jalankan(konfigurasi_dari(env), cli.buat_parser().parse_args(argv), cli.buat_logger(io.StringIO()))
        )
    assert tidur == [dipakai, dipakai] and len(siklus) == 2 and kon.tertutup


def test_galat_di_tengah_proses_tetap_menutup_koneksi(monkeypatch, env, tiruan):
    kon, _ = tiruan

    async def proses(conn, dep, maks=None):
        raise KunciDitolak()

    monkeypatch.setattr(cli, "proses_antrean", proses)
    with pytest.raises(KunciDitolak):
        asyncio.run(
            cli.jalankan(
                konfigurasi_dari(env), cli.buat_parser().parse_args(["sekali"]), cli.buat_logger(io.StringIO())
            )
        )
    assert kon.tertutup
