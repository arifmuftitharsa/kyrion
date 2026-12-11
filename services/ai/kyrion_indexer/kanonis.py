"""Bentuk byte kanonis yang ditandatangani Kyrion; cermin apps/web/lib/crypto/kanonis.ts dan
payload-pengesahan.ts. Kebenarannya dijaga vektor tests/vektor/pengesahan-v1.json (dibuat dari kode TS).

Hanya mengubah data menjadi byte; tidak ada kunci dan tidak ada kriptografi di sini.
"""

from __future__ import annotations

import re
import struct
import unicodedata
from dataclasses import dataclass
from datetime import UTC, date, datetime

LABEL_KANONIS = "kyrion:version:v1"
LABEL_PENGESAHAN = "kyrion/pengesahan-versi/v1"

# ASCII eksplisit dan fullmatch: \d Python mencocokkan digit Unicode dan $ menerima newline akhir.
_UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
_SHA256_HEX = re.compile(r"[0-9a-f]{64}")
_TANGGAL = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
_ID_KUNCI = re.compile(r"[0-9a-f]{32}")
_MAKS_AMAN = 2**53 - 1  # Number.MAX_SAFE_INTEGER di sisi TS


class DataTidakSah(ValueError):
    """Pesan hanya menyebut nama field, tidak pernah nilainya."""

    def __init__(self, field: str) -> None:
        super().__init__(f"Field tidak sah: {field}")
        self.field = field


@dataclass(frozen=True, slots=True)
class DataVersi:
    """Tujuh field versi yang dilindungi (F-31). Status dan updated_at sengaja tidak ada."""

    id: str
    regulation_id: str
    version_number: str
    effective_date: str  # "YYYY-MM-DD"
    file_sha256: str
    file_name: str
    file_size: int


def _wajib(sah: bool, field: str) -> None:
    if not sah:
        raise DataTidakSah(field)


def _tanggal_sah(teks: str) -> bool:
    if not _TANGGAL.fullmatch(teks):
        return False
    try:
        return date.fromisoformat(teks).isoformat() == teks
    except ValueError:
        return False


def bagian(teks: str) -> bytes:
    """Panjang 4 byte big-endian lalu isi UTF-8 NFC. Surrogate yatim ditolak (UnicodeEncodeError)."""
    isi = unicodedata.normalize("NFC", teks).encode("utf-8")
    return struct.pack(">I", len(isi)) + isi


def _utf8_sah(teks: str) -> bool:
    try:
        teks.encode("utf-8")
    except UnicodeEncodeError:
        return False
    return True


def kanonisasi_versi(data: DataVersi) -> bytes:
    """Label lalu tujuh field berurutan tetap. Melempar DataTidakSah bila ada field tidak sah."""
    _wajib(_UUID.fullmatch(data.id) is not None, "id")
    _wajib(_UUID.fullmatch(data.regulation_id) is not None, "regulationId")
    _wajib(_utf8_sah(data.version_number), "versionNumber")
    _wajib(_tanggal_sah(data.effective_date), "effectiveDate")
    _wajib(_SHA256_HEX.fullmatch(data.file_sha256) is not None, "fileSha256")
    _wajib(_utf8_sah(data.file_name), "fileName")
    _wajib(
        isinstance(data.file_size, int) and not isinstance(data.file_size, bool) and 0 <= data.file_size <= _MAKS_AMAN,
        "fileSize",
    )
    urutan = [
        LABEL_KANONIS,
        data.id,
        data.regulation_id,
        data.version_number,
        data.effective_date,
        data.file_sha256,
        data.file_name,
        str(data.file_size),
    ]
    return b"".join(bagian(teks) for teks in urutan)


def iso_milidetik(waktu: datetime) -> str:
    """Setara Date.prototype.toISOString: UTC, tepat tiga digit milidetik (mikrodetik dipotong)."""
    utc = waktu.astimezone(UTC)
    return f"{utc:%Y-%m-%dT%H:%M:%S}.{utc.microsecond // 1000:03d}Z"


def payload_pengesahan(data: DataVersi, approved_by_id: str, approved_at: datetime, signing_key_id: str) -> bytes:
    """Byte yang ditandatangani saat pengesahan (F-32): domain, kanonis versi, SAH, pengesah, waktu, ID kunci."""
    _wajib(_UUID.fullmatch(approved_by_id) is not None, "approvedById")
    _wajib(isinstance(approved_at, datetime) and approved_at.tzinfo is not None, "approvedAt")
    _wajib(_ID_KUNCI.fullmatch(signing_key_id) is not None, "signingKeyId")
    return (
        bagian(LABEL_PENGESAHAN)
        + kanonisasi_versi(data)
        + bagian("SAH")
        + bagian(approved_by_id)
        + bagian(iso_milidetik(approved_at))
        + bagian(signing_key_id)
    )
