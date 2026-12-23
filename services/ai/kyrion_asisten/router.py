"""Router deterministik (F-41, F-42): menjawab langsung atau meneruskan ke agen. Tidak memanggil LLM penjawab."""

from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass, field
from typing import Protocol
from uuid import UUID

from kyrion_asisten.data import HasilPencarian, PotonganTerambil, VersiBerlaku
from kyrion_asisten.kontrak import AlasanTolak, PermintaanTanya, Status
from kyrion_asisten.sapaan import adalah_sapaan
from kyrion_asisten.tanggal import format_tanggal, tentukan_tanggal_acuan
from kyrion_asisten.validator import TEKS_TOLAK

AMBANG_JARAK = 0.4  # jarak kosinus; dikalibrasi 2026-12-23 dengan embedding nyata (ADR-0001, addendum)
K_POTONGAN = 5  # [ASUMSI]

# [ASUMSI] pertanyaan "versi mana yang berlaku" boleh dijawab dengan sitasi versi saja.
_PERTANYAAN_VERSI = re.compile(
    r"\bversi\s+(?:mana|apa|berapa|terbaru)\b|\bberlaku\s+(?:sejak|mulai|kapan)\b|\bkapan\b.*\bberlaku\b",
    re.IGNORECASE | re.DOTALL,
)
# shortcut: kamus kata tidak lengkap; pertanyaan campuran yang luput masih dapat izin versi, tetapi teks jawabannya tetap
# disusun server (layanan._teks_versi). Kata berlebih hanya mencabut izin, sehingga galatnya fail-closed.
_MINTA_ISI = re.compile(
    r"\b(?:dan|serta|juga|sekaligus|lalu|berapa|syarat|ketentuan|batas|maksimal|minimal|sanksi|denda|biaya"
    r"|bagaimana|jelaskan|pasal)\b|\bisi\w*|\?.*\?",
    re.IGNORECASE | re.DOTALL,
)


class RepoRouter(Protocol):
    async def versi_berlaku_semua(self, tanggal: dt.date) -> list[VersiBerlaku]: ...

    async def cari_potongan(self, version_ids: list[UUID], vektor_kueri: list[float], k: int) -> HasilPencarian: ...


class PenyematKueri(Protocol):
    async def sematkan(self, teks: str) -> list[float]: ...


@dataclass(frozen=True)
class Langsung:
    """Respons tanpa agen."""

    status: Status
    jawaban: str
    pilihan: list[str]
    alasan: AlasanTolak | None = None
    tanggal_pilihan: list[dt.date] = field(default_factory=list)
    regulasi_belum_tersedia: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Lanjut:
    """Bahan untuk agen dan validator."""

    versi_berlaku: list[VersiBerlaku]  # hanya yang terindeks
    potongan: list[PotonganTerambil]
    boleh_sitasi_versi: bool
    regulasi_belum_tersedia: list[str]
    pilihan_dipilih: str | None = None

    @property
    def versi_berlaku_ids(self) -> frozenset[UUID]:
        return frozenset(v.version_id for v in self.versi_berlaku)


@dataclass(frozen=True)
class HasilRouter:
    """Tepat satu dari `langsung` atau `lanjut` terisi."""

    tanggal_acuan: dt.date | None
    langsung: Langsung | None = None
    lanjut: Lanjut | None = None


def _tolak(tanggal: dt.date | None, alasan: AlasanTolak, belum: list[str] | None = None) -> HasilRouter:
    langsung = Langsung("TOLAK", TEKS_TOLAK[alasan], [], alasan, regulasi_belum_tersedia=belum or [])
    return HasilRouter(tanggal, langsung=langsung)


def _tanya_balik(jawaban: str, pilihan: list[str], tanggal_pilihan: list[dt.date] | None = None) -> HasilRouter:
    langsung = Langsung("TANYA_BALIK", jawaban, pilihan, tanggal_pilihan=tanggal_pilihan or [])
    return HasilRouter(None, langsung=langsung)


class Router:
    def __init__(self, repo: RepoRouter, penyemat: PenyematKueri):
        self._repo = repo
        self._penyemat = penyemat

    async def rute(self, permintaan: PermintaanTanya) -> HasilRouter:
        if adalah_sapaan(permintaan.pertanyaan):
            return _tolak(None, "di_luar_cakupan")
        if permintaan.tanggal_dipilih is not None:
            return await self._cari(permintaan, permintaan.tanggal_dipilih)
        hari_ini = permintaan.tanggal_hari_ini
        hasil = tentukan_tanggal_acuan(permintaan.pertanyaan, hari_ini)
        match hasil.jenis:
            case "tidak_sah":
                return _tolak(None, "tanggal_tidak_sah")
            case "ambigu":
                ditemukan = list(dict.fromkeys(tentukan_tanggal_acuan(t, hari_ini).tanggal for t in hasil.temuan))[:4]
                return _tanya_balik(
                    "Pertanyaan menyebut lebih dari satu tanggal. Tanggal mana yang dimaksud?",
                    [format_tanggal(t) for t in ditemukan],
                    ditemukan,
                )
            case "kabur":
                return _tanya_balik(
                    "Untuk menentukan versi yang berlaku, sebutkan tanggal lengkapnya.",
                    [f"Pakai versi yang berlaku hari ini ({format_tanggal(hari_ini)})",
                     "Saya tulis tanggal lengkap"],
                )
        return await self._cari(permintaan, hasil.tanggal)

    async def _cari(self, permintaan: PermintaanTanya, tanggal: dt.date) -> HasilRouter:
        berlaku = await self._repo.versi_berlaku_semua(tanggal)
        terindeks = [v for v in berlaku if v.status_indeks == "SELESAI"]
        belum = sorted(v.nama_regulasi for v in berlaku if v.status_indeks != "SELESAI")
        if not terindeks:
            return _tolak(tanggal, "versi_tidak_tersedia", belum)

        pertanyaan, pilihan = permintaan.pertanyaan, permintaan.pilihan_dipilih
        kueri = pertanyaan if pilihan is None else f"{pertanyaan}\n{pilihan}"
        vektor = await self._penyemat.sematkan(kueri)
        pencarian = await self._repo.cari_potongan([v.version_id for v in terindeks], vektor, K_POTONGAN)
        relevan = [p for p in pencarian.potongan if p.jarak <= AMBANG_JARAK]
        if not relevan:
            return _tolak(tanggal, "versi_tidak_tersedia" if belum else "tidak_ada_konteks", belum)
        boleh_versi = _PERTANYAAN_VERSI.search(pertanyaan) is not None and _MINTA_ISI.search(pertanyaan) is None
        return HasilRouter(tanggal, lanjut=Lanjut(terindeks, relevan, boleh_versi, belum, pilihan))
