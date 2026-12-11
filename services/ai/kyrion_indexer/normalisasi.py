"""Normalisasi teks hasil ekstraksi dan hash potongan.

`content` yang disimpan harus sudah dinormalisasi SEBELUM di-hash: CHECK di DB
(`document_chunks_chunk_hash_check`) menghitung SHA-256 atas byte UTF-8 `content` apa adanya.
NFC (bukan NFKC) dipilih agar ligatur dan superskrip sumber tetap, sejalan `bagian()` di kanonis.py.
"""

from __future__ import annotations

import hashlib
import re
import unicodedata

_SURROGATE = re.compile("[\ud800-\udfff]")
# C0 selain LF (tab sudah jadi spasi) dan DEL; NUL tidak bisa disimpan di kolom text PostgreSQL.
_KONTROL = re.compile("[\x00-\x09\x0b-\x1f\x7f]")
_SPASI_BERURUT = re.compile(" {2,}")


def normalisasi(teks: str) -> str:
    """CRLF/CR jadi LF; tab dan NBSP jadi spasi; kontrol dan surrogate yatim dibuang; spasi dirapatkan,
    ujung baris dipangkas; lalu NFC. Idempoten."""
    teks = teks.replace("\r\n", "\n").replace("\r", "\n").replace("\t", " ").replace(" ", " ")
    teks = _SURROGATE.sub("", _KONTROL.sub("", teks))
    baris = (_SPASI_BERURUT.sub(" ", b).strip() for b in teks.split("\n"))
    return unicodedata.normalize("NFC", "\n".join(baris))


def chunk_hash(content: str) -> str:
    """SHA-256 hex atas byte UTF-8 content; definisi yang sama dengan CHECK di DB."""
    return hashlib.sha256(content.encode("utf-8")).hexdigest()
