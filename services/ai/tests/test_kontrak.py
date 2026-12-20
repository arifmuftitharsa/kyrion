import json
import re
from pathlib import Path

import pytest
from pydantic import ValidationError

from kyrion_asisten.kontrak import (
    Galat,
    KeluaranModel,
    PermintaanTanya,
    ResponsTanya,
    RujukanModel,
    Sitasi,
)

ARSITEKTUR = Path(__file__).resolve().parents[3] / "docs" / "arsitektur.md"
UUID = "0190a000-0000-7000-8000-000000000001"


def contoh_arsitektur() -> list[dict]:
    """Blok JSON di dokumen; penanda "uuid" diganti UUID sah."""
    blok = re.findall(r"```json\n(.*?)```", ARSITEKTUR.read_text(encoding="utf-8"), re.S)
    return [json.loads(b.replace('"uuid"', f'"{UUID}"')) for b in blok]


def permintaan(**ubah) -> dict:
    return {
        "permintaan_id": UUID,
        "percakapan_id": UUID,
        "tanggal_hari_ini": "2026-12-20",
        "pertanyaan": "Berapa SKS maksimal?",
    } | ubah


def sitasi(**ubah) -> dict:
    return {"jenis": "versi", "regulasi": "Peraturan Akademik", "version_id": UUID, "versi": "2"} | ubah


def respons(status="JAWABAN", **ubah) -> dict:
    isi = {
        "JAWABAN": {"sitasi": [sitasi()]},
        "TANYA_BALIK": {"pilihan": ["Sarjana", "Magister"]},
        "TOLAK": {"alasan": "di_luar_cakupan"},
    }.get(status, {})
    dasar = {
        "status": status,
        "jawaban": "teks",
        "pilihan": [],
        "tanggal_acuan": "2026-12-20",
        "sitasi": [],
        "meta": {"model": "m", "panggilan_model": 0, "durasi_ms": 0},
    }
    return dasar | isi | ubah


def test_contoh_permintaan_di_arsitektur_lolos():
    PermintaanTanya.model_validate(contoh_arsitektur()[0])


def test_contoh_respons_di_arsitektur_lolos():
    ResponsTanya.model_validate(contoh_arsitektur()[1])


@pytest.mark.parametrize(
    "isi",
    [
        permintaan(user_id=UUID),
        permintaan(riwayat=[{"peran": "pengguna", "isi": "a", "nama": "x"}]),
    ],
    ids=["permintaan", "riwayat"],
)
def test_field_asing_ditolak(isi):
    with pytest.raises(ValidationError, match="Extra inputs"):
        PermintaanTanya.model_validate(isi)


@pytest.mark.parametrize("teks", ["   ", "a" * 1001], ids=["kosong-setelah-dipangkas", "1001-karakter"])
def test_pertanyaan_di_luar_batas_ditolak(teks):
    with pytest.raises(ValidationError):
        PermintaanTanya.model_validate(permintaan(pertanyaan=teks))


def test_pertanyaan_dipangkas_sebelum_dihitung():
    hasil = PermintaanTanya.model_validate(permintaan(pertanyaan=f"  {'a' * 1000}  "))
    assert len(hasil.pertanyaan) == 1000
    assert hasil.riwayat == []


def test_riwayat_tujuh_pesan_ditolak():
    pesan = {"peran": "asisten", "isi": "a"}
    PermintaanTanya.model_validate(permintaan(riwayat=[pesan] * 6))
    with pytest.raises(ValidationError):
        PermintaanTanya.model_validate(permintaan(riwayat=[pesan] * 7))


@pytest.mark.parametrize("model", [KeluaranModel, ResponsTanya])
def test_status_huruf_kecil_ditolak(model):
    with pytest.raises(ValidationError, match="status"):
        model.model_validate(respons(status="jawaban"))


@pytest.mark.parametrize(
    "isi",
    [
        respons("JAWABAN"),
        respons("TANYA_BALIK"),
        respons("TANYA_BALIK", pilihan=["a", "b", "c", "d"]),
        respons("TOLAK"),
    ],
    ids=["jawaban", "tanya-balik-2", "tanya-balik-4", "tolak"],
)
def test_respons_sesuai_aturan_lolos(isi):
    ResponsTanya.model_validate(isi)


@pytest.mark.parametrize(
    "isi",
    [
        respons("JAWABAN", sitasi=[]),
        respons("JAWABAN", pilihan=["a", "b"]),
        respons("JAWABAN", alasan="batas_langkah"),
        respons("TANYA_BALIK", pilihan=["a"]),
        respons("TANYA_BALIK", pilihan=["a", "b", "c", "d", "e"]),
        respons("TANYA_BALIK", pilihan=["a", "  "]),
        respons("TANYA_BALIK", sitasi=[sitasi()]),
        respons("TANYA_BALIK", alasan="batas_langkah"),
        respons("TOLAK", alasan=None),
        respons("TOLAK", sitasi=[sitasi()]),
        respons("TOLAK", pilihan=["a", "b"]),
    ],
    ids=[
        "jawaban-tanpa-sitasi",
        "jawaban-berpilihan",
        "jawaban-beralasan",
        "tanya-balik-1-pilihan",
        "tanya-balik-5-pilihan",
        "tanya-balik-pilihan-kosong",
        "tanya-balik-bersitasi",
        "tanya-balik-beralasan",
        "tolak-tanpa-alasan",
        "tolak-bersitasi",
        "tolak-berpilihan",
    ],
)
def test_respons_melanggar_aturan_ditolak(isi):
    with pytest.raises(ValidationError):
        ResponsTanya.model_validate(isi)


def test_page_end_sebelum_page_start_ditolak():
    Sitasi.model_validate(sitasi(page_start=7, page_end=7))
    with pytest.raises(ValidationError, match="page_end"):
        Sitasi.model_validate(sitasi(page_start=8, page_end=7))


def test_dump_respons_tetap_memuat_field_null():
    dump = ResponsTanya.model_validate(respons()).model_dump(mode="json")
    assert dump["alasan"] is None
    assert dump["sitasi"][0]["heading"] is None


def test_keluaran_model_lolos_ulang_tanpa_field_null():
    """google-adk #8047: set_model_response memakai model_dump(exclude_none=True)."""
    asli = KeluaranModel(status="JAWABAN", jawaban="teks", rujukan=[RujukanModel(jenis="versi", version_id=UUID)])
    assert KeluaranModel.model_validate(asli.model_dump(exclude_none=True)) == asli


@pytest.mark.parametrize("chunk_id", [UUID, None], ids=["potongan", "versi"])
def test_dump_mode_python_keluaran_model_aman_untuk_json_dan_kembali_uuid(chunk_id):
    rujukan = RujukanModel(jenis="potongan" if chunk_id else "versi", version_id=UUID, chunk_id=chunk_id)
    asli = KeluaranModel(status="JAWABAN", jawaban="teks", rujukan=[rujukan])
    for dump in (asli.model_dump(), asli.model_dump(exclude_none=True)):
        assert KeluaranModel.model_validate(json.loads(json.dumps(dump))) == asli
    assert asli.model_dump()["rujukan"][0]["chunk_id"] == (chunk_id and str(chunk_id))


def test_galat_menolak_kode_tak_dikenal():
    Galat(kode="kuota_habis", pesan="p")
    with pytest.raises(ValidationError):
        Galat(kode="lain", pesan="p")
