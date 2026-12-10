"""Dua tool Kyrion tiruan (data sintetis). Fungsi murni bertipe, netral framework."""
from datetime import date

from pydantic import BaseModel

STATUS_TIDAK_ADA = "TIDAK_ADA"


class VersiBerlaku(BaseModel):
    regulation_slug: str
    version_id: str | None
    version_number: int | None
    effective_date: str | None
    status: str


class Potongan(BaseModel):
    chunk_id: str
    version_id: str
    pasal: str
    teks: str


_VERSI = [
    VersiBerlaku(regulation_slug="peraturan-akademik", version_id="peraturan-akademik-2024",
                 version_number=1, effective_date="2024-08-01", status="DIGANTIKAN"),
    VersiBerlaku(regulation_slug="peraturan-akademik", version_id="peraturan-akademik-2025",
                 version_number=2, effective_date="2025-08-01", status="SAH"),
]

_POTONGAN = [
    Potongan(chunk_id="c1", version_id="peraturan-akademik-2024", pasal="Pasal 10",
             teks="DATA SINTETIS — Beban studi maksimal per semester adalah 24 SKS."),
    Potongan(chunk_id="c2", version_id="peraturan-akademik-2024", pasal="Pasal 11",
             teks="DATA SINTETIS — Mahasiswa wajib hadir minimal 75 persen untuk mengikuti ujian."),
    Potongan(chunk_id="c3", version_id="peraturan-akademik-2025", pasal="Pasal 10",
             teks="DATA SINTETIS — Beban studi maksimal per semester adalah 22 SKS."),
    Potongan(chunk_id="c4", version_id="peraturan-akademik-2025", pasal="Pasal 11",
             teks="DATA SINTETIS — Mahasiswa wajib hadir minimal 80 persen untuk mengikuti ujian."),
]


def kyrion_get_effective_version(regulation_slug: str, as_of: str) -> VersiBerlaku:
    """Versi regulasi yang berlaku pada tanggal as_of (format YYYY-MM-DD).

    Aturan: versi dengan tanggal berlaku terbaru yang <= as_of. Bila tidak ada, status TIDAK_ADA.
    """
    tanggal = date.fromisoformat(as_of)
    kandidat = [
        v for v in _VERSI
        if v.regulation_slug == regulation_slug and date.fromisoformat(v.effective_date) <= tanggal
    ]
    if not kandidat:
        return VersiBerlaku(regulation_slug=regulation_slug, version_id=None, version_number=None,
                            effective_date=None, status=STATUS_TIDAK_ADA)
    return max(kandidat, key=lambda v: v.effective_date)


def kyrion_search_chunks(query: str, version_id: str, k: int = 3) -> list[Potongan]:
    """Cari potongan teks pada satu versi regulasi; hanya potongan ber-version_id sama yang kembali."""
    kata = query.lower().split()
    dalam_versi = [p for p in _POTONGAN if p.version_id == version_id]
    # Peringkat sederhana: jumlah kata query yang muncul di teks. sorted() stabil, urutan data terjaga.
    peringkat = sorted(dalam_versi, key=lambda p: -sum(w in p.teks.lower() for w in kata))
    return peringkat[:k]
