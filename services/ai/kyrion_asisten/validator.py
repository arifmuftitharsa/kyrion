"""Validator sitasi deterministik (ADR-0001 butir 4): fungsi murni, fail-closed, tanpa regenerasi."""

from __future__ import annotations

import re
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from kyrion_asisten.kontrak import AlasanTolak, KeluaranModel, RujukanModel

CONTOH_PERTANYAAN = '"Apa syarat cuti akademik?"'
PENOLAKAN_BAKU = (
    "Jawabannya tidak ditampilkan karena tidak bisa dipastikan dari dokumen sumber. "
    f"Coba tulis pertanyaan yang lebih lengkap, misalnya {CONTOH_PERTANYAAN}"
)
PANJANG_KUTIPAN_MIN = 20  # [ASUMSI]
PANJANG_JAWABAN_MAKS = 2000  # [ASUMSI]
PANJANG_PILIHAN_MAKS = 100  # [ASUMSI]
PANJANG_TANYA_BALIK_MAKS = 300  # [ASUMSI]

# Pengganti bila teks tanya balik dari model kosong atau terlalu panjang; pilihannya tetap dari model.
TEKS_TANYA_BALIK = "Pertanyaan ini bisa berarti beberapa hal. Mana yang dimaksud?"

# Teks TOLAK selalu dari server: teks model bisa membawa injeksi dari dokumen atau pertanyaan.
TEKS_TOLAK: dict[AlasanTolak, str] = {
    "di_luar_cakupan": f"Kyrion hanya menjawab pertanyaan tentang isi regulasi kampus, misalnya {CONTOH_PERTANYAAN}",
    "tidak_ada_konteks": (
        "Tidak ada ketentuan yang cocok di dokumen yang tersedia. "
        f"Kyrion menjawab pertanyaan tentang isi regulasi kampus, misalnya {CONTOH_PERTANYAAN}"
    ),
    "versi_tidak_tersedia": (
        "Versi regulasi yang ditanyakan tidak tersedia untuk asisten. "
        "Asisten hanya membaca versi yang berlaku pada satu tanggal, jadi tidak bisa membandingkan dua versi."
    ),
    "tidak_terverifikasi": PENOLAKAN_BAKU,
    "batas_langkah": "Pertanyaan ini belum bisa dijawab dalam satu giliran. Coba persempit pertanyaannya.",
    "diblokir_model": "Pertanyaan ini tidak dapat diproses.",
    "tanggal_tidak_sah": (
        "Tanggal pada pertanyaan tidak valid. Tulis tanggal lengkap yang benar, misalnya 1 Maret 2026."
    ),
}

# shortcut: rentang "Pasal 12-14" hanya memeriksa ujungnya (12 dan 14); angka tengah (13) tidak diverifikasi karena
# potongan memuat satu pasal dan rentang huruf ("12A-12C") tak bisa diekspansi. "Pasal 12 dan 2 SKS" salah menangkap "2"
# (salah tolak, fail-closed). Perluas bila evaluasi menemukan rentang yang lolos tanpa dasar.
_NOMOR = r"\d+(?:[a-z]\b)?"
_PEMISAH = r"(?:,\s*dan|,|dan|-|\u2013|s\.d\.|sampai(?:\s+dengan)?)"
_PASAL = re.compile(rf"\bpasal\s*{_NOMOR}(?:\s*{_PEMISAH}\s*(?:pasal\s*)?{_NOMOR})*")
_NOMOR_SAJA = re.compile(_NOMOR)
_FORMAT_TERLARANG = re.compile(r"https?://|www\.|!\[|\]\(|<[^\W\d_]|</", re.IGNORECASE)


class PotonganDiambil(BaseModel):
    """Potongan yang benar-benar diambil tool pada giliran itu."""

    model_config = ConfigDict(frozen=True)

    chunk_id: UUID
    version_id: UUID
    teks: str
    heading: str | None = None


class HasilValidasi(BaseModel):
    lulus: bool
    alasan: list[str]


def _periksa_status(k: KeluaranModel) -> list[str]:
    alasan = []
    if k.status == "JAWABAN" and not k.rujukan:
        alasan.append("status JAWABAN wajib punya minimal satu rujukan")
    if k.status != "JAWABAN" and k.rujukan:
        alasan.append(f"status {k.status} tidak boleh membawa rujukan")
    if k.status == "TANYA_BALIK" and not 2 <= len(k.pilihan) <= 4:
        alasan.append("status TANYA_BALIK wajib punya 2 sampai 4 pilihan")
    if k.status != "TANYA_BALIK" and k.pilihan:
        alasan.append(f"status {k.status} tidak boleh membawa pilihan")
    if k.status == "TOLAK" and k.alasan is None:
        alasan.append("status TOLAK wajib punya alasan")
    if k.status == "JAWABAN" and k.alasan is not None:  # pada TANYA_BALIK diabaikan: tidak pernah ditampilkan
        alasan.append("status JAWABAN tidak boleh membawa alasan")
    return alasan


def _panjang_sah(teks: str, maks: int) -> bool:
    return 0 < len(teks.strip()) <= maks


def _periksa_teks(k: KeluaranModel) -> list[str]:
    """Teks TOLAK dan TANYA_BALIK tidak diperiksa di sini: `jawaban_tercetak` punya teks server untuk keduanya."""
    alasan = []
    if k.status == "JAWABAN" and not _panjang_sah(k.jawaban, PANJANG_JAWABAN_MAKS):
        alasan.append(f"jawaban kosong atau lebih dari {PANJANG_JAWABAN_MAKS} karakter")
    if k.status == "TANYA_BALIK":
        for nomor, pilihan in enumerate(k.pilihan, start=1):
            if not pilihan.strip():
                alasan.append(f"pilihan ke-{nomor} kosong")
            elif len(pilihan.strip()) > PANJANG_PILIHAN_MAKS:
                alasan.append(f"pilihan ke-{nomor} lebih dari {PANJANG_PILIHAN_MAKS} karakter")
    return alasan


def _periksa_format(k: KeluaranModel) -> list[str]:
    """Teks model yang ditampilkan tidak boleh memuat URL, tautan atau gambar markdown, dan tag HTML."""
    if k.status == "TOLAK":
        return []
    bagian = [("jawaban", k.jawaban)] + [(f"pilihan ke-{n}", p) for n, p in enumerate(k.pilihan, start=1)]
    return [f"{nama} memuat URL, tautan markdown, atau tag HTML" for nama, t in bagian if _FORMAT_TERLARANG.search(t)]


def _nomor_pasal(teks: str) -> set[str]:
    return {n for deret in _PASAL.finditer(" ".join(teks.split()).lower()) for n in _NOMOR_SAJA.findall(deret[0])}


def _periksa_pasal(k: KeluaranModel, diambil: dict[UUID, PotonganDiambil]) -> list[str]:
    """Setiap "Pasal <angka>" di jawaban harus ada di potongan yang dirujuk, bukan sekadar diambil."""
    if k.status != "JAWABAN":
        return []
    dirujuk = [diambil[r.chunk_id] for r in k.rujukan if r.jenis == "potongan" and r.chunk_id in diambil]
    sumber = set().union(*(_nomor_pasal(f"{p.heading or ''}\n{p.teks}") for p in dirujuk))
    return [f"Pasal {n} tidak ada di potongan yang dirujuk" for n in sorted(_nomor_pasal(k.jawaban) - sumber)]


def kutipan_asli(kutipan: str, teks: str) -> str | None:
    """Bagian `teks` yang sama dengan `kutipan` bila jumlah spasi dan letak pergantian baris diabaikan, atau None.

    Baris PDF terpotong di tengah kalimat dan model sering menulisnya menyambung. Kata, angka, tanda baca, dan
    urutannya tetap harus sama persis."""
    cocok = re.search(r"\s+".join(map(re.escape, kutipan.split())), teks)
    return cocok[0] if cocok else None


def _periksa_potongan(
    r: RujukanModel, diambil: dict[UUID, PotonganDiambil], versi_berlaku_ids: frozenset[UUID]
) -> list[str]:
    if r.chunk_id is None or r.kutipan is None:
        return ["rujukan potongan wajib memuat chunk_id dan kutipan"]
    potongan = diambil.get(r.chunk_id)
    if potongan is None:
        return [f"chunk_id {r.chunk_id} tidak ada di potongan yang diambil"]
    alasan = []
    if potongan.version_id not in versi_berlaku_ids:
        alasan.append(f"potongan {r.chunk_id} milik versi lain")
    # Tanpa ini sitasi bisa diperkaya dengan nama regulasi yang bukan asal potongan.
    if potongan.version_id != r.version_id:
        alasan.append(f"version_id rujukan bukan versi asal potongan {r.chunk_id}")
    if len(" ".join(r.kutipan.split())) < PANJANG_KUTIPAN_MIN:
        alasan.append(f"kutipan untuk potongan {r.chunk_id} kurang dari {PANJANG_KUTIPAN_MIN} karakter")
    if kutipan_asli(r.kutipan, potongan.teks) is None:
        alasan.append(f"kutipan bukan substring persis dari potongan {r.chunk_id}")
    return alasan


def _periksa_rujukan(
    r: RujukanModel, diambil: dict[UUID, PotonganDiambil], versi_berlaku_ids: frozenset[UUID]
) -> list[str]:
    alasan = []
    if r.version_id not in versi_berlaku_ids:
        alasan.append(f"version_id {r.version_id} bukan versi berlaku")
    if r.jenis == "potongan":
        alasan.extend(_periksa_potongan(r, diambil, versi_berlaku_ids))
    elif r.chunk_id is not None or r.kutipan is not None:
        alasan.append("rujukan versi tidak boleh memuat chunk_id atau kutipan")
    return alasan


def hanya_versi(k: KeluaranModel) -> bool:
    return k.status == "JAWABAN" and bool(k.rujukan) and all(r.jenis == "versi" for r in k.rujukan)


def validasi(
    keluaran: KeluaranModel,
    potongan_diambil: list[PotonganDiambil],
    versi_berlaku_ids: frozenset[UUID],
    boleh_sitasi_versi: bool = False,
) -> HasilValidasi:
    """Kumpulkan semua pelanggaran; pesan memuat id dan jenis pelanggaran, bukan teks potongan."""
    diambil = {p.chunk_id: p for p in potongan_diambil}
    alasan = _periksa_status(keluaran) + _periksa_teks(keluaran)
    alasan += _periksa_format(keluaran) + _periksa_pasal(keluaran, diambil)
    if hanya_versi(keluaran) and not boleh_sitasi_versi:
        alasan.append("status JAWABAN wajib punya minimal satu rujukan potongan")
    for nomor, rujukan in enumerate(keluaran.rujukan, start=1):
        alasan += [f"rujukan {nomor}: {a}" for a in _periksa_rujukan(rujukan, diambil, versi_berlaku_ids)]
    return HasilValidasi(lulus=not alasan, alasan=alasan)


def jawaban_tercetak(keluaran: KeluaranModel, hasil: HasilValidasi) -> str:
    """Teks yang boleh dilihat pengguna; TOLAK tidak pernah memakai teks model."""
    if not hasil.lulus:
        return PENOLAKAN_BAKU
    if keluaran.status == "TOLAK":
        return TEKS_TOLAK[keluaran.alasan]
    if keluaran.status == "TANYA_BALIK" and not _panjang_sah(keluaran.jawaban, PANJANG_TANYA_BALIK_MAKS):
        return TEKS_TANYA_BALIK
    return keluaran.jawaban
