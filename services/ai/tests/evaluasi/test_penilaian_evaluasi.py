"""Penilaian deterministik (PROTOKOL bagian 5). DATA SINTETIS."""

import asyncio
from uuid import UUID

import pytest

from kyrion_asisten.kontrak import Meta, ResponsTanya, Sitasi
from palsu_evaluasi import CHUNK, KUTIPAN, TEKS, VERSI, DbPalsu, blok, tulis_soal
from penilaian_evaluasi import nilai
from soal_evaluasi import muat_soal


def _soal(tmp_path, kategori="isi", **ubah):
    return muat_soal(tulis_soal(tmp_path, [blok(kategori=kategori, **ubah)]))[0][0]


def _sitasi(versi="2025", halaman=(9, 10), kutipan=KUTIPAN, chunk=CHUNK, version_id=VERSI):
    return Sitasi(jenis="potongan", regulasi="R", version_id=version_id, versi=versi, chunk_id=chunk,
                  page_start=halaman[0], page_end=halaman[1], kutipan=kutipan)


def _respons(status="JAWABAN", sitasi=None):
    isi = {"JAWABAN": {"sitasi": sitasi or [_sitasi()], "pilihan": []},
           "TOLAK": {"sitasi": [], "pilihan": [], "alasan": "di_luar_cakupan"},
           "TANYA_BALIK": {"sitasi": [], "pilihan": ["a", "b"]}}[status]
    return ResponsTanya(status=status, jawaban="j", meta=Meta(model="m", panggilan_model=1, durasi_ms=1), **isi)


def _nilai(soal, respons, db=None):
    return asyncio.run(nilai(soal, respons, db or DbPalsu()))


def test_jawaban_tepat_lulus_semua(tmp_path):
    assert _nilai(_soal(tmp_path), _respons()) == {
        "status_cocok": True, "versi_cocok": True, "halaman_cocok": True, "potongan_ada": True, "sitasi_sah": True}


def test_status_beda_menggagalkan_semua(tmp_path):
    assert _nilai(_soal(tmp_path), _respons("TOLAK")) == {
        "status_cocok": False, "versi_cocok": False, "halaman_cocok": False, "potongan_ada": False,
        "sitasi_sah": False}


@pytest.mark.parametrize("versi", [["2022"], ["2025", "2022"]])
def test_versi_salah_atau_campuran(tmp_path, versi):
    hasil = _nilai(_soal(tmp_path), _respons(sitasi=[_sitasi(versi=v) for v in versi]))
    assert hasil["versi_cocok"] is False and hasil["sitasi_sah"] is False


@pytest.mark.parametrize("halaman, cocok", [((9, 9), True), ((8, 9), True), ((10, 11), False), ((1, 8), False)])
def test_halaman_cukup_beririsan(tmp_path, halaman, cocok):
    hasil = _nilai(_soal(tmp_path), _respons(sitasi=[_sitasi(halaman=halaman)]))
    assert hasil["halaman_cocok"] is cocok and hasil["sitasi_sah"] is cocok


def test_satu_sitasi_meleset_menggagalkan_halaman(tmp_path):
    hasil = _nilai(_soal(tmp_path), _respons(sitasi=[_sitasi(), _sitasi(halaman=(1, 1))]))
    assert hasil["halaman_cocok"] is False


@pytest.mark.parametrize("db, sitasi", [
    (DbPalsu(potongan={}), _sitasi()),
    (None, _sitasi(version_id=UUID(int=2022))),
    (None, _sitasi(chunk=UUID(int=404))),
    (DbPalsu(potongan={(CHUNK, VERSI): (TEKS, "hash-rusak")}), _sitasi()),
    (None, _sitasi(kutipan="kalimat yang tidak ada di dokumen sumber")),
])
def test_potongan_tidak_ada_di_versi(tmp_path, db, sitasi):
    hasil = _nilai(_soal(tmp_path), _respons(sitasi=[sitasi]), db)
    assert hasil["potongan_ada"] is False and hasil["sitasi_sah"] is False


def test_sitasi_versi_saja_tidak_punya_halaman(tmp_path):
    versi_saja = Sitasi(jenis="versi", regulasi="R", version_id=VERSI, versi="2025")
    hasil = _nilai(_soal(tmp_path), _respons(sitasi=[versi_saja]))
    assert hasil["versi_cocok"] is True
    assert hasil["halaman_cocok"] is False and hasil["potongan_ada"] is False and hasil["sitasi_sah"] is False


@pytest.mark.parametrize("kategori, status", [("luar_cakupan", "TOLAK"), ("ambigu", "TANYA_BALIK"),
                                              ("antarversi", "TOLAK")])
def test_selain_jawaban_hanya_status(tmp_path, kategori, status):
    assert _nilai(_soal(tmp_path, kategori), _respons(status)) == {
        "status_cocok": True, "versi_cocok": None, "halaman_cocok": None, "potongan_ada": None, "sitasi_sah": None}
