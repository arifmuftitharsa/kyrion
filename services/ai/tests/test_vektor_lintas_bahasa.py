"""Python harus menghasilkan byte dan keputusan yang sama persis dengan kode TS (apps/web/lib/crypto).

Vektor dibuat dari TS oleh vektor-lintas-bahasa.test.ts. DATA SINTETIS: kunci hanya kunci uji.
"""

import base64
import json
from datetime import datetime
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat, load_der_public_key
from cryptography.exceptions import InvalidSignature

from kyrion_indexer.kanonis import DataTidakSah, DataVersi, kanonisasi_versi, payload_pengesahan
from kyrion_indexer.verifikasi import (
    BarisKunciDb,
    EntriKunci,
    KandidatVersi,
    buat_tag,
    id_kunci,
    kunci_boleh_memverifikasi,
    parse_keyring,
    turunkan_kunci_mac,
    verifikasi_versi,
)

VEKTOR = json.loads((Path(__file__).parent / "vektor" / "pengesahan-v1.json").read_text(encoding="utf-8"))
KUNCI_INDUK = bytes.fromhex(VEKTOR["kunci"]["kunci_induk_hex"])


def waktu(teks: str | None) -> datetime | None:
    return None if teks is None else datetime.fromisoformat(teks)


def data_dari(m: dict) -> DataVersi:
    return DataVersi(
        m["id"],
        m["regulationId"],
        m["versionNumber"],
        m["effectiveDate"],
        m["fileSha256"],
        m["fileName"],
        m["fileSize"],
    )


def test_jumlah_kasus_sesuai_vektor():
    assert len(VEKTOR["verifikasi"]) == 20
    assert len(VEKTOR["kanonis"]) >= 8 and len(VEKTOR["pengesahan"]) >= 6


def test_kunci_mac_turunan_sama():
    assert turunkan_kunci_mac(KUNCI_INDUK).hex() == VEKTOR["kunci"]["kunci_mac_hex"]


@pytest.mark.parametrize("nama", ["ed25519_1", "ed25519_2"])
def test_id_kunci_dan_publik_dari_seed_sama(nama):
    k = VEKTOR["kunci"][nama]
    privat = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(k["seed_hex"]))
    spki = privat.public_key().public_bytes(Encoding.DER, PublicFormat.SubjectPublicKeyInfo)
    assert spki.hex() == base64.b64decode(k["kunci_publik_spki_base64"]).hex()
    assert id_kunci(spki) == k["id"]


@pytest.mark.parametrize("k", VEKTOR["kanonis"], ids=lambda k: k["nama"])
def test_kanonisasi_sama_dengan_ts(k):
    assert kanonisasi_versi(data_dari(k["masukan"])).hex() == k["hasil_hex"]


@pytest.mark.parametrize("k", VEKTOR["kanonis_tolak"], ids=lambda k: k["nama"])
def test_kanonisasi_menolak_field_yang_sama_dengan_ts(k):
    with pytest.raises(DataTidakSah) as galat:
        kanonisasi_versi(data_dari(k["masukan"]))
    assert galat.value.field == k["field"]


@pytest.mark.parametrize("k", VEKTOR["pengesahan"], ids=lambda k: k["nama"])
def test_pengesahan_sama_dengan_ts(k):
    m = k["masukan"]
    data = data_dari(m)
    payload = payload_pengesahan(data, m["approvedById"], waktu(m["approvedAt"]), m["signingKeyId"])
    assert kanonisasi_versi(data).hex() == k["kanonis_hex"]
    assert payload.hex() == k["payload_hex"]
    assert buat_tag(KUNCI_INDUK, data) == k["tag"]

    privat = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(VEKTOR["kunci"]["ed25519_1"]["seed_hex"]))
    assert privat.sign(payload).hex() == k["signature_hex"]  # Ed25519 deterministik

    publik = load_der_public_key(base64.b64decode(VEKTOR["kunci"]["ed25519_1"]["kunci_publik_spki_base64"]))
    assert isinstance(publik, Ed25519PublicKey)
    publik.verify(bytes.fromhex(k["signature_hex"]), payload)
    for sig, pesan in (
        (k["signature_diubah_1_bita_hex"], payload),
        (k["signature_hex"], bytes.fromhex(k["payload_diubah_1_bita_hex"])),
    ):
        with pytest.raises(InvalidSignature):
            publik.verify(bytes.fromhex(sig), pesan)


@pytest.mark.parametrize("k", VEKTOR["kunci_boleh"], ids=lambda k: k["nama"])
def test_kunci_boleh_memverifikasi_sama_dengan_ts(k):
    e = k["entri"]

    entri = EntriKunci(e["id"], e["kunciPublik"], e["status"], e["dibuatPada"], e["dirotasiPada"], e["dicabutPada"])
    hasil = kunci_boleh_memverifikasi(entri, waktu(k["approvedAt"]))
    assert (hasil.boleh, hasil.alasan) == (k["boleh"], k["alasan"])


@pytest.mark.parametrize("nama", ["aktif", "rotasi", "cabut"])
def test_keyring_dari_ts_lolos_pengurai_python(nama):
    keyring = parse_keyring(json.dumps(VEKTOR["keyring"][nama]))
    assert [e.id for e in keyring.kunci] == [e["id"] for e in VEKTOR["keyring"][nama]["kunci"]]


def kasus_verifikasi(k: dict):
    m = k["masukan"]
    c = m["kandidat"]
    kandidat = KandidatVersi(
        id=c["id"],
        regulation_id=c["regulationId"],
        version_number=c["versionNumber"],
        effective_date=c["effectiveDate"],
        status=c["status"],
        file_sha256=c["fileSha256"],
        file_name=c["fileName"],
        file_size=c["fileSize"],
        integrity_tag=c["integrityTag"],
        signature=None if c["signature_hex"] is None else bytes.fromhex(c["signature_hex"]),
        signing_key_id=c["signingKeyId"],
        approved_by_id=c["approvedById"],
        approved_at=waktu(c["approvedAt"]),
    )
    kunci_db = [
        BarisKunciDb(
            id=b["id"],
            public_key=base64.b64decode(b["public_key_base64"]),
            status=b["status"],
            created_at=waktu(b["created_at"]),
            rotated_at=waktu(b["rotated_at"]),
            revoked_at=waktu(b["revoked_at"]),
        )
        for b in m["kunci_db"]
    ]
    return dict(
        berkas=bytes.fromhex(m["bytes_hex"]),
        kandidat=kandidat,
        kunci_induk=KUNCI_INDUK,
        keyring=parse_keyring(json.dumps(m["keyring"])),
        kunci_db=kunci_db,
    )


@pytest.mark.parametrize("k", VEKTOR["verifikasi"], ids=lambda k: k["nama"])
def test_alasan_tolak_sama_persis_dengan_ts(k):
    hasil = verifikasi_versi(**kasus_verifikasi(k))
    assert (hasil.lolos, hasil.alasan) == (k["harapan"]["lolos"], k["harapan"]["alasan"])
