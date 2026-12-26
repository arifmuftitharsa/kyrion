"""Uji perangkaian router, agen, validator, dan sitasi dengan router dan agen palsu."""

import asyncio
import io
import json
import logging
from datetime import date
from uuid import UUID

import pytest

from kyrion_asisten.agen import GalatKuota, GalatLayananSibuk, HasilAgen
from kyrion_asisten.data import PotonganTerambil, VersiBerlaku
from kyrion_asisten.kontrak import KeluaranModel, PermintaanTanya, ResponsTanya
from kyrion_asisten.layanan import NAMA_LOGGER, LayananTanya
from kyrion_asisten.router import HasilRouter, Langsung, Lanjut
from kyrion_asisten.validator import PENOLAKAN_BAKU, TEKS_TOLAK
from kyrion_indexer.log import buat_logger

# DATA SINTETIS. String unik untuk mencari kebocoran di log.

VA, C1 = UUID(int=1), UUID(int=11)
HARI_INI = date(2026, 12, 17)
PERTANYAAN = "PERTANYAAN-UNIK berapa SKS?"
RIWAYAT = "RIWAYAT-UNIK"
PILIHAN = "PILIHAN-UNIK"
ISI = "ISI-POTONGAN-UNIK beban studi maksimal 22 SKS."
KUTIPAN = "ISI-POTONGAN-UNIK beban studi"
JAWABAN = "JAWABAN-UNIK maksimal 22 SKS."
RAHASIA = ("PERTANYAAN-UNIK", "RIWAYAT-UNIK", "PILIHAN-UNIK", "ISI-POTONGAN-UNIK", "JAWABAN-UNIK")

POTONGAN = PotonganTerambil(C1, VA, ISI, "Pasal 7", 3, 4, 0.1)
VERSI = VersiBerlaku(UUID(int=101), VA, "2", date(2025, 8, 1), "SELESAI", "Peraturan Akademik")


def lanjut(boleh_versi=False):
    return HasilRouter(HARI_INI, lanjut=Lanjut([VERSI], [POTONGAN], boleh_versi, ["Keuangan"], PILIHAN))


def keluaran(status="JAWABAN", **ubah):
    isi = {
        "JAWABAN": {"rujukan": [{"jenis": "potongan", "version_id": VA, "chunk_id": C1, "kutipan": f" {KUTIPAN} "}]},
        "TANYA_BALIK": {"pilihan": ["Sarjana", "Magister"]},
        "TOLAK": {"alasan": "di_luar_cakupan"},
    }[status]
    return KeluaranModel(**{"status": status, "jawaban": JAWABAN} | isi | ubah)


class RouterPalsu:
    def __init__(self, hasil):
        self.hasil = hasil

    async def rute(self, permintaan):
        return self.hasil


class AgenPalsu:
    def __init__(self, keluaran_=None, kejadian="selesai", galat=None, potongan=(POTONGAN,)):
        self.keluaran, self.kejadian, self.galat, self.potongan = keluaran_, kejadian, galat, list(potongan)
        self.dipanggil = 0

    async def jalankan(self, permintaan, rute):
        self.dipanggil += 1
        if self.galat:
            raise self.galat
        return HasilAgen(self.keluaran, self.potongan, 1, 2, "model-palsu", self.kejadian)


def jawab(hasil_router, agen=None, logger=None) -> ResponsTanya:
    permintaan = PermintaanTanya(
        permintaan_id=UUID(int=7),
        percakapan_id=UUID(int=8),
        tanggal_hari_ini=HARI_INI,
        pertanyaan=PERTANYAAN,
        riwayat=[{"peran": "pengguna", "isi": RIWAYAT}],
    )
    waktu = iter([10.0, 11.5])
    layanan = LayananTanya(RouterPalsu(hasil_router), agen or AgenPalsu(), lambda: next(waktu), logger)
    return asyncio.run(layanan.jawab(permintaan))


@pytest.mark.parametrize("alasan", ["tanggal_tidak_sah", "versi_tidak_tersedia", "tidak_ada_konteks"])
def test_tolak_langsung_tanpa_agen(alasan):
    agen = AgenPalsu()
    langsung = Langsung("TOLAK", TEKS_TOLAK[alasan], [], alasan, regulasi_belum_tersedia=["Keuangan"])
    r = jawab(HasilRouter(HARI_INI, langsung=langsung), agen)
    assert (r.status, r.alasan, r.jawaban, r.sitasi, r.regulasi_belum_tersedia) == (
        "TOLAK",
        alasan,
        TEKS_TOLAK[alasan],
        [],
        ["Keuangan"],
    )
    assert (r.meta.model, r.meta.panggilan_model, r.meta.durasi_ms) == ("tanpa_model", 0, 1500)
    assert agen.dipanggil == 0


def test_tanya_balik_langsung_membawa_tanggal_pilihan():
    tanggal = [date(2026, 1, 1), date(2026, 3, 1)]
    langsung = Langsung("TANYA_BALIK", "Tanggal mana?", ["a", "b"], tanggal_pilihan=tanggal)
    r = jawab(HasilRouter(None, langsung=langsung))
    assert (r.status, r.pilihan, r.tanggal_pilihan, r.tanggal_acuan) == ("TANYA_BALIK", ["a", "b"], tanggal, None)


@pytest.mark.parametrize(
    ("kejadian", "alasan"),
    [
        ("batas_langkah", "batas_langkah"),
        ("diblokir_model", "diblokir_model"),
        ("json_tidak_valid", "tidak_terverifikasi"),
    ],
)
def test_kejadian_agen_menjadi_tolak(kejadian, alasan):
    r = jawab(lanjut(), AgenPalsu(kejadian=kejadian))
    assert (r.status, r.alasan, r.jawaban, r.sitasi) == ("TOLAK", alasan, TEKS_TOLAK[alasan], [])
    assert r.regulasi_belum_tersedia == ["Keuangan"]
    assert (r.meta.model, r.meta.panggilan_model, r.tanggal_acuan) == ("model-palsu", 2, HARI_INI)


def test_validator_gagal_penolakan_baku_tanpa_teks_model():
    r = jawab(lanjut(), AgenPalsu(keluaran(rujukan=[])))
    assert (r.status, r.alasan, r.jawaban, r.sitasi) == ("TOLAK", "tidak_terverifikasi", PENOLAKAN_BAKU, [])
    assert "JAWABAN-UNIK" not in r.model_dump_json()
    assert r.regulasi_belum_tersedia == ["Keuangan"]


def test_jawaban_lulus_sitasi_potongan_dan_versi_dari_data_server():
    rujukan = [
        {"jenis": "potongan", "version_id": VA, "chunk_id": C1, "kutipan": f" {KUTIPAN} "},
        {"jenis": "versi", "version_id": VA},
    ]
    k = keluaran(rujukan=rujukan, jawaban="Menurut Peraturan Karangan Model, Pasal 7: 22 SKS.")
    r = jawab(lanjut(), AgenPalsu(k))
    assert (r.status, r.alasan, r.jawaban) == ("JAWABAN", None, k.jawaban)
    potongan, versi = r.sitasi
    assert (potongan.regulasi, potongan.versi, potongan.chunk_id, potongan.heading) == (
        "Peraturan Akademik",
        "2",
        C1,
        "Pasal 7",
    )
    assert (potongan.page_start, potongan.page_end, potongan.kutipan) == (3, 4, KUTIPAN)
    assert (versi.jenis, versi.regulasi, versi.versi, versi.version_id) == ("versi", "Peraturan Akademik", "2", VA)
    assert (versi.chunk_id, versi.heading, versi.page_start, versi.kutipan) == (None, None, None, None)
    assert r.regulasi_belum_tersedia == ["Keuangan"]


def test_sitasi_memakai_teks_asli_potongan_bila_kutipan_model_beda_pergantian_baris():
    potongan = PotonganTerambil(C1, VA, "ISI-POTONGAN-UNIK beban studi\nmaksimal 22 SKS.", "Pasal 7", 3, 4, 0.1)
    rujukan = [{"jenis": "potongan", "version_id": VA, "chunk_id": C1, "kutipan": "beban studi maksimal 22 SKS"}]
    r = jawab(lanjut(), AgenPalsu(keluaran(rujukan=rujukan), potongan=[potongan]))
    assert r.sitasi[0].kutipan == "beban studi\nmaksimal 22 SKS"


@pytest.mark.parametrize("boleh", [True, False])
def test_boleh_sitasi_versi_diteruskan_ke_validator(boleh):
    k = keluaran(rujukan=[{"jenis": "versi", "version_id": VA}])
    assert jawab(lanjut(boleh), AgenPalsu(k)).status == ("JAWABAN" if boleh else "TOLAK")


def test_jawaban_versi_saja_memakai_teks_server_bukan_teks_model():
    k = keluaran(rujukan=[{"jenis": "versi", "version_id": VA}], jawaban="Maksimal 24 SKS.")
    r = jawab(lanjut(boleh_versi=True), AgenPalsu(k))
    assert (r.status, r.alasan) == ("JAWABAN", None)
    assert r.jawaban == "Versi yang berlaku: Peraturan Akademik versi 2, berlaku sejak 1 Agustus 2025."
    assert "24" not in r.jawaban
    assert [(s.jenis, s.regulasi, s.versi) for s in r.sitasi] == [("versi", "Peraturan Akademik", "2")]


def test_jawaban_potongan_dan_versi_tetap_memakai_teks_model():
    rujukan = [
        {"jenis": "potongan", "version_id": VA, "chunk_id": C1, "kutipan": KUTIPAN},
        {"jenis": "versi", "version_id": VA},
    ]
    k = keluaran(rujukan=rujukan)
    assert jawab(lanjut(boleh_versi=True), AgenPalsu(k)).jawaban == JAWABAN


def test_tolak_dari_model_memakai_teks_server():
    r = jawab(lanjut(), AgenPalsu(keluaran("TOLAK")))
    assert (r.status, r.alasan, r.jawaban) == ("TOLAK", "di_luar_cakupan", TEKS_TOLAK["di_luar_cakupan"])
    assert r.regulasi_belum_tersedia == ["Keuangan"]


def test_tolak_dari_model_tanpa_teks_tidak_menjadi_tidak_terverifikasi():
    r = jawab(lanjut(), AgenPalsu(keluaran("TOLAK", jawaban="")))
    assert (r.status, r.alasan, r.jawaban) == ("TOLAK", "di_luar_cakupan", TEKS_TOLAK["di_luar_cakupan"])


def test_tanya_balik_dari_model():
    r = jawab(lanjut(), AgenPalsu(keluaran("TANYA_BALIK")))
    assert (r.status, r.pilihan, r.tanggal_pilihan, r.sitasi) == ("TANYA_BALIK", ["Sarjana", "Magister"], [], [])
    assert r.regulasi_belum_tersedia == ["Keuangan"]


def test_tanya_balik_beralasan_tetap_tampil_tanpa_alasannya():
    r = jawab(lanjut(), AgenPalsu(keluaran("TANYA_BALIK", alasan="tidak_ada_konteks")))
    assert (r.status, r.alasan, r.pilihan) == ("TANYA_BALIK", None, ["Sarjana", "Magister"])


def test_validation_error_internal_menjadi_tolak_dan_tercatat(caplog):
    rusak = PotonganTerambil(C1, VA, ISI, "Pasal 7", 5, 4, 0.1)  # page_end < page_start: bug data
    r = jawab(lanjut(), AgenPalsu(keluaran(), potongan=[rusak]))
    assert (r.status, r.alasan, r.jawaban, r.sitasi) == ("TOLAK", "tidak_terverifikasi", PENOLAKAN_BAKU, [])
    (catatan,) = caplog.records
    assert catatan.levelno == logging.ERROR and catatan.medan["galat"] == "ValidationError"


@pytest.mark.parametrize("galat", [GalatKuota(), GalatLayananSibuk()], ids=["kuota", "sibuk"])
def test_galat_agen_diteruskan_dan_tercatat(galat, caplog):
    caplog.set_level(logging.INFO, NAMA_LOGGER)
    with pytest.raises(type(galat)):
        jawab(lanjut(), AgenPalsu(galat=galat))
    (catatan,) = caplog.records
    assert catatan.medan["galat"] == type(galat).__name__


def isi_log(record):
    return f"{record.getMessage()} {json.dumps(record.medan)} {record.exc_info}"


@pytest.mark.parametrize(
    "agen",
    [
        AgenPalsu(keluaran()),
        AgenPalsu(keluaran(rujukan=[])),
        AgenPalsu(keluaran("TANYA_BALIK")),
        AgenPalsu(keluaran(), potongan=[PotonganTerambil(C1, VA, ISI, None, 5, 4, 0.1)]),
    ],
    ids=["lulus", "validator-gagal", "tanya-balik", "galat-internal"],
)
def test_log_satu_baris_tanpa_isi_percakapan(agen, caplog):
    caplog.set_level(logging.INFO, NAMA_LOGGER)
    jawab(lanjut(), agen)
    (catatan,) = caplog.records
    assert not any(r in isi_log(catatan) for r in RAHASIA)
    assert catatan.medan["permintaan_id"] == str(UUID(int=7))
    assert (catatan.medan["jumlah_potongan"], catatan.medan["panggilan_model"], catatan.medan["durasi_ms"]) == (
        1,
        2,
        1500,
    )


def test_log_json_memuat_medan_dan_alasan_validator():
    aliran = io.StringIO()
    jawab(lanjut(), AgenPalsu(keluaran(rujukan=[])), buat_logger(aliran, "uji_layanan_json"))
    (baris,) = [json.loads(b) for b in aliran.getvalue().splitlines()]
    assert baris["peristiwa"] == "tanya_selesai"
    assert (baris["status"], baris["alasan"], baris["kejadian"], baris["jumlah_langkah_tool"]) == (
        "TOLAK",
        "tidak_terverifikasi",
        "selesai",
        1,
    )
    assert baris["alasan_validator"] == "status JAWABAN wajib punya minimal satu rujukan"
