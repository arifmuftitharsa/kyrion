"""Uji unit verifikasi di luar vektor TS: RFC 5869, kunci induk, keyring tidak valid, gagal tertutup."""

import copy
import json
from dataclasses import replace
from datetime import UTC, datetime

import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from kyrion_indexer.kanonis import DataTidakSah, DataVersi, iso_milidetik, payload_pengesahan
from kyrion_indexer.verifikasi import (
    MAX_INPUT_BYTES,
    KeyringTidakValid,
    KunciIndukTidakValid,
    _hkdf_sha256,
    baca_keyring,
    baca_kunci_induk,
    parse_keyring,
    parse_kunci_induk,
    turunkan_kunci_mac,
    verifikasi_versi,
)
from test_vektor_lintas_bahasa import VEKTOR, kasus_verifikasi

# DATA SINTETIS.


def test_hkdf_sha256_rfc5869_kasus_3_salt_dan_info_kosong():
    okm = _hkdf_sha256(bytes([0x0B] * 22), b"", b"", 42)
    assert okm.hex() == ("8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8")


def test_kunci_mac_menolak_kunci_induk_bukan_32_byte():
    for panjang in (0, 31, 33):
        with pytest.raises(ValueError):
            turunkan_kunci_mac(bytes(panjang))


def test_parse_kunci_induk():
    assert parse_kunci_induk("  " + "ab" * 32 + "\n") == bytes.fromhex("ab" * 32)
    assert parse_kunci_induk("AB" * 32) == bytes.fromhex("ab" * 32)  # sama dengan TS: hex huruf besar diterima
    for salah in ("", "ab" * 31, "ab" * 33, "zz" * 32, "ab" * 31 + "a\nb"):
        with pytest.raises(KunciIndukTidakValid) as galat:
            parse_kunci_induk(salah)
        assert salah.strip() not in str(galat.value) or salah.strip() == ""


def test_baca_kunci_induk_berkas(tmp_path):
    berkas = tmp_path / "induk.key"
    berkas.write_text("cd" * 32 + "\n", encoding="utf-8")
    berkas.chmod(0o600)
    assert baca_kunci_induk(berkas) == bytes.fromhex("cd" * 32)
    with pytest.raises(KunciIndukTidakValid, match="tidak dapat dibaca"):
        baca_kunci_induk(tmp_path / "tidak-ada.key")


def keyring_rotasi() -> dict:
    return copy.deepcopy(VEKTOR["keyring"]["rotasi"])


def test_keyring_valid_dan_berkas(tmp_path):
    teks = json.dumps(VEKTOR["keyring"]["aktif"])
    (tmp_path / "keyring.json").write_text(teks, encoding="utf-8")
    assert len(baca_keyring(tmp_path / "keyring.json").kunci) == 1
    with pytest.raises(KeyringTidakValid, match="tidak dapat dibaca"):  # hilang bukan keyring kosong
        baca_keyring(tmp_path / "tidak-ada.json")


def _ubah(fn):
    k = keyring_rotasi()
    fn(k)
    return k


def _rsa_spki_base64() -> str:
    import base64

    der = (
        rsa.generate_private_key(public_exponent=65537, key_size=2048)
        .public_key()
        .public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    )
    return base64.b64encode(der).decode()


@pytest.mark.parametrize(
    ("nama", "teks"),
    [
        ("bukan JSON", "{bukan json"),
        ("versi 2", json.dumps({"versi": 2, "kunci": []})),
        ("versi true", json.dumps({"versi": True, "kunci": []})),
        ("field tak dikenal di akar", json.dumps({"versi": 1, "kunci": [], "x": 1})),
        ("field tak dikenal di entri", json.dumps(_ubah(lambda k: k["kunci"][0].update(x=1)))),
        ("dua kunci aktif", json.dumps(_ubah(lambda k: k["kunci"][0].update(status="aktif", dirotasiPada=None)))),
        ("id tidak cocok dengan kunci publik", json.dumps(_ubah(lambda k: k["kunci"][0].update(id="0" * 32)))),
        ("id ganda", json.dumps(_ubah(lambda k: k["kunci"].append(copy.deepcopy(k["kunci"][0]))))),
        (
            "stempel tidak sesuai status",
            json.dumps(_ubah(lambda k: k["kunci"][1].update(dicabutPada="2026-03-01T00:00:00.000Z"))),
        ),
        ("waktu bukan ISO UTC", json.dumps(_ubah(lambda k: k["kunci"][0].update(dibuatPada="2026-01-01")))),
        (
            "base64 longgar (ada newline)",
            json.dumps(_ubah(lambda k: k["kunci"][0].update(kunciPublik=k["kunci"][0]["kunciPublik"] + "\n"))),
        ),
        ("kunci publik RSA", json.dumps(_ubah(lambda k: k["kunci"][0].update(kunciPublik=_rsa_spki_base64())))),
    ],
)
def test_keyring_tidak_valid_ditolak(nama, teks):
    with pytest.raises(KeyringTidakValid):
        parse_keyring(teks)


def test_pesan_keyring_tidak_memuat_isi():
    with pytest.raises(KeyringTidakValid) as galat:
        parse_keyring('{"versi": 1, "kunci": [{"rahasia-sintetis": 1}]}')
    assert "rahasia-sintetis" not in str(galat.value)


def positif() -> dict:
    return kasus_verifikasi(next(k for k in VEKTOR["verifikasi"] if k["nama"] == "positif: sah"))


def test_status_selain_sah_atau_digantikan_ditolak():
    for status in ("DRAF", "DIBATALKAN"):
        kasus = positif()
        kasus["kandidat"] = replace(kasus["kandidat"], status=status)
        assert verifikasi_versi(**kasus).alasan == "status-tidak-sah"
    kasus = positif()
    kasus["kandidat"] = replace(kasus["kandidat"], status="DIGANTIKAN")
    assert verifikasi_versi(**kasus).lolos


def test_kunci_induk_salah_panjang_atau_salah_nilai_gagal_tertutup():
    for kunci in (b"", bytes(31), bytes(33), bytes(32)):
        kasus = positif()
        kasus["kunci_induk"] = kunci
        hasil = verifikasi_versi(**kasus)
        assert (hasil.lolos, hasil.alasan) == (False, "integritas-gagal")


def test_berkas_di_atas_batas_ditolak_sebelum_dihitung():
    kasus = positif()
    kasus["berkas"] = bytes(MAX_INPUT_BYTES + 1)
    assert verifikasi_versi(**kasus).alasan == "integritas-gagal"


def test_tag_huruf_besar_atau_awalan_salah_ditolak():
    kasus = positif()
    tag = kasus["kandidat"].integrity_tag
    for salah in (tag.upper(), "v2$" + tag[3:], tag + "0", tag[:-1]):
        k = dict(kasus, kandidat=replace(kasus["kandidat"], integrity_tag=salah))
        assert verifikasi_versi(**k).alasan == "integritas-gagal"


def test_iso_milidetik_memotong_mikrodetik_dan_menolak_waktu_naif():
    assert iso_milidetik(datetime(2026, 2, 1, 10, 20, 30, 123999, tzinfo=UTC)) == "2026-02-01T10:20:30.123Z"
    data = DataVersi(
        "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b",
        "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c",
        "1.0",
        "2026-01-15",
        "a" * 64,
        "a.pdf",
        1,
    )
    with pytest.raises(DataTidakSah) as galat:
        payload_pengesahan(data, "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d", datetime(2026, 2, 1), "b" * 32)
    assert galat.value.field == "approvedAt"
