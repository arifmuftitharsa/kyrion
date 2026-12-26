"""Satu permintaan tanya: router, agen, validator, lalu pengisian sitasi menjadi ResponsTanya (F-40).

Log: satu baris per permintaan, tanpa pertanyaan, riwayat, pilihan, isi potongan, kutipan, atau teks jawaban.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Protocol

from pydantic import ValidationError

from kyrion_asisten.agen import HasilAgen
from kyrion_asisten.kontrak import AlasanTolak, KeluaranModel, Meta, PermintaanTanya, ResponsTanya, RujukanModel, Sitasi
from kyrion_asisten.router import HasilRouter, Lanjut
from kyrion_asisten.tanggal import format_tanggal
from kyrion_asisten.validator import TEKS_TOLAK, PotonganDiambil, hanya_versi, jawaban_tercetak, kutipan_asli, validasi
from kyrion_indexer.log import MAKS_PANJANG_KHUSUS, catat, ringkas_galat

NAMA_LOGGER = "kyrion_asisten"
MODEL_TANPA_MODEL = "tanpa_model"

_ALASAN_KEJADIAN: dict[str, AlasanTolak] = {
    "batas_langkah": "batas_langkah",
    "diblokir_model": "diblokir_model",
    "json_tidak_valid": "tidak_terverifikasi",
}


class Perute(Protocol):
    async def rute(self, permintaan: PermintaanTanya) -> HasilRouter: ...


class Penjawab(Protocol):
    async def jalankan(self, permintaan: PermintaanTanya, rute: HasilRouter) -> HasilAgen: ...


def _tolak(alasan: AlasanTolak) -> dict:
    return {"status": "TOLAK", "jawaban": TEKS_TOLAK[alasan], "pilihan": [], "sitasi": [], "alasan": alasan}


def _sitasi(rujukan: RujukanModel, lanjut: Lanjut, hasil: HasilAgen) -> Sitasi:
    """Nama regulasi, nomor versi, heading, dan halaman dari data server, bukan dari model."""
    versi = next(v for v in lanjut.versi_berlaku if v.version_id == rujukan.version_id)
    dasar = {
        "jenis": rujukan.jenis,
        "version_id": versi.version_id,
        "regulasi": versi.nama_regulasi,
        "versi": versi.version_number,
    }
    if rujukan.jenis == "versi":
        return Sitasi(**dasar)
    p = next(p for p in hasil.potongan_diambil if p.chunk_id == rujukan.chunk_id)
    return Sitasi(
        **dasar,
        chunk_id=p.chunk_id,
        heading=p.heading,
        page_start=p.page_start,
        page_end=p.page_end,
        kutipan=kutipan_asli(rujukan.kutipan, p.teks),
    )


def _teks_versi(keluaran: KeluaranModel, lanjut: Lanjut) -> str:
    """Jawaban versi-saja disusun server dari data versi berlaku; teks model dibuang."""
    unik = dict.fromkeys(r.version_id for r in keluaran.rujukan)
    versi = [v for i in unik for v in lanjut.versi_berlaku if v.version_id == i]
    return " ".join(
        f"Versi yang berlaku: {v.nama_regulasi} versi {v.version_number}, berlaku sejak "
        f"{format_tanggal(v.effective_date)}."
        for v in versi
    )


def _dari_keluaran(keluaran: KeluaranModel, lanjut: Lanjut, hasil: HasilAgen, catatan: dict) -> dict:
    diambil = [
        PotonganDiambil(chunk_id=p.chunk_id, version_id=p.version_id, teks=p.teks, heading=p.heading)
        for p in hasil.potongan_diambil
    ]
    periksa = validasi(keluaran, diambil, lanjut.versi_berlaku_ids, lanjut.boleh_sitasi_versi)
    if not periksa.lulus:
        catatan["alasan_validator"] = "; ".join(periksa.alasan)[: MAKS_PANJANG_KHUSUS["alasan_validator"]]
        return _tolak("tidak_terverifikasi")
    return {
        "status": keluaran.status,
        "jawaban": _teks_versi(keluaran, lanjut) if hanya_versi(keluaran) else jawaban_tercetak(keluaran, periksa),
        "pilihan": keluaran.pilihan,
        "alasan": keluaran.alasan if keluaran.status == "TOLAK" else None,
        "sitasi": [_sitasi(r, lanjut, hasil) for r in keluaran.rujukan],
    }


class LayananTanya:
    def __init__(self, router: Perute, agen: Penjawab, jam: Callable[[], float], logger: logging.Logger | None = None):
        """`jam` mengembalikan detik monotonik."""
        self._router = router
        self._agen = agen
        self._jam = jam
        self._logger = logger or logging.getLogger(NAMA_LOGGER)

    async def jawab(self, p: PermintaanTanya) -> ResponsTanya:
        """GalatKuota dan GalatLayananSibuk diteruskan untuk dipetakan lapisan endpoint."""
        mulai = self._jam()
        catatan: dict = {"permintaan_id": str(p.permintaan_id), "jumlah_potongan": 0, "panggilan_model": 0}
        try:
            respons = await self._susun(p, mulai, catatan)
        except Exception as galat:
            self._catat(catatan, mulai, tingkat=logging.ERROR, **ringkas_galat(galat))
            raise
        catatan |= {"status": respons.status, "alasan": respons.alasan}
        self._catat(catatan, mulai, tingkat=logging.ERROR if "galat" in catatan else logging.INFO)
        return respons

    async def _susun(self, p: PermintaanTanya, mulai: float, catatan: dict) -> ResponsTanya:
        rute = await self._router.rute(p)
        model, hasil = MODEL_TANPA_MODEL, None
        if rute.langsung is None:
            hasil = await self._agen.jalankan(p, rute)
            model = hasil.model_dipakai
            catatan |= {
                "kejadian": hasil.kejadian,
                "jumlah_langkah_tool": hasil.jumlah_langkah_tool,
                "panggilan_model": hasil.jumlah_panggilan_model,
                "jumlah_potongan": len(hasil.potongan_diambil),
            }
        sumber = rute.langsung or rute.lanjut

        def bangun(isi: dict) -> ResponsTanya:
            meta = Meta(
                model=model, panggilan_model=catatan["panggilan_model"], durasi_ms=self._durasi_ms(mulai, catatan)
            )
            return ResponsTanya(
                **isi,
                tanggal_acuan=rute.tanggal_acuan,
                regulasi_belum_tersedia=sumber.regulasi_belum_tersedia,
                meta=meta,
            )

        try:
            return bangun(self._isi(rute, hasil, catatan))
        except ValidationError as galat:  # bug internal: fail-closed
            catatan |= ringkas_galat(galat)  # nama kelas saja; pesannya bisa memuat teks jawaban
            return bangun(_tolak("tidak_terverifikasi"))

    def _isi(self, rute: HasilRouter, hasil: HasilAgen | None, catatan: dict) -> dict:
        if hasil is None:
            d = rute.langsung
            return {
                "status": d.status,
                "jawaban": d.jawaban,
                "pilihan": d.pilihan,
                "tanggal_pilihan": d.tanggal_pilihan,
                "sitasi": [],
                "alasan": d.alasan,
            }
        if hasil.kejadian != "selesai":
            return _tolak(_ALASAN_KEJADIAN[hasil.kejadian])
        return _dari_keluaran(hasil.keluaran, rute.lanjut, hasil, catatan)

    def _durasi_ms(self, mulai: float, catatan: dict) -> int:
        """Diukur sekali per permintaan, dipakai meta dan log."""
        if "durasi_ms" not in catatan:
            catatan["durasi_ms"] = int((self._jam() - mulai) * 1000)
        return catatan["durasi_ms"]

    def _catat(self, catatan: dict, mulai: float, *, tingkat: int, **tambahan: object) -> None:
        self._durasi_ms(mulai, catatan)
        catat(self._logger, "tanya_selesai", tingkat=tingkat, **catatan, **tambahan)
