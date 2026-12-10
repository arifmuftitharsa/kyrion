"""Uji callback batas langkah (before_tool_callback) tanpa agen, tanpa model, tanpa kunci."""
from types import SimpleNamespace

from agen_spike import BATAS_LANGKAH, ERROR_BATAS, buat_batas_langkah

TOOL_VERSI = SimpleNamespace(name="kyrion_get_effective_version")
TOOL_CARI = SimpleNamespace(name="kyrion_search_chunks")
TOOL_PENUTUP = SimpleNamespace(name="set_model_response")


def konteks() -> SimpleNamespace:
    return SimpleNamespace(state={})  # sesi baru = state kosong, seperti satu pertanyaan baru


def test_empat_panggilan_data_lolos_panggilan_kelima_ditolak():
    log, ctx = [], konteks()
    batasi = buat_batas_langkah(log.append)
    for _ in range(BATAS_LANGKAH):
        assert batasi(TOOL_CARI, {}, ctx) is None
    assert batasi(TOOL_CARI, {}, ctx) == {"error": "batas langkah tercapai, akhiri dengan status tolak"}
    assert ERROR_BATAS == "batas langkah tercapai, akhiri dengan status tolak"
    assert log == ["[batas langkah] panggilan ke-5 ditolak: kyrion_search_chunks"]


def test_kedua_tool_data_dihitung_bersama():
    ctx = konteks()
    batasi = buat_batas_langkah(lambda _: None)
    assert [batasi(t, {}, ctx) for t in (TOOL_VERSI, TOOL_CARI, TOOL_CARI, TOOL_CARI)] == [None] * 4
    assert batasi(TOOL_VERSI, {}, ctx) == {"error": ERROR_BATAS}


def test_set_model_response_tidak_dihitung_dan_tidak_ditolak():
    ctx = konteks()
    batasi = buat_batas_langkah(lambda _: None)
    for _ in range(BATAS_LANGKAH):
        assert batasi(TOOL_CARI, {}, ctx) is None
    assert batasi(TOOL_PENUTUP, {}, ctx) is None  # tool penutup lolos walau batas data sudah penuh
    assert ctx.state["langkah_data"] == BATAS_LANGKAH


def test_penghitung_reset_untuk_pertanyaan_baru():
    batasi = buat_batas_langkah(lambda _: None)
    lama = konteks()
    for _ in range(BATAS_LANGKAH + 1):
        batasi(TOOL_CARI, {}, lama)
    baru = konteks()  # sesi baru tiap pertanyaan (state kosong)
    assert batasi(TOOL_CARI, {}, baru) is None
    assert baru.state["langkah_data"] == 1
