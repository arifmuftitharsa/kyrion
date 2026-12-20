"""DATA SINTETIS: tidak membaca env sungguhan."""

import pytest

from kyrion_asisten.konfigurasi import MODEL_CADANGAN_BAWAAN, MODEL_UTAMA_BAWAAN, muat
from kyrion_indexer.konfigurasi import KonfigurasiTidakValid

WAJIB = {
    "KYRION_AI_TOKEN": "TOKEN-SINTETIS-" + "x" * 32,
    "KYRION_AGENT_DB_URL": "postgresql://agen:SANDI-SINTETIS@db/kyrion",
    "GOOGLE_API_KEY": "KUNCI-SINTETIS",
}


def test_bawaan_model_dan_nilai_tidak_muncul_di_repr():
    k = muat(WAJIB)
    assert (k.model_utama, k.model_cadangan) == (MODEL_UTAMA_BAWAAN, MODEL_CADANGAN_BAWAAN)
    assert (MODEL_UTAMA_BAWAAN, MODEL_CADANGAN_BAWAAN) == ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
    assert not any(v in repr(k) for v in WAJIB.values())


def test_model_dari_env():
    k = muat(WAJIB | {"KYRION_MODEL_UTAMA": "a", "KYRION_MODEL_CADANGAN": "b"})
    assert (k.model_utama, k.model_cadangan) == ("a", "b")


@pytest.mark.parametrize("nama", list(WAJIB))
def test_variabel_wajib_hilang_disebut_namanya(nama):
    with pytest.raises(KonfigurasiTidakValid, match=f"^{nama} belum diisi$"):
        muat({k: v for k, v in WAJIB.items() if k != nama})


@pytest.mark.parametrize("nama", list(WAJIB))
def test_berkas_secret_terbaca(nama, tmp_path):
    berkas = tmp_path / "rahasia"
    berkas.write_text(WAJIB[nama] + "\n", encoding="utf-8")
    env = {k: v for k, v in WAJIB.items() if k != nama} | {f"{nama}_FILE": str(berkas)}
    assert muat(env) == muat(WAJIB)


@pytest.mark.parametrize(
    "ubah",
    [
        {"KYRION_AI_TOKEN": "RAHASIA-PENDEK-" + "x" * 16},  # 31 karakter
        {"KYRION_AGENT_DB_URL": "mysql://agen:SANDI-SINTETIS@db"},
        {"KYRION_AI_TOKEN_FILE": "/RAHASIA/tidak/ada"},  # diisi bersamaan
        {"KYRION_AI_TOKEN": "", "KYRION_AI_TOKEN_FILE": "/RAHASIA/tidak/ada"},
    ],
    ids=["token-pendek", "skema-db", "ganda", "berkas-hilang"],
)
def test_galat_menyebut_nama_bukan_nilai(ubah):
    with pytest.raises(KonfigurasiTidakValid) as info:
        muat(WAJIB | ubah)
    pesan = str(info.value)
    assert "KYRION_" in pesan
    assert not any(t in pesan for t in ("RAHASIA", "SANDI", "SINTETIS"))
