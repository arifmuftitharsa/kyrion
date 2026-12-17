"""Validator sitasi deterministik (ADR-0001 butir 4): fungsi murni, fail-closed, tanpa regenerasi."""

from __future__ import annotations

from uuid import UUID

from pydantic import BaseModel, ConfigDict

from kyrion_asisten.kontrak import KeluaranModel, RujukanModel

PENOLAKAN_BAKU = "Jawaban tidak dapat diverifikasi terhadap dokumen sumber."
PANJANG_KUTIPAN_MIN = 20  # [ASUMSI]
PANJANG_JAWABAN_MAKS = 2000  # [ASUMSI]
PANJANG_PILIHAN_MAKS = 100  # [ASUMSI]


class PotonganDiambil(BaseModel):
    """Potongan yang benar-benar diambil tool pada giliran itu."""

    model_config = ConfigDict(frozen=True)

    chunk_id: UUID
    version_id: UUID
    teks: str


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
    if k.status != "TOLAK" and k.alasan is not None:
        alasan.append(f"status {k.status} tidak boleh membawa alasan")
    return alasan


def _periksa_teks(k: KeluaranModel) -> list[str]:
    alasan = []
    if not 0 < len(k.jawaban.strip()) <= PANJANG_JAWABAN_MAKS:
        alasan.append(f"jawaban kosong atau lebih dari {PANJANG_JAWABAN_MAKS} karakter")
    if k.status == "TANYA_BALIK":
        for nomor, pilihan in enumerate(k.pilihan, start=1):
            if not pilihan.strip():
                alasan.append(f"pilihan ke-{nomor} kosong")
            elif len(pilihan.strip()) > PANJANG_PILIHAN_MAKS:
                alasan.append(f"pilihan ke-{nomor} lebih dari {PANJANG_PILIHAN_MAKS} karakter")
    return alasan


def _periksa_potongan(r: RujukanModel, diambil: dict[UUID, PotonganDiambil], versi_berlaku_id: UUID) -> list[str]:
    if r.chunk_id is None or r.kutipan is None:
        return ["rujukan potongan wajib memuat chunk_id dan kutipan"]
    potongan = diambil.get(r.chunk_id)
    if potongan is None:
        return [f"chunk_id {r.chunk_id} tidak ada di potongan yang diambil"]
    alasan = []
    if potongan.version_id != versi_berlaku_id:
        alasan.append(f"potongan {r.chunk_id} milik versi lain")
    kutipan = r.kutipan.strip()
    if len(kutipan) < PANJANG_KUTIPAN_MIN:
        alasan.append(f"kutipan untuk potongan {r.chunk_id} kurang dari {PANJANG_KUTIPAN_MIN} karakter")
    if kutipan not in potongan.teks:
        alasan.append(f"kutipan bukan substring persis dari potongan {r.chunk_id}")
    return alasan


def _periksa_rujukan(r: RujukanModel, diambil: dict[UUID, PotonganDiambil], versi_berlaku_id: UUID) -> list[str]:
    alasan = []
    if r.version_id != versi_berlaku_id:
        alasan.append(f"version_id {r.version_id} bukan versi berlaku")
    if r.jenis == "potongan":
        alasan.extend(_periksa_potongan(r, diambil, versi_berlaku_id))
    elif r.chunk_id is not None or r.kutipan is not None:
        alasan.append("rujukan versi tidak boleh memuat chunk_id atau kutipan")
    return alasan


def validasi(
    keluaran: KeluaranModel, potongan_diambil: list[PotonganDiambil], versi_berlaku_id: UUID
) -> HasilValidasi:
    """Kumpulkan semua pelanggaran; pesan memuat id dan jenis pelanggaran, bukan teks potongan."""
    diambil = {p.chunk_id: p for p in potongan_diambil}
    alasan = _periksa_status(keluaran) + _periksa_teks(keluaran)
    for nomor, rujukan in enumerate(keluaran.rujukan, start=1):
        alasan += [f"rujukan {nomor}: {a}" for a in _periksa_rujukan(rujukan, diambil, versi_berlaku_id)]
    return HasilValidasi(lulus=not alasan, alasan=alasan)


def jawaban_tercetak(keluaran: KeluaranModel, hasil: HasilValidasi) -> str:
    """Teks yang boleh dilihat pengguna."""
    return keluaran.jawaban if hasil.lulus else PENOLAKAN_BAKU
