"""Pengenal sapaan dan basa-basi (F-42). Fungsi murni.

Hanya cocok bila SELURUH pertanyaan berupa sapaan, jadi "Halo, berapa SKS maksimal?" tetap diteruskan. Dikenali kode,
bukan lewat instruksi agen, karena aturan di instruksi membuat model ikut menolak "DO" dan "UAS" (ADR-0001).
"""

from __future__ import annotations

import re

# Daftar pendek dari uji coba pengguna, sengaja tidak lengkap. Yang luput ditangani ambang jarak, model, lalu validator.
_INTI = (
    r"hai|halo|hallo|hello|hi|permisi|tes|test",
    r"selamat (?:pagi|siang|sore|malam)",
    r"assala\w*(?: \w*alaikum\w*)?(?: (?:wr|wb|warahmatullahi|wabarakatuh))*",
    r"terima ?kasih|makasih",
    r"kamu siapa|siapa kamu",
)
_SAPAAN = re.compile(rf"(?:{'|'.join(_INTI)})(?: (?:kak|min|admin|kyrion|ya|banyak))*", re.IGNORECASE)


def adalah_sapaan(pertanyaan: str) -> bool:
    kata = re.sub(r"[^\w\s]", " ", pertanyaan).split()
    return _SAPAAN.fullmatch(" ".join(kata)) is not None
