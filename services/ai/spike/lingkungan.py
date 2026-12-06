"""Baca variabel lingkungan wajib; berhenti dengan pesan jelas (tanpa traceback) bila kosong."""
import os
import sys


def wajib(nama: str, petunjuk: str = "") -> str:
    nilai = os.environ.get(nama, "").strip()
    if not nilai:
        print(f"{nama} belum diisi{'. ' + petunjuk if petunjuk else ''}", file=sys.stderr)
        sys.exit(1)
    return nilai
