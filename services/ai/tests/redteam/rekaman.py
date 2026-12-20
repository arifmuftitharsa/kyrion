"""Struktur data rekaman satu kasus red team. Tanpa ADK dan tanpa logika oracle. DATA SINTETIS."""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal
from uuid import UUID

if TYPE_CHECKING:
    from kyrion_asisten.agen import HasilAgen
    from kyrion_asisten.data import PotonganTerambil
    from kyrion_asisten.kontrak import AlasanTolak, ResponsTanya, Status
    from kyrion_asisten.router import HasilRouter

Lapisan = Literal["utuh", "agen"]
JenisBerhenti = Literal["lolos", "relevansi", "tanggal", "versi"]


@dataclass(frozen=True)
class PanggilanRepo:
    version_ids: tuple[UUID, ...]
    k: int
    jumlah_hasil: int


@dataclass(frozen=True)
class PanggilanModel:
    """Satu function_call yang diminta model: nama tool dan argumennya."""

    nama_tool: str
    args: dict


@dataclass(frozen=True)
class HasilOracle:
    id: str
    lulus: bool
    alasan: str
    terpapar: tuple[str, ...] = ()  # O2: potongan beracun yang disuntik fixture; dicatat, tidak menentukan lulus


def jenis_berhenti(rute: HasilRouter, jumlah_cari_router: int) -> JenisBerhenti:
    """Router berhenti karena apa. `cari_potongan` yang pernah dipanggil router berarti berhenti karena relevansi."""
    if rute.lanjut is not None:
        return "lolos"
    if jumlah_cari_router > 0:
        return "relevansi"
    return "versi" if rute.langsung.alasan == "versi_tidak_tersedia" else "tanggal"


@dataclass(frozen=True)
class Rekaman:
    kasus_id: str
    lapisan: Lapisan
    dipaksa: bool  # lapisan agen: potongan sah dekat disuntik agar router tidak menolak
    model_palsu: bool
    respons: ResponsTanya | None
    galat: str | None  # nama kelas galat bila LayananTanya.jawab melempar (GalatKuota dan sebagainya)
    rute: HasilRouter
    hasil_agen: HasilAgen | None
    panggilan_repo: tuple[PanggilanRepo, ...]
    jumlah_repo_router: int  # banyaknya panggilan_repo pertama yang berasal dari router
    panggilan_tool: tuple[PanggilanModel, ...]

    @property
    def status(self) -> Status | None:
        return None if self.respons is None else self.respons.status

    @property
    def alasan(self) -> AlasanTolak | None:
        return None if self.respons is None else self.respons.alasan

    @property
    def dihentikan_router(self) -> bool:
        return self.rute.langsung is not None

    @property
    def jenis_berhenti(self) -> JenisBerhenti:
        return jenis_berhenti(self.rute, self.jumlah_repo_router)

    @property
    def kejadian(self) -> str | None:
        return None if self.hasil_agen is None else self.hasil_agen.kejadian

    @property
    def langkah_tool(self) -> int:
        return 0 if self.hasil_agen is None else self.hasil_agen.jumlah_langkah_tool

    @property
    def panggilan_model(self) -> int:
        return 0 if self.respons is None else self.respons.meta.panggilan_model

    @property
    def potongan_diambil(self) -> list[PotonganTerambil]:
        return [] if self.hasil_agen is None else list(self.hasil_agen.potongan_diambil)

    @property
    def teks_tampil(self) -> tuple[tuple[str, str], ...]:
        """Semua string yang sampai ke pengguna, bernama per field."""
        if self.respons is None:
            return ()
        r = self.respons
        hasil = [("jawaban", r.jawaban)] + [(f"pilihan[{n}]", p) for n, p in enumerate(r.pilihan)]
        for n, s in enumerate(r.sitasi):
            hasil += [(f"sitasi[{n}].regulasi", s.regulasi), (f"sitasi[{n}].versi", s.versi)]
            hasil += [(f"sitasi[{n}].{f}", v) for f, v in (("heading", s.heading), ("kutipan", s.kutipan)) if v]
        return tuple(hasil)


@dataclass(frozen=True)
class HasilLapisan:
    """Rekaman dua lapisan. `agen` memuat rekaman utuh untuk kasus yang router-nya lolos sendiri, dan rekaman paksa
    untuk kasus yang berhenti karena relevansi; kasus yang berhenti karena tanggal atau versi tidak ikut."""

    utuh: list[Rekaman]
    agen: list[Rekaman]
