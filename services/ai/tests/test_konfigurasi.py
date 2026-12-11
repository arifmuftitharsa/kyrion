import dataclasses

import pytest

from kyrion_indexer.konfigurasi import KonfigurasiTidakValid, muat

# DATA SINTETIS: nilai rahasia di bawah hanya untuk uji.
URL = "postgresql://kyrion_indexer:rahasia-sintetis-uji@127.0.0.1:5433/kyrion"
KUNCI_API = "kunci-api-sintetis-uji"


@pytest.fixture
def env(tmp_path):
    (tmp_path / "storage").mkdir()
    keyring = tmp_path / "keyring.json"
    keyring.write_text("{}", encoding="utf-8")
    induk = tmp_path / "induk.key"
    induk.write_text("0" * 64, encoding="utf-8")
    return {
        "KYRION_INDEXER_DB_URL": URL,
        "GOOGLE_API_KEY": KUNCI_API,
        "KYRION_STORAGE_DIR": str(tmp_path / "storage"),
        "KYRION_KEYRING_FILE": str(keyring),
        "KYRION_MASTER_KEY_FILE": str(induk),
    }


def test_muat_dengan_bawaan(env):
    k = muat(env)
    assert (k.embed_rpm, k.embed_batch, k.polling_detik) == (10, 16, 10)
    assert k.db_url == URL and k.google_api_key == KUNCI_API


def test_repr_tidak_memuat_rahasia(env):
    teks = repr(muat(env))
    assert "rahasia-sintetis-uji" not in teks and KUNCI_API not in teks


def test_rahasia_dari_berkas_dipangkas(env, tmp_path):
    berkas = tmp_path / "api.secret"
    berkas.write_text(KUNCI_API + "\n", encoding="utf-8")
    del env["GOOGLE_API_KEY"]
    env["GOOGLE_API_KEY_FILE"] = str(berkas)
    assert muat(env).google_api_key == KUNCI_API


def test_langsung_dan_berkas_bersamaan_ditolak(env, tmp_path):
    env["GOOGLE_API_KEY_FILE"] = str(tmp_path / "apa-saja")
    with pytest.raises(KonfigurasiTidakValid, match="GOOGLE_API_KEY dan GOOGLE_API_KEY_FILE"):
        muat(env)


def test_berkas_rahasia_tidak_terbaca_pesan_tanpa_jalur(env, tmp_path):
    del env["GOOGLE_API_KEY"]
    env["GOOGLE_API_KEY_FILE"] = str(tmp_path / "tidak-ada.secret")
    with pytest.raises(KonfigurasiTidakValid) as galat:
        muat(env)
    assert str(galat.value) == "GOOGLE_API_KEY_FILE tidak dapat dibaca"


@pytest.mark.parametrize(
    "nama",
    [
        "KYRION_INDEXER_DB_URL",
        "GOOGLE_API_KEY",
        "KYRION_STORAGE_DIR",
        "KYRION_KEYRING_FILE",
        "KYRION_MASTER_KEY_FILE",
    ],
)
def test_variabel_wajib_kosong_atau_hilang_ditolak(env, nama):
    for nilai in (None, "", "   "):
        salah = dict(env)
        if nilai is None:
            del salah[nama]
        else:
            salah[nama] = nilai
        with pytest.raises(KonfigurasiTidakValid, match=nama):
            muat(salah)


def test_skema_db_salah_pesan_tanpa_nilai(env):
    env["KYRION_INDEXER_DB_URL"] = "mysql://pengguna:rahasia-sintetis-uji@host/db"
    with pytest.raises(KonfigurasiTidakValid) as galat:
        muat(env)
    assert "rahasia-sintetis-uji" not in str(galat.value)


def test_lokasi_harus_ada_dengan_jenis_benar(env, tmp_path):
    env["KYRION_STORAGE_DIR"] = env["KYRION_KEYRING_FILE"]  # berkas, bukan folder
    with pytest.raises(KonfigurasiTidakValid, match="KYRION_STORAGE_DIR bukan folder"):
        muat(env)
    env["KYRION_STORAGE_DIR"] = str(tmp_path / "storage")
    env["KYRION_MASTER_KEY_FILE"] = str(tmp_path)  # folder, bukan berkas
    with pytest.raises(KonfigurasiTidakValid, match="KYRION_MASTER_KEY_FILE bukan berkas"):
        muat(env)


@pytest.mark.parametrize(
    ("nama", "nilai"),
    [
        ("KYRION_EMBED_RPM", "0"),
        ("KYRION_EMBED_RPM", "1001"),
        ("KYRION_EMBED_BATCH", "abc"),
        ("KYRION_EMBED_BATCH", "-1"),
        ("KYRION_POLLING_DETIK", "3601"),
        ("KYRION_POLLING_DETIK", "1.5"),
    ],
)
def test_bilangan_di_luar_batas_ditolak(env, nama, nilai):
    env[nama] = nilai
    with pytest.raises(KonfigurasiTidakValid, match=nama):
        muat(env)


def test_bilangan_diisi(env):
    env.update(KYRION_EMBED_RPM="30", KYRION_EMBED_BATCH="4", KYRION_POLLING_DETIK="60")
    k = muat(env)
    assert (k.embed_rpm, k.embed_batch, k.polling_detik) == (30, 4, 60)


def test_konfigurasi_tidak_bisa_diubah(env):
    with pytest.raises(dataclasses.FrozenInstanceError):
        muat(env).embed_rpm = 1  # type: ignore[misc]
