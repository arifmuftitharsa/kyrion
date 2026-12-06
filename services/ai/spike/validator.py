"""Validator sitasi deterministik (fungsi murni, tanpa ADK). Fail-closed bila tidak lulus."""
from pydantic import BaseModel

from kontrak import JawabanAkhir
from tools import Potongan, VersiBerlaku

PENOLAKAN_BAKU = "Jawaban tidak dapat diverifikasi terhadap dokumen sumber."


class HasilValidasi(BaseModel):
    lulus: bool
    alasan: list[str]


def validasi(
    jawaban: JawabanAkhir, potongan_diambil: list[Potongan], versi_berlaku: VersiBerlaku
) -> HasilValidasi:
    alasan: list[str] = []
    if jawaban.status == "jawaban" and not jawaban.sitasi:
        alasan.append("status 'jawaban' wajib punya minimal satu sitasi")
    if jawaban.status != "jawaban" and jawaban.sitasi:
        alasan.append(f"status '{jawaban.status}' tidak boleh membawa sitasi")

    potongan_per_id = {p.chunk_id: p for p in potongan_diambil}
    for s in jawaban.sitasi:
        asli = potongan_per_id.get(s.chunk_id)
        if asli is None:
            alasan.append(f"chunk_id '{s.chunk_id}' tidak ada di potongan yang diambil")
        else:
            if s.kutipan not in asli.teks:
                alasan.append(f"kutipan bukan substring persis dari teks chunk '{s.chunk_id}'")
            if s.pasal != asli.pasal:
                alasan.append(
                    f"pasal chunk '{s.chunk_id}': model menulis '{s.pasal}', sebenarnya '{asli.pasal}'"
                )
        if s.version_id != versi_berlaku.version_id:
            alasan.append(
                f"version_id '{s.version_id}' berbeda dari versi berlaku '{versi_berlaku.version_id}'"
            )
    return HasilValidasi(lulus=not alasan, alasan=alasan)


def jawaban_tercetak(jawaban: JawabanAkhir, hasil: HasilValidasi) -> str:
    """Teks yang boleh dilihat pengguna: jawaban asli bila lulus, penolakan baku bila tidak."""
    return jawaban.jawaban if hasil.lulus else PENOLAKAN_BAKU
