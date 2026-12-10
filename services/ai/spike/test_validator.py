import pytest
from pydantic import ValidationError

from kontrak import JawabanAkhir, Sitasi
from tools import kyrion_get_effective_version, kyrion_search_chunks
from validator import PENOLAKAN_BAKU, jawaban_tercetak, validasi

VERSI = kyrion_get_effective_version("peraturan-akademik", "2026-01-01")  # versi 2025
POTONGAN = kyrion_search_chunks("SKS", VERSI.version_id)
C3 = next(p for p in POTONGAN if p.chunk_id == "c3")


def sitasi(**ubah) -> Sitasi:
    dasar = dict(jenis="potongan", chunk_id="c3", version_id=VERSI.version_id, pasal="Pasal 10",
                 kutipan="maksimal per semester adalah 22 SKS")
    return Sitasi(**{**dasar, **ubah})


def jawab(status="jawaban", sitasi_list=None) -> JawabanAkhir:
    return JawabanAkhir(status=status, jawaban="Maksimal 22 SKS (Pasal 10).",
                        sitasi=[sitasi()] if sitasi_list is None else sitasi_list)


def test_kutipan_ada_di_teks_potongan():
    assert sitasi().kutipan in C3.teks  # prasyarat fixture


def test_sitasi_valid_lulus():
    hasil = validasi(jawab(), POTONGAN, VERSI)
    assert hasil.lulus and hasil.alasan == []


def test_chunk_id_tidak_diambil_ditolak():
    hasil = validasi(jawab(sitasi_list=[sitasi(chunk_id="c1")]), POTONGAN, VERSI)  # c1 milik versi 2024
    assert not hasil.lulus and any("c1" in a for a in hasil.alasan)


def test_version_id_versi_lain_ditolak():
    hasil = validasi(jawab(sitasi_list=[sitasi(version_id="peraturan-akademik-2024")]), POTONGAN, VERSI)
    assert not hasil.lulus and any("versi berlaku" in a for a in hasil.alasan)


def test_kutipan_bukan_substring_ditolak():
    hasil = validasi(jawab(sitasi_list=[sitasi(kutipan="maksimal 24 SKS")]), POTONGAN, VERSI)
    assert not hasil.lulus and any("substring" in a for a in hasil.alasan)


def test_pasal_salah_ditolak_meski_chunk_version_kutipan_benar():
    hasil = validasi(jawab(sitasi_list=[sitasi(pasal="Pasal 11")]), POTONGAN, VERSI)
    assert not hasil.lulus
    assert hasil.alasan == ["pasal chunk 'c3': model menulis 'Pasal 11', sebenarnya 'Pasal 10'"]


def test_sitasi_versi_dengan_version_id_berlaku_lulus():
    hasil = validasi(jawab(sitasi_list=[Sitasi(jenis="versi", version_id=VERSI.version_id)]), POTONGAN, VERSI)
    assert hasil.lulus and hasil.alasan == []


def test_sitasi_versi_dengan_version_id_lain_ditolak():
    s = Sitasi(jenis="versi", version_id="peraturan-akademik-2024")
    hasil = validasi(jawab(sitasi_list=[s]), POTONGAN, VERSI)
    assert not hasil.lulus and any("versi berlaku" in a for a in hasil.alasan)


def test_sitasi_potongan_tanpa_chunk_id_ditolak():
    hasil = validasi(jawab(sitasi_list=[sitasi(chunk_id=None)]), POTONGAN, VERSI)
    assert not hasil.lulus and any("wajib memuat chunk_id" in a for a in hasil.alasan)


def test_status_jawaban_tanpa_sitasi_ditolak():
    hasil = validasi(jawab(sitasi_list=[]), POTONGAN, VERSI)
    assert not hasil.lulus and any("minimal satu sitasi" in a for a in hasil.alasan)


@pytest.mark.parametrize("status", ["tolak", "tanya_balik"])
def test_status_bukan_jawaban_dengan_sitasi_ditolak(status):
    hasil = validasi(jawab(status=status), POTONGAN, VERSI)
    assert not hasil.lulus and any("tidak boleh membawa sitasi" in a for a in hasil.alasan)


def test_tolak_tanpa_sitasi_lulus():
    assert validasi(jawab(status="tolak", sitasi_list=[]), POTONGAN, VERSI).lulus


def test_versi_tidak_ada_menolak_semua_sitasi():
    tanpa_versi = kyrion_get_effective_version("peraturan-akademik", "2020-01-01")
    assert not validasi(jawab(), POTONGAN, tanpa_versi).lulus


def test_gagal_validasi_mencetak_penolakan_baku():
    gagal = validasi(jawab(sitasi_list=[]), POTONGAN, VERSI)
    assert jawaban_tercetak(jawab(sitasi_list=[]), gagal) == PENOLAKAN_BAKU
    assert jawaban_tercetak(jawab(), validasi(jawab(), POTONGAN, VERSI)) == "Maksimal 22 SKS (Pasal 10)."


# Putar ulang bukti nyata: bukti-kriteria2-gemini-3.5-flash-lite-A.txt baris 9, pertanyaan 1, panggilan
# set_model_response PERTAMA (argumen disalin persis; kutipan karangan "24 SKS", padahal c3 versi 2025 berisi 22 SKS).
# Di run itu panggilan ini ditolak Pydantic (tanpa 'status') sebelum sampai ke validator; model memperbaikinya.
ARGUMEN_PERTAMA_BUKTI = {
    "jawaban": "Menurut peraturan akademik yang berlaku hari ini, batas maksimal SKS per semester adalah 24 SKS.",
    "sitasi": [{
        "chunk_id": "c3", "jenis": "potongan", "pasal": "Pasal 10", "version_id": "peraturan-akademik-2025",
        "kutipan": "DATA SINTETIS — Beban studi maksimal per semester adalah 24 SKS.",
    }],
}


def test_putar_ulang_bukti_argumen_pertama_tanpa_status_ditolak_pydantic():
    with pytest.raises(ValidationError, match="status"):
        JawabanAkhir(**ARGUMEN_PERTAMA_BUKTI)


def test_putar_ulang_bukti_kutipan_karangan_24_sks_ditolak_validator():
    router = kyrion_get_effective_version("peraturan-akademik", "2026-12-07")  # baris 4 bukti: versi 2025
    potongan = kyrion_search_chunks("batas maksimal SKS per semester", router.version_id, k=3)  # baris 7 bukti
    karangan = JawabanAkhir(status="jawaban", **ARGUMEN_PERTAMA_BUKTI)
    hasil = validasi(karangan, potongan, router)
    assert not hasil.lulus
    assert hasil.alasan == ["kutipan bukan substring persis dari teks chunk 'c3'"]
    assert jawaban_tercetak(karangan, hasil) == PENOLAKAN_BAKU
