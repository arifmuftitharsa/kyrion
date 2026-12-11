import io
import json
import logging

import pytest

from kyrion_indexer.log import buat_logger, catat, ringkas_galat


@pytest.fixture
def keluaran():
    aliran = io.StringIO()
    return aliran, buat_logger(aliran)


def baris(aliran):
    return [json.loads(b) for b in aliran.getvalue().splitlines()]


def test_satu_objek_json_per_baris(keluaran):
    aliran, logger = keluaran
    catat(logger, "pekerjaan_mulai", job_id="j1", version_id="v1")
    catat(logger, "pekerjaan_selesai", jumlah=42, durasi_ms=1500)
    a, b = baris(aliran)
    assert a["peristiwa"] == "pekerjaan_mulai" and a["tingkat"] == "info"
    assert a["job_id"] == "j1" and a["version_id"] == "v1"
    assert b["jumlah"] == 42 and b["durasi_ms"] == 1500
    assert a["waktu"].endswith("Z")


def test_tingkat_dan_nilai_none_dibuang(keluaran):
    aliran, logger = keluaran
    catat(logger, "embedding_gagal", tingkat=logging.WARNING, kode="429", sqlstate=None)
    (satu,) = baris(aliran)
    assert satu["tingkat"] == "warning" and "sqlstate" not in satu


@pytest.mark.parametrize("medan", ["isi", "teks", "url", "kunci", "db_url", "pesan"])
def test_medan_di_luar_daftar_izin_ditolak(keluaran, medan):
    _, logger = keluaran
    with pytest.raises(ValueError, match="tidak diizinkan"):
        catat(logger, "x", **{medan: "apa saja"})


@pytest.mark.parametrize("peristiwa", ["Pekerjaan Mulai", "kunci: abc", "", "1x", "a-b"])
def test_peristiwa_harus_kode_pendek(keluaran, peristiwa):
    _, logger = keluaran
    with pytest.raises(ValueError, match="peristiwa"):
        catat(logger, peristiwa)


def test_nilai_non_skalar_dan_teks_panjang_ditolak(keluaran):
    _, logger = keluaran
    with pytest.raises(ValueError, match="skalar"):
        catat(logger, "x", kode=["a"])
    with pytest.raises(ValueError, match="terlalu panjang"):
        catat(logger, "x", kode="a" * 101)


def test_ringkas_galat_tanpa_pesan(keluaran):
    aliran, logger = keluaran

    class GalatDb(Exception):
        sqlstate = "23514"

    rahasia = "postgresql://pengguna:rahasia-sintetis-uji@host/db"
    catat(logger, "tulis_gagal", **ringkas_galat(GalatDb(rahasia)))
    (satu,) = baris(aliran)
    assert satu["galat"] == "GalatDb" and satu["sqlstate"] == "23514"
    assert "rahasia-sintetis-uji" not in aliran.getvalue()


def test_buat_logger_dua_kali_tidak_menggandakan_baris():
    pertama, kedua = io.StringIO(), io.StringIO()
    buat_logger(pertama)
    catat(buat_logger(kedua), "sekali")
    assert pertama.getvalue() == "" and len(kedua.getvalue().splitlines()) == 1
