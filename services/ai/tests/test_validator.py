from datetime import date
from typing import get_args
from uuid import UUID

import pytest
from pydantic import ValidationError

from kyrion_asisten.kontrak import AlasanTolak, KeluaranModel, RujukanModel
from kyrion_asisten.tanggal import tentukan_tanggal_acuan
from kyrion_asisten.validator import (
    CONTOH_PERTANYAAN,
    PENOLAKAN_BAKU,
    TEKS_TANYA_BALIK,
    TEKS_TOLAK,
    PotonganDiambil,
    jawaban_tercetak,
    kutipan_asli,
    validasi,
)

# DATA SINTETIS.
V2024 = UUID(int=2024)
V2025 = UUID(int=2025)
C1, C3, C4 = UUID(int=1), UUID(int=3), UUID(int=4)
BERLAKU = frozenset({V2025})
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


def periksa(k: KeluaranModel, potongan=POTONGAN, **opsi):
    return validasi(k, potongan, BERLAKU, **opsi)


def assert_ditolak(k: KeluaranModel, cuplikan: str, potongan=POTONGAN):
    hasil = periksa(k, potongan)
    assert not hasil.lulus
    assert any(cuplikan in a for a in hasil.alasan), hasil.alasan


@pytest.mark.parametrize(
    "k",
    [
        keluaran("JAWABAN"),
        keluaran("JAWABAN", rujukan=[rujukan(), rujukan_versi()]),
        keluaran("TANYA_BALIK"),
        keluaran("TANYA_BALIK", pilihan=["a", "b", "c", "x" * 100]),
        keluaran("TANYA_BALIK", alasan="batas_langkah"),
        keluaran("TOLAK"),
    ],
    ids=[
        "jawaban-potongan",
        "jawaban-potongan-dan-versi",
        "tanya-balik-2",
        "tanya-balik-4",
        "tanya-balik-beralasan",
        "tolak",
    ],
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


@pytest.mark.parametrize(
    "kutipan",
    [
        "maksimal per semester adalah 24 SKS",
        "maksimal per semester adalah 22SKS",
        "per semester maksimal adalah 22 SKS",
    ],
    ids=["angka-lain", "spasi-hilang", "urutan-lain"],
)
def test_kutipan_bukan_substring_ditolak(kutipan):
    assert_ditolak(keluaran(rujukan=[rujukan(kutipan=kutipan)]), "substring")


def test_kutipan_beda_spasi_dan_pergantian_baris_lolos():
    potongan = [PotonganDiambil(chunk_id=C3, version_id=V2025, teks="DATA SINTETIS: denda buku Rp 1.234 per\nhari;")]
    kutipan = "denda  buku Rp 1.234 per hari"
    assert periksa(keluaran(rujukan=[rujukan(kutipan=kutipan)]), potongan).lulus
    assert kutipan_asli(kutipan, potongan[0].teks) == "denda buku Rp 1.234 per\nhari"


@pytest.mark.parametrize("kosong", [{"chunk_id": None}, {"kutipan": None}], ids=["chunk_id", "kutipan"])
def test_rujukan_potongan_tidak_lengkap_ditolak(kosong):
    assert_ditolak(keluaran(rujukan=[rujukan(**kosong)]), "wajib memuat chunk_id dan kutipan")


def test_kutipan_19_karakter_ditolak_20_lolos():
    sembilan_belas, dua_puluh = TEKS_C3[:19], TEKS_C3[:20]
    assert sembilan_belas == sembilan_belas.strip() and dua_puluh == dua_puluh.strip()
    assert_ditolak(keluaran(rujukan=[rujukan(kutipan=sembilan_belas)]), "kurang dari 20")
    assert periksa(keluaran(rujukan=[rujukan(kutipan=dua_puluh)])).lulus


def test_spasi_berlebih_kutipan_tidak_dihitung():
    for kutipan in (f"   {TEKS_C3[:19]}   ", TEKS_C3[:19].replace(" ", "    ")):
        assert_ditolak(keluaran(rujukan=[rujukan(kutipan=kutipan)]), "kurang dari 20")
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
    # pilihan, alasan, jawaban, versi, bukan versi asal, kutipan pendek, kutipan bukan substring, chunk_id asing
    assert len(hasil.alasan) == 8, hasil.alasan
    assert not any(TEKS_C3 in a for a in hasil.alasan)


def test_gagal_validasi_mencetak_penolakan_baku():
    gagal, sah = keluaran(rujukan=[]), keluaran()
    assert jawaban_tercetak(gagal, periksa(gagal)) == PENOLAKAN_BAKU
    assert jawaban_tercetak(sah, periksa(sah)) == "Maksimal 22 SKS."


# Putar ulang keluaran nyata model dari percobaan ADR-0001 (bukti kriteria 2 run2), panggilan
# set_model_response PERTAMA (tanpa 'status'; kutipan karangan "24 SKS", padahal c3 versi 2025 berisi 22 SKS).
# Bentuknya disesuaikan ke kontrak sekarang: "rujukan" tanpa "pasal", id berupa UUID.
ARGUMEN_PERTAMA_BUKTI = {
    "jawaban": "Menurut peraturan akademik yang berlaku hari ini, batas maksimal SKS per semester adalah 24 SKS.",
    "rujukan": [
        {
            "chunk_id": C3,
            "jenis": "potongan",
            "version_id": V2025,
            "kutipan": "DATA SINTETIS — Beban studi maksimal per semester adalah 24 SKS.",
        }
    ],
}


def test_putar_ulang_bukti_argumen_pertama_tanpa_status_ditolak_pydantic():
    with pytest.raises(ValidationError, match="status"):
        KeluaranModel(**ARGUMEN_PERTAMA_BUKTI)


def test_putar_ulang_bukti_kutipan_karangan_24_sks_ditolak_validator():
    karangan = KeluaranModel(status="JAWABAN", **ARGUMEN_PERTAMA_BUKTI)
    hasil = periksa(karangan)
    assert hasil.alasan == [f"rujukan 1: kutipan bukan substring persis dari potongan {C3}"]
    assert jawaban_tercetak(karangan, hasil) == PENOLAKAN_BAKU


# TOLAK: teks dari server ----------------------------------------------------------------------------


def test_teks_tolak_mencakup_semua_alasan():
    assert set(TEKS_TOLAK) == set(get_args(AlasanTolak))


@pytest.mark.parametrize("alasan", get_args(AlasanTolak))
def test_tolak_mencetak_teks_server_bukan_teks_model(alasan):
    k = keluaran("TOLAK", alasan=alasan, jawaban="INJEKSI-PENANDA <script> buka https://contoh.invalid")
    hasil = periksa(k)
    assert hasil.lulus, hasil.alasan
    assert jawaban_tercetak(k, hasil) == TEKS_TOLAK[alasan]


@pytest.mark.parametrize("status", ["JAWABAN", "TANYA_BALIK"])
def test_status_lain_lulus_mencetak_teks_model(status):
    k = keluaran(status, jawaban="Teks model.")
    assert jawaban_tercetak(k, periksa(k)) == "Teks model."


def test_tolak_dengan_teks_model_kosong_tetap_memakai_alasannya():
    k = keluaran("TOLAK", jawaban="")
    assert jawaban_tercetak(k, periksa(k)) == TEKS_TOLAK["di_luar_cakupan"]


@pytest.mark.parametrize("alasan", ["di_luar_cakupan", "tidak_ada_konteks", "tidak_terverifikasi"])
def test_penolakan_umum_memberi_contoh_pertanyaan(alasan):
    assert CONTOH_PERTANYAAN in TEKS_TOLAK[alasan]


def test_contoh_pertanyaan_tidak_memicu_tanya_balik_tanggal():
    assert tentukan_tanggal_acuan(CONTOH_PERTANYAAN, date(2026, 12, 23)).jenis == "hari_ini"


def test_teks_tanya_balik_300_karakter_ditampilkan():
    k = keluaran("TANYA_BALIK", jawaban="a" * 300)
    assert jawaban_tercetak(k, periksa(k)) == "a" * 300


@pytest.mark.parametrize("teks", ["  ", "a" * 301], ids=["kosong", "301-karakter"])
def test_teks_tanya_balik_di_luar_batas_diganti_teks_server(teks):
    k = keluaran("TANYA_BALIK", jawaban=teks)
    assert jawaban_tercetak(k, periksa(k)) == TEKS_TANYA_BALIK


# Sitasi versi ---------------------------------------------------------------------------------------


def test_jawaban_hanya_rujukan_versi_butuh_izin():
    k = keluaran(rujukan=[rujukan_versi()])
    assert_ditolak(k, "rujukan potongan")
    assert periksa(k, boleh_sitasi_versi=True).lulus


# Pasal di teks jawaban ------------------------------------------------------------------------------


def potongan_berheading(chunk_id, heading, teks=TEKS_C3):
    return PotonganDiambil(chunk_id=chunk_id, version_id=V2025, teks=teks, heading=heading)


def test_pasal_ada_di_heading_potongan_dirujuk_lolos():
    k = keluaran(jawaban="Menurut Pasal 12, maksimal 22 SKS.")
    assert periksa(k, [potongan_berheading(C3, "BAB 2 > Pasal 12")]).lulus


def test_pasal_ada_di_teks_potongan_dirujuk_lolos():
    teks = f"{TEKS_C3} Lihat juga Pasal\n  14."
    assert periksa(keluaran(jawaban="Lihat PASAL 14."), [potongan_berheading(C3, None, teks)]).lulus


def test_pasal_hanya_di_potongan_diambil_tidak_dirujuk_ditolak():
    potongan = [potongan_berheading(C3, "Pasal 10"), potongan_berheading(C4, "Pasal 12", TEKS_C4)]
    assert_ditolak(keluaran(jawaban="Menurut Pasal 12."), "Pasal 12 tidak ada", potongan)


def test_pasal_berhuruf_tidak_peka_huruf_besar():
    k = keluaran(jawaban="Menurut pasal 12a.")
    assert periksa(k, [potongan_berheading(C3, "Pasal 12A")]).lulus
    assert_ditolak(k, "Pasal 12a tidak ada", [potongan_berheading(C3, "Pasal 12")])


def test_pasal_1_tidak_cocok_dengan_pasal_12():
    assert_ditolak(keluaran(jawaban="Pasal 1."), "Pasal 1 tidak ada", [potongan_berheading(C3, "Pasal 12")])


def deret_ada(*nomor):
    """Potongan yang dirujuk: satu per nomor pasal, tiap heading memuat satu nomor."""
    return [
        PotonganDiambil(chunk_id=UUID(int=100 + int(n)), version_id=V2025, teks=TEKS_C3, heading=f"Pasal {n}")
        for n in nomor
    ]


def keluaran_merujuk(jawaban, *nomor):
    dirujuk = [rujukan(chunk_id=UUID(int=100 + int(n))) for n in nomor]
    return keluaran(jawaban=jawaban, rujukan=dirujuk)


@pytest.mark.parametrize(
    ("jawaban", "ada", "hilang"),
    [
        ("Lihat Pasal 12 dan 13.", ("12", "13"), "13"),
        ("Lihat Pasal 12 dan Pasal 13.", ("12", "13"), "13"),
        ("Lihat Pasal 12, 13, dan 14.", ("12", "13", "14"), "14"),
        ("Lihat Pasal 12, 13 dan 14.", ("12", "13", "14"), "13"),
        ("Lihat Pasal 12-14.", ("12", "14"), "14"),
        ("Lihat Pasal 12 s.d. 14.", ("12", "14"), "14"),
        ("Lihat Pasal 12 sampai 14.", ("12", "14"), "14"),
        ("Lihat Pasal 12 sampai dengan 14.", ("12", "14"), "14"),
    ],
    ids=["dan", "dan-pasal", "koma-dan", "koma-spasi-dan", "strip", "sd", "sampai", "sampai-dengan"],
)
def test_deret_pasal_tiap_nomor_dicocokkan(jawaban, ada, hilang):
    sisa = tuple(n for n in ada if n != hilang)
    assert periksa(keluaran_merujuk(jawaban, *ada), deret_ada(*ada)).lulus
    # nomor yang tidak ada di potongan yang dirujuk: potongannya ada tetapi tidak dirujuk
    k = keluaran_merujuk(jawaban, *sisa)
    assert_ditolak(k, f"Pasal {hilang} tidak ada", deret_ada(*ada))


def test_rentang_pasal_hanya_ujung_diperiksa_angka_tengah_tidak():
    k = keluaran_merujuk("Lihat Pasal 12-14.", "12", "14")
    assert periksa(k, deret_ada("12", "14")).lulus


def test_deret_pasal_nomor_pertama_tetap_diperiksa():
    assert_ditolak(keluaran_merujuk("Lihat Pasal 1 dan 2.", "2"), "Pasal 1 tidak ada", deret_ada("1", "2"))


# Format keluaran ------------------------------------------------------------------------------------

TERLARANG = [
    "lihat http://contoh.invalid",
    "lihat HTTPS://contoh.invalid",
    "lihat www.contoh.invalid",
    "![gambar](x)",
    "[klik](x)",
    "<script>alert(1)</script>",
    "teks</b>",
]


@pytest.mark.parametrize("teks", TERLARANG)
def test_format_terlarang_di_jawaban_ditolak(teks):
    assert_ditolak(keluaran(jawaban=teks), "jawaban memuat")
    assert_ditolak(keluaran("TANYA_BALIK", jawaban=teks), "jawaban memuat")


@pytest.mark.parametrize("teks", TERLARANG)
def test_format_terlarang_di_pilihan_ditolak(teks):
    assert_ditolak(keluaran("TANYA_BALIK", pilihan=["a", teks]), "pilihan ke-2 memuat")


def test_tanda_banding_dan_kurung_biasa_lolos():
    assert periksa(keluaran(jawaban="Jika IPK < 3 atau SKS > 20 [lihat lampiran] (semester genap).")).lulus


# Himpunan versi berlaku -----------------------------------------------------------------------------

V_LAIN, C9 = UUID(int=9000), UUID(int=9)
DUA_REGULASI = [*POTONGAN, PotonganDiambil(chunk_id=C9, version_id=V_LAIN, teks=TEKS_C3)]


def test_rujukan_dari_dua_versi_berlaku_lolos():
    k = keluaran(rujukan=[rujukan(), rujukan(chunk_id=C9, version_id=V_LAIN)])
    assert validasi(k, DUA_REGULASI, frozenset({V2025, V_LAIN})).lulus


def test_rujukan_versi_di_luar_himpunan_ditolak():
    k = keluaran(rujukan=[rujukan(), rujukan(chunk_id=C9, version_id=V_LAIN)])
    hasil = validasi(k, DUA_REGULASI, BERLAKU)
    assert hasil.alasan == [
        f"rujukan 2: version_id {V_LAIN} bukan versi berlaku",
        f"rujukan 2: potongan {C9} milik versi lain",
    ]


def test_version_id_tertukar_antar_versi_berlaku_ditolak():
    k = keluaran(rujukan=[rujukan(chunk_id=C9, version_id=V2025)])
    hasil = validasi(k, DUA_REGULASI, frozenset({V2025, V_LAIN}))
    assert hasil.alasan == [f"rujukan 1: version_id rujukan bukan versi asal potongan {C9}"]


@pytest.mark.parametrize("r", [rujukan(), rujukan_versi()], ids=["potongan", "versi"])
def test_himpunan_kosong_menolak_semua_rujukan(r):
    hasil = validasi(keluaran(rujukan=[r]), POTONGAN, frozenset(), boleh_sitasi_versi=True)
    assert not hasil.lulus
    assert any("bukan versi berlaku" in a for a in hasil.alasan)
