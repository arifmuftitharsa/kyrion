import pytest

from tools import kyrion_get_effective_version, kyrion_search_chunks

SLUG = "peraturan-akademik"


def versi(as_of: str):
    return kyrion_get_effective_version(SLUG, as_of)


def test_sebelum_versi_pertama_tidak_ada():
    hasil = versi("2024-07-31")
    assert hasil.status == "TIDAK_ADA"
    assert hasil.version_id is None


def test_tepat_di_tanggal_berlaku_versi_pertama():
    hasil = versi("2024-08-01")
    assert (hasil.version_id, hasil.version_number) == ("peraturan-akademik-2024", 1)
    assert hasil.status == "DIGANTIKAN"


def test_di_antara_dua_versi_memakai_versi_pertama():
    assert versi("2025-01-01").version_id == "peraturan-akademik-2024"


def test_tepat_di_tanggal_berlaku_versi_kedua():
    hasil = versi("2025-08-01")
    assert (hasil.version_id, hasil.effective_date, hasil.status) == (
        "peraturan-akademik-2025", "2025-08-01", "SAH")


def test_sesudah_versi_terakhir_memakai_versi_kedua():
    assert versi("2030-01-01").version_id == "peraturan-akademik-2025"


def test_slug_tak_dikenal_tidak_ada():
    assert kyrion_get_effective_version("tidak-ada", "2025-09-01").status == "TIDAK_ADA"


def test_tanggal_tak_valid_ditolak():
    with pytest.raises(ValueError):
        versi("01-01-2025")


@pytest.mark.parametrize("version_id", ["peraturan-akademik-2024", "peraturan-akademik-2025"])
def test_search_hanya_mengembalikan_version_id_yang_sama(version_id):
    hasil = kyrion_search_chunks("SKS", version_id, k=10)
    assert hasil and all(p.version_id == version_id for p in hasil)


def test_search_version_id_tak_dikenal_kosong():
    assert kyrion_search_chunks("SKS", "tidak-ada") == []


def test_search_menghormati_k_dan_teks_bertanda_sintetis():
    hasil = kyrion_search_chunks("SKS", "peraturan-akademik-2025", k=1)
    assert len(hasil) == 1
    assert hasil[0].teks.startswith("DATA SINTETIS —")
    assert "22 SKS" in hasil[0].teks
