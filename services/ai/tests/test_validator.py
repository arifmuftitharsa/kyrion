from uuid import UUID

import pytest
from pydantic import ValidationError

from kyrion_asisten.kontrak import KeluaranModel, RujukanModel
from kyrion_asisten.validator import PENOLAKAN_BAKU, PotonganDiambil, jawaban_tercetak, validasi

# DATA SINTETIS: disalin dari spike/tools.py, id teks diganti UUID.
V2024 = UUID(int=2024)
V2025 = UUID(int=2025)
C1, C3, C4 = UUID(int=1), UUID(int=3), UUID(int=4)
TEKS_C3 = "DATA SINTETIS — Beban studi maksimal per semester adalah 22 SKS."
TEKS_C4 = "DATA SINTETIS — Mahasiswa wajib hadir minimal 80 persen untuk mengikuti ujian."
POTONGAN = [
    PotonganDiambil(chunk_id=C3, version_id=V2025, teks=TEKS_C3),
    PotonganDiambil(chunk_id=C4, version_id=V2025, teks=TEKS_C4),
]
KUTIPAN = "maksimal per semester adalah 22 SKS"


def rujukan(**ubah) -> RujukanModel:
    dasar = {"jenis": "potongan", "version_id": V2025, "chunk_id": C3, "kutipan": KUTIPAN}
    return RujukanModel(**dasar | ubah)


def rujukan_versi(**ubah) -> RujukanModel:
    return RujukanModel(**{"jenis": "versi", "version_id": V2025} | ubah)


def keluaran(status="JAWABAN", **ubah) -> KeluaranModel:
    isi = {
        "JAWABAN": {"rujukan": [rujukan()]},
        "TANYA_BALIK": {"pilihan": ["Sarjana", "Magister"]},
        "TOLAK": {"alasan": "di_luar_cakupan"},
    }[status]
    return KeluaranModel(**{"status": status, "jawaban": "Maksimal 22 SKS."} | isi | ubah)


def periksa(k: KeluaranModel, potongan=POTONGAN):
    return validasi(k, potongan, V2025)


def assert_ditolak(k: KeluaranModel, cuplikan: str, potongan=POTONGAN):
    hasil = periksa(k, potongan)
    assert not hasil.lulus
    assert any(cuplikan in a for a in hasil.alasan), hasil.alasan


@pytest.mark.parametrize(
    "k",
    [
        keluaran("JAWABAN"),
        keluaran("JAWABAN", rujukan=[rujukan_versi()]),
        keluaran("TANYA_BALIK"),
        keluaran("TANYA_BALIK", pilihan=["a", "b", "c", "x" * 100]),
        keluaran("TOLAK"),
    ],
    ids=["jawaban-potongan", "jawaban-versi", "tanya-balik-2", "tanya-balik-4", "tolak"],
)
def test_keluaran_sah_lulus(k):
    hasil = periksa(k)
    assert hasil.lulus and hasil.alasan == []


@pytest.mark.parametrize(
    ("k", "cuplikan"),
    [
        (keluaran("JAWABAN", rujukan=[]), "minimal satu rujukan"),
        (keluaran("JAWABAN", pilihan=["a", "b"]), "tidak boleh membawa pilihan"),
        (keluaran("JAWABAN", alasan="batas_langkah"), "tidak boleh membawa alasan"),
        (keluaran("TANYA_BALIK", pilihan=["a"]), "2 sampai 4 pilihan"),
        (keluaran("TANYA_BALIK", pilihan=["a", "b", "c", "d", "e"]), "2 sampai 4 pilihan"),
        (keluaran("TANYA_BALIK", pilihan=["a", "  "]), "pilihan ke-2 kosong"),
        (keluaran("TANYA_BALIK", pilihan=["a", "x" * 101]), "pilihan ke-2 lebih dari 100"),
        (keluaran("TANYA_BALIK", rujukan=[rujukan()]), "tidak boleh membawa rujukan"),
        (keluaran("TANYA_BALIK", alasan="batas_langkah"), "tidak boleh membawa alasan"),
        (keluaran("TOLAK", alasan=None), "wajib punya alasan"),
        (keluaran("TOLAK", rujukan=[rujukan()]), "tidak boleh membawa rujukan"),
        (keluaran("TOLAK", pilihan=["a", "b"]), "tidak boleh membawa pilihan"),
    ],
    ids=[
        "jawaban-tanpa-rujukan",
        "jawaban-berpilihan",
        "jawaban-beralasan",
        "tanya-balik-1-pilihan",
        "tanya-balik-5-pilihan",
        "tanya-balik-pilihan-kosong",
        "tanya-balik-pilihan-101",
        "tanya-balik-berrujukan",
        "tanya-balik-beralasan",
        "tolak-tanpa-alasan",
        "tolak-berrujukan",
        "tolak-berpilihan",
    ],
)
def test_aturan_status_dilanggar_ditolak(k, cuplikan):
    assert_ditolak(k, cuplikan)


@pytest.mark.parametrize("teks", ["   ", "a" * 2001], ids=["kosong", "2001-karakter"])
def test_jawaban_di_luar_batas_ditolak(teks):
    assert_ditolak(keluaran(jawaban=teks), "jawaban")


def test_jawaban_2000_karakter_lolos():
    assert periksa(keluaran(jawaban="a" * 2000)).lulus


def test_kutipan_ada_di_teks_potongan():
    assert KUTIPAN in TEKS_C3  # prasyarat fixture


def test_chunk_id_tidak_diambil_ditolak():
    assert_ditolak(keluaran(rujukan=[rujukan(chunk_id=C1)]), f"{C1} tidak ada")


@pytest.mark.parametrize("r", [rujukan(version_id=V2024), rujukan_versi(version_id=V2024)], ids=["potongan", "versi"])
def test_version_id_versi_lain_ditolak(r):
    assert_ditolak(keluaran(rujukan=[r]), "versi berlaku")


def test_potongan_dari_versi_lain_ditolak():
    lama = PotonganDiambil(chunk_id=C1, version_id=V2024, teks=TEKS_C3)
    assert_ditolak(keluaran(rujukan=[rujukan(chunk_id=C1)]), "milik versi lain", [lama])


def test_kutipan_bukan_substring_ditolak():
    assert_ditolak(keluaran(rujukan=[rujukan(kutipan="maksimal per semester adalah 24 SKS")]), "substring")


@pytest.mark.parametrize("kosong", [{"chunk_id": None}, {"kutipan": None}], ids=["chunk_id", "kutipan"])
def test_rujukan_potongan_tidak_lengkap_ditolak(kosong):
    assert_ditolak(keluaran(rujukan=[rujukan(**kosong)]), "wajib memuat chunk_id dan kutipan")


def test_kutipan_19_karakter_ditolak_20_lolos():
    sembilan_belas, dua_puluh = TEKS_C3[:19], TEKS_C3[:20]
    assert sembilan_belas == sembilan_belas.strip() and dua_puluh == dua_puluh.strip()
    assert_ditolak(keluaran(rujukan=[rujukan(kutipan=sembilan_belas)]), "kurang dari 20")
    assert periksa(keluaran(rujukan=[rujukan(kutipan=dua_puluh)])).lulus


def test_spasi_tepi_kutipan_tidak_dihitung():
    assert_ditolak(keluaran(rujukan=[rujukan(kutipan=f"   {TEKS_C3[:19]}   ")]), "kurang dari 20")
    assert periksa(keluaran(rujukan=[rujukan(kutipan=f"  {KUTIPAN}\n")])).lulus


@pytest.mark.parametrize("bawaan", [{"chunk_id": C3}, {"kutipan": KUTIPAN}], ids=["chunk_id", "kutipan"])
def test_rujukan_versi_membawa_isi_potongan_ditolak(bawaan):
    assert_ditolak(keluaran(rujukan=[rujukan_versi(**bawaan)]), "tidak boleh memuat chunk_id atau kutipan")


def test_semua_pelanggaran_tercatat_tanpa_teks_potongan():
    hasil = periksa(
        keluaran(
            jawaban=" ",
            pilihan=["a"],
            alasan="batas_langkah",
            rujukan=[rujukan(version_id=V2024, kutipan="pendek"), rujukan(chunk_id=C1)],
        )
    )
    # pilihan, alasan, jawaban, versi, kutipan pendek, kutipan bukan substring, chunk_id asing
    assert len(hasil.alasan) == 7, hasil.alasan
    assert not any(TEKS_C3 in a for a in hasil.alasan)


def test_gagal_validasi_mencetak_penolakan_baku():
    gagal, sah = keluaran(rujukan=[]), keluaran()
    assert jawaban_tercetak(gagal, periksa(gagal)) == PENOLAKAN_BAKU
    assert jawaban_tercetak(sah, periksa(sah)) == "Maksimal 22 SKS."


# Putar ulang bukti nyata: spike/bukti-kriteria2-gemini-3.5-flash-lite-A.txt baris 9, pertanyaan 1, panggilan
# set_model_response PERTAMA (tanpa 'status'; kutipan karangan "24 SKS", padahal c3 versi 2025 berisi 22 SKS).
# Disesuaikan ke kontrak baru: "sitasi" menjadi "rujukan", "pasal" dibuang, id teks menjadi UUID.
ARGUMEN_PERTAMA_BUKTI = {
    "jawaban": "Menurut peraturan akademik yang berlaku hari ini, batas maksimal SKS per semester adalah 24 SKS.",
    "rujukan": [{
        "chunk_id": C3, "jenis": "potongan", "version_id": V2025,
        "kutipan": "DATA SINTETIS — Beban studi maksimal per semester adalah 24 SKS.",
    }],
}


def test_putar_ulang_bukti_argumen_pertama_tanpa_status_ditolak_pydantic():
    with pytest.raises(ValidationError, match="status"):
        KeluaranModel(**ARGUMEN_PERTAMA_BUKTI)


def test_putar_ulang_bukti_kutipan_karangan_24_sks_ditolak_validator():
    karangan = KeluaranModel(status="JAWABAN", **ARGUMEN_PERTAMA_BUKTI)
    hasil = periksa(karangan)
    assert hasil.alasan == [f"rujukan 1: kutipan bukan substring persis dari potongan {C3}"]
    assert jawaban_tercetak(karangan, hasil) == PENOLAKAN_BAKU
