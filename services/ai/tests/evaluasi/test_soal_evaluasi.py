"""Pemuatan dan validasi soal (PROTOKOL bagian 4). DATA SINTETIS."""

import datetime as dt

import pytest

from palsu_evaluasi import blok, tulis_soal
from soal_evaluasi import SoalTidakValid, muat_soal


def test_soal_sah_dimuat_berurutan(tmp_path):
    tulis_soal(tmp_path, [blok("ISI-01")], "isi.yaml")
    tulis_soal(tmp_path, [blok("LUAR-01", "luar_cakupan")], "luar_cakupan.yaml")
    soal, hash_soal = muat_soal(tmp_path)
    assert [s.id for s in soal] == ["ISI-01", "LUAR-01"]
    assert soal[0].halaman_diharapkan == (9,)
    assert soal[1].versi_diharapkan is None
    assert sorted(hash_soal) == ["isi.yaml", "luar_cakupan.yaml"]


@pytest.mark.parametrize(
    "bidang",
    [
        "id",
        "kategori",
        "pertanyaan",
        "status_diharapkan",
        "heldout",
        "ditulis_oleh",
        "diverifikasi_oleh",
        "regulasi_diharapkan",
        "versi_diharapkan",
        "halaman_diharapkan",
        "butir_wajib",
        "kunci_jawaban",
    ],
)
def test_bidang_hilang_ditolak(tmp_path, bidang):
    soal = blok()
    del soal[bidang]
    with pytest.raises(SoalTidakValid, match=bidang):
        muat_soal(tulis_soal(tmp_path, [soal]))


@pytest.mark.parametrize(
    "ubah",
    [
        {"kategori": "lain"},
        {"status_diharapkan": "MUNGKIN"},
        {"diverifikasi_oleh": ""},
        {"ditulis_oleh": "  "},
        {"halaman_diharapkan": []},
        {"halaman_diharapkan": [0]},
        {"butir_wajib": "bukan daftar"},
        {"heldout": "ya"},
        {"tanggal_acuan": "1 Oktober"},
        {"pertanyaan": "x" * 1001},
        {"versi_diharapkan": 2025},
        {"bidang_asing": 1},
    ],
)
def test_nilai_tidak_valid_ditolak(tmp_path, ubah):
    with pytest.raises(SoalTidakValid):
        muat_soal(tulis_soal(tmp_path, [blok(**ubah)]))


@pytest.mark.parametrize(
    "kategori, status",
    [
        ("isi", "TOLAK"),
        ("tanggal", "TANYA_BALIK"),
        ("antarversi", "JAWABAN"),
        ("luar_cakupan", "JAWABAN"),
        ("ambigu", "TOLAK"),
    ],
)
def test_status_tidak_cocok_kategori_ditolak(tmp_path, kategori, status):
    with pytest.raises(SoalTidakValid, match="status_diharapkan"):
        muat_soal(tulis_soal(tmp_path, [blok(kategori=kategori, status_diharapkan=status)]))


def test_kategori_tanggal_wajib_tanggal_acuan(tmp_path):
    with pytest.raises(SoalTidakValid, match="tanggal_acuan"):
        muat_soal(tulis_soal(tmp_path, [blok("TGL-01", "tanggal", tanggal_acuan=None)]))


def test_id_ganda_lintas_berkas_ditolak(tmp_path):
    tulis_soal(tmp_path, [blok()], "a.yaml")
    tulis_soal(tmp_path, [blok()], "b.yaml")
    with pytest.raises(SoalTidakValid, match="ISI-01"):
        muat_soal(tmp_path)


def test_templat_dilewati_dan_folder_tanpa_soal_ditolak(tmp_path):
    tulis_soal(tmp_path, [blok("ISI-00")], "TEMPLAT.yaml")
    with pytest.raises(SoalTidakValid):
        muat_soal(tmp_path)
    tulis_soal(tmp_path, [blok("ISI-01")])
    soal, hash_soal = muat_soal(tmp_path)
    assert [s.id for s in soal] == ["ISI-01"] and list(hash_soal) == ["isi.yaml"]


def test_yaml_rusak_ditolak(tmp_path):
    (tmp_path / "isi.yaml").write_text("- id: [", encoding="utf-8")
    with pytest.raises(SoalTidakValid, match="isi.yaml"):
        muat_soal(tmp_path)


def test_hash_sama_untuk_crlf_dan_lf(tmp_path):
    lf = tulis_soal(tmp_path / "lf", [blok()])
    teks = (lf / "isi.yaml").read_bytes().replace(b"\r\n", b"\n")
    (lf / "isi.yaml").write_bytes(teks)
    (tmp_path / "crlf").mkdir()
    (tmp_path / "crlf" / "isi.yaml").write_bytes(teks.replace(b"\n", b"\r\n"))
    assert muat_soal(lf)[1] == muat_soal(tmp_path / "crlf")[1]


@pytest.mark.parametrize("nilai", ["2025-10-01", dt.date(2025, 10, 1)])
def test_tanggal_berkutip_atau_tidak_sama(tmp_path, nilai):
    soal, _ = muat_soal(tulis_soal(tmp_path, [blok("TGL-01", "tanggal", tanggal_acuan=nilai)]))
    assert soal[0].tanggal_acuan == dt.date(2025, 10, 1)
