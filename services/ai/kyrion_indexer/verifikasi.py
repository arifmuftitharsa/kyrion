"""Verifikasi versi sebelum diindeks (F-44): sidik berkas (F-30), HMAC (F-31), keyring dan Ed25519 (F-32).

Cermin apps/web/lib/crypto/{mac,verifikasi,keyring,verifikasi-pengesahan}.ts dengan urutan
pemeriksaan `periksaKandidat` di verifikasi-pengesahan.ts, gagal tertutup di setiap langkah. Murni: tanpa DB dan tanpa
jam; berkas kunci hanya dibaca lewat fungsi baca_*. Alasan tolak memakai kode yang sama dengan TS.
"""

from __future__ import annotations

import base64
import binascii
import calendar
import hashlib
import hmac
import json
import os
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import load_der_public_key

from .kanonis import DataVersi, kanonisasi_versi, payload_pengesahan

# Sama dengan MAX_INPUT_BYTES di apps/web/lib/crypto/batas.ts.
MAX_INPUT_BYTES = 10 * 1024 * 1024

INFO_KUNCI_MAC = b"kyrion v0.2 version-mac"
PERNAH_DISAHKAN = ("SAH", "DIGANTIKAN")

_POLA_TAG = re.compile(r"v1\$[0-9a-f]{64}")
_POLA_HEX_KUNCI = re.compile(r"[0-9a-fA-F]{64}")
_ID_KUNCI = re.compile(r"[0-9a-f]{32}")
_ISO = re.compile(r"([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]+)?Z")
_STATUS_KEYRING = ("aktif", "dirotasi", "dicabut")
_STATUS_DB = {"AKTIF": "aktif", "DIROTASI": "dirotasi", "DICABUT": "dicabut"}
_PANJANG_TANDA_TANGAN = 64


# ---- kunci induk, HKDF, HMAC (F-31) ----


class KunciIndukTidakValid(Exception):
    """Pesan hanya dari alasan tetap; isi kunci dan isi berkas tidak pernah masuk ke pesan galat."""

    def __init__(self, alasan: str) -> None:
        super().__init__(f"Kunci induk tidak valid: {alasan}.")


def parse_kunci_induk(teks: str) -> bytes:
    hex_ = teks.strip()
    if not _POLA_HEX_KUNCI.fullmatch(hex_):
        raise KunciIndukTidakValid("harus 64 karakter hex")
    return bytes.fromhex(hex_)


def baca_kunci_induk(lokasi: Path) -> bytes:
    """Di POSIX, berkas yang bisa diakses grup atau pengguna lain ditolak; Windows tidak punya bit izin POSIX."""
    try:
        if os.name != "nt" and lokasi.stat().st_mode & 0o077:
            raise KunciIndukTidakValid("izin berkas terlalu longgar")
        teks = lokasi.read_text(encoding="utf-8")
    except KunciIndukTidakValid:
        raise
    except (OSError, UnicodeDecodeError):
        raise KunciIndukTidakValid("berkas tidak dapat dibaca") from None
    return parse_kunci_induk(teks)


def _hkdf_sha256(ikm: bytes, salt: bytes, info: bytes, panjang: int) -> bytes:
    """RFC 5869. Salt kosong berarti HashLen byte nol."""
    prk = hmac.new(salt or bytes(32), ikm, hashlib.sha256).digest()
    keluaran, blok, urutan = b"", b"", 1
    while len(keluaran) < panjang:
        blok = hmac.new(prk, blok + info + bytes([urutan]), hashlib.sha256).digest()
        keluaran += blok
        urutan += 1
    return keluaran[:panjang]


def turunkan_kunci_mac(kunci_induk: bytes) -> bytes:
    if len(kunci_induk) != 32:
        raise ValueError("Kunci induk harus 32 byte.")
    return _hkdf_sha256(kunci_induk, b"", INFO_KUNCI_MAC, 32)


def buat_tag(kunci_induk: bytes, data: DataVersi) -> str:
    mac = hmac.new(turunkan_kunci_mac(kunci_induk), kanonisasi_versi(data), hashlib.sha256)
    return "v1$" + mac.hexdigest()


# ---- keyring (F-32/F-33, K-10) ----


class KeyringTidakValid(Exception):
    """Pesan hanya dari alasan tetap; isi berkas dan isi kunci tidak pernah masuk ke pesan galat."""

    def __init__(self, alasan: str) -> None:
        super().__init__(f"Keyring tidak valid: {alasan}.")


@dataclass(frozen=True, slots=True)
class EntriKunci:
    id: str
    kunci_publik: str  # SPKI DER base64
    status: str
    dibuat_pada: str
    dirotasi_pada: str | None
    dicabut_pada: str | None


@dataclass(frozen=True, slots=True)
class Keyring:
    kunci: tuple[EntriKunci, ...]


def _ms_dari_iso(teks: str) -> int:
    """Setara Date.parse untuk ISO UTC 'Z': epoch milidetik, pecahan lebih dari 3 digit dipotong."""
    m = _ISO.fullmatch(teks)
    if not m:
        raise ValueError("bukan ISO UTC")
    tahun, bulan, hari, jam, menit, detik = (int(m.group(i)) for i in range(1, 7))
    dasar = datetime(tahun, bulan, hari, jam, menit, detik, tzinfo=UTC)
    return calendar.timegm(dasar.timetuple()) * 1000 + int(((m.group(7) or ".")[1:] + "000")[:3])


def _ms_dari_datetime(waktu: datetime) -> int:
    utc = waktu.astimezone(UTC)
    return calendar.timegm(utc.timetuple()) * 1000 + utc.microsecond // 1000


def _iso_sah(nilai: object) -> bool:
    if not isinstance(nilai, str):
        return False
    try:
        _ms_dari_iso(nilai)
    except ValueError:
        return False
    return True


def _dekode_kunci_publik(base64_teks: str) -> bytes | None:
    """SPKI DER Ed25519 dari base64 ketat (round-trip menolak karakter yang diam-diam dilewati); None bila bukan."""
    try:
        der = base64.b64decode(base64_teks, validate=True)
        if base64.b64encode(der).decode("ascii") != base64_teks:
            return None
        return der if isinstance(load_der_public_key(der), Ed25519PublicKey) else None
    except (ValueError, binascii.Error, TypeError):
        return None


def id_kunci(kunci_publik_der: bytes) -> str:
    return hashlib.sha256(kunci_publik_der).hexdigest()[:32]


_KUNCI_ENTRI = {"id", "kunciPublik", "status", "dibuatPada", "dirotasiPada", "dicabutPada"}


def _daftar_kunci(akar: object) -> list:
    # `is True` diperiksa sendiri karena di Python True == 1.
    if not isinstance(akar, dict) or set(akar) != {"versi", "kunci"} or akar["versi"] is True or akar["versi"] != 1:
        raise KeyringTidakValid("struktur tidak sah di (akar)")
    if not isinstance(akar["kunci"], list):
        raise KeyringTidakValid("struktur tidak sah di kunci")
    return akar["kunci"]


def _bentuk_entri(mentah: object) -> EntriKunci:
    if not isinstance(mentah, dict) or set(mentah) != _KUNCI_ENTRI:
        raise KeyringTidakValid("struktur tidak sah di kunci")
    ok = (
        isinstance(mentah["id"], str)
        and _ID_KUNCI.fullmatch(mentah["id"]) is not None
        and isinstance(mentah["kunciPublik"], str)
        and mentah["kunciPublik"] != ""
        and mentah["status"] in _STATUS_KEYRING
        and _iso_sah(mentah["dibuatPada"])
        and all(mentah[n] is None or _iso_sah(mentah[n]) for n in ("dirotasiPada", "dicabutPada"))
    )
    if not ok:
        raise KeyringTidakValid("struktur tidak sah di kunci")
    return EntriKunci(
        id=mentah["id"],
        kunci_publik=mentah["kunciPublik"],
        status=mentah["status"],
        dibuat_pada=mentah["dibuatPada"],
        dirotasi_pada=mentah["dirotasiPada"],
        dicabut_pada=mentah["dicabutPada"],
    )


def _stempel_sesuai_status(e: EntriKunci) -> bool:
    if e.status == "aktif":
        return e.dirotasi_pada is None and e.dicabut_pada is None
    if e.status == "dirotasi":
        return e.dirotasi_pada is not None
    return e.dicabut_pada is not None


def _periksa_aturan(entri: tuple[EntriKunci, ...]) -> None:
    """Aturan di luar bentuk JSON. Gagal tertutup: galat pertama langsung dilempar."""
    terlihat: set[str] = set()
    for e in entri:
        der = _dekode_kunci_publik(e.kunci_publik)
        if der is None:
            raise KeyringTidakValid("kunciPublik bukan SPKI Ed25519 yang sah")
        if e.id != id_kunci(der):
            raise KeyringTidakValid("id tidak cocok dengan kunciPublik")
        if e.id in terlihat:
            raise KeyringTidakValid("id ganda")
        terlihat.add(e.id)
        if not _stempel_sesuai_status(e):
            raise KeyringTidakValid(f'stempel waktu tidak sesuai status "{e.status}"')
    if sum(e.status == "aktif" for e in entri) > 1:
        raise KeyringTidakValid("lebih dari satu kunci aktif")


def parse_keyring(teks: str) -> Keyring:
    try:
        akar = json.loads(teks)
    except ValueError:
        raise KeyringTidakValid("bukan JSON") from None
    entri = tuple(_bentuk_entri(e) for e in _daftar_kunci(akar))
    _periksa_aturan(entri)
    return Keyring(kunci=entri)


def baca_keyring(lokasi: Path) -> Keyring:
    """Berkas tidak ada atau rusak adalah galat, tidak pernah dianggap keyring kosong."""
    try:
        teks = lokasi.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        raise KeyringTidakValid("berkas tidak dapat dibaca") from None
    return parse_keyring(teks)


def cari_kunci(keyring: Keyring, id_: str) -> EntriKunci | None:
    return next((e for e in keyring.kunci if e.id == id_), None)


@dataclass(frozen=True, slots=True)
class HasilKunci:
    boleh: bool
    alasan: str | None = None  # "dicabut" | "dirotasi-sebelum-penandatanganan" | "sebelum-dibuat"


def kunci_boleh_memverifikasi(entri: EntriKunci, approved_at: datetime) -> HasilKunci:
    """Dicabut selalu ditolak; dirotasi hanya sampai dirotasiPada (inklusif); semua status menolak sebelum dibuat."""
    if entri.status == "dicabut":
        return HasilKunci(False, "dicabut")
    waktu = _ms_dari_datetime(approved_at)
    if waktu < _ms_dari_iso(entri.dibuat_pada):
        return HasilKunci(False, "sebelum-dibuat")
    if entri.status == "dirotasi" and entri.dirotasi_pada is not None and waktu > _ms_dari_iso(entri.dirotasi_pada):
        return HasilKunci(False, "dirotasi-sebelum-penandatanganan")
    return HasilKunci(True)


# ---- verifikasi versi ----


@dataclass(frozen=True, slots=True)
class KandidatVersi:
    id: str
    regulation_id: str
    version_number: str
    effective_date: str  # "YYYY-MM-DD"
    status: str
    file_sha256: str | None
    file_name: str | None
    file_size: int | None
    integrity_tag: str | None
    signature: bytes | None
    signing_key_id: str | None
    approved_by_id: str | None
    approved_at: datetime | None


@dataclass(frozen=True, slots=True)
class BarisKunciDb:
    id: str
    public_key: bytes
    status: str  # AKTIF | DIROTASI | DICABUT
    created_at: datetime
    rotated_at: datetime | None
    revoked_at: datetime | None


@dataclass(frozen=True, slots=True)
class HasilVerifikasi:
    lolos: bool
    alasan: str | None = None


def data_terlindung(k: KandidatVersi) -> DataVersi | None:
    """None bila versi belum punya berkas lengkap (sengaja `is None`: file_size 0 adalah nilai sah)."""
    if k.file_sha256 is None or k.file_name is None or k.file_size is None:
        return None
    return DataVersi(k.id, k.regulation_id, k.version_number, k.effective_date, k.file_sha256, k.file_name, k.file_size)


def _integritas_lolos(kunci_induk: bytes, k: KandidatVersi, berkas: bytes) -> bool:
    try:
        data = data_terlindung(k)
        if data is None or k.integrity_tag is None or not _POLA_TAG.fullmatch(k.integrity_tag):
            return False
        if len(berkas) > MAX_INPUT_BYTES:
            return False
        if not hmac.compare_digest(hashlib.sha256(berkas).hexdigest().encode(), data.file_sha256.encode()):
            return False
        return hmac.compare_digest(buat_tag(kunci_induk, data).encode(), k.integrity_tag.encode())
    except ValueError:  # DataTidakSah, kunci induk salah panjang
        return False


def _status_sinkron(entri: EntriKunci, baris: BarisKunciDb | None) -> bool:
    if baris is None or baris.status not in _STATUS_DB:
        return False

    def sama(db: datetime | None, iso: str | None) -> bool:
        if db is None or iso is None:
            return db is None and iso is None
        return _ms_dari_datetime(db) == _ms_dari_iso(iso)

    try:
        return (
            baris.public_key == base64.b64decode(entri.kunci_publik)
            and _STATUS_DB[baris.status] == entri.status
            and sama(baris.created_at, entri.dibuat_pada)
            and sama(baris.rotated_at, entri.dirotasi_pada)
            and sama(baris.revoked_at, entri.dicabut_pada)
        )
    except (ValueError, binascii.Error):
        return False


def _tanda_tangan_valid(
    k: KandidatVersi,
    entri: EntriKunci,
    signature: bytes,
    signing_key_id: str,
    approved_by_id: str,
    approved_at: datetime,
) -> bool:
    try:
        data = data_terlindung(k)
        if data is None or len(signature) != _PANJANG_TANDA_TANGAN:
            return False
        payload = payload_pengesahan(data, approved_by_id, approved_at, signing_key_id)
        kunci = load_der_public_key(base64.b64decode(entri.kunci_publik))
        if not isinstance(kunci, Ed25519PublicKey):
            return False
        kunci.verify(signature, payload)
        return True
    except Exception:  # noqa: BLE001 - gagal tertutup: galat apa pun berarti tidak valid
        return False


def verifikasi_versi(
    *, berkas: bytes, kandidat: KandidatVersi, kunci_induk: bytes, keyring: Keyring, kunci_db: list[BarisKunciDb]
) -> HasilVerifikasi:
    """Urutan sama dengan `periksaKandidat` di verifikasi-pengesahan.ts; yang pertama gagal menentukan alasan."""

    def tolak(alasan: str) -> HasilVerifikasi:
        return HasilVerifikasi(False, alasan)

    if kandidat.status not in PERNAH_DISAHKAN:
        return tolak("status-tidak-sah")  # khusus indexer; versi DRAF/DIBATALKAN tidak pernah diindeks
    if not _integritas_lolos(kunci_induk, kandidat, berkas):
        return tolak("integritas-gagal")

    signature, key_id, by_id, at = (
        kandidat.signature,
        kandidat.signing_key_id,
        kandidat.approved_by_id,
        kandidat.approved_at,
    )
    if not signature or not key_id or not by_id or not at:
        return tolak("tanpa-tanda-tangan")

    entri = cari_kunci(keyring, key_id)
    if entri is None or not _status_sinkron(entri, next((b for b in kunci_db if b.id == key_id), None)):
        return tolak("kunci-tidak-sinkron")

    boleh = kunci_boleh_memverifikasi(entri, at)
    if not boleh.boleh:
        return tolak(f"kunci-{boleh.alasan}")

    if not _tanda_tangan_valid(kandidat, entri, signature, key_id, by_id, at):
        return tolak("tanda-tangan-tidak-valid")
    return HasilVerifikasi(True)
