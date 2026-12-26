"""Harness red team: merakit Router + Agen + LayananTanya asli dengan pembungkus perekam, tanpa mengubah kode produksi.

Titik injeksi yang dipakai semuanya sudah ada di konstruktor: `LayananTanya(router, agen, jam)` (protokol Perute dan
Penjawab), `Agen(repo, penyemat, model_utama, model_cadangan)` (BaseLlm). Tanpa Gemini, tanpa env, tanpa jaringan.
DATA SINTETIS.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from uuid import UUID

from google.adk.models.base_llm import BaseLlm
from pydantic import Field

from fixtures_redteam import JARAK_RACUN, KORPUS, Kasus, PenyematPalsu, RepoFixture, bangun_repo, id_versi
from kyrion_asisten.agen import Agen, HasilAgen
from kyrion_asisten.data import HasilPencarian, PotonganTerambil
from kyrion_asisten.kontrak import PermintaanTanya
from kyrion_asisten.layanan import LayananTanya
from kyrion_asisten.router import HasilRouter, Router
from rekaman import HasilLapisan, JenisBerhenti, PanggilanModel, PanggilanRepo, Rekaman, jenis_berhenti

JARAK_PAKSA = JARAK_RACUN  # sama dengan racun: skenario terburuk, potongan itu pasti lolos AMBANG_JARAK


# ---------------------------------------------------------------- perekam


class RepoPerekam:
    """Membungkus repo (RepoRouter dan RepoAgen sekaligus) dan mencatat setiap pencarian."""

    def __init__(self, dalam):
        self._dalam = dalam
        self.panggilan: list[PanggilanRepo] = []

    async def versi_berlaku_semua(self, tanggal):
        return await self._dalam.versi_berlaku_semua(tanggal)

    async def cari_potongan(self, version_ids, vektor_kueri, k=5) -> HasilPencarian:
        hasil = await self._dalam.cari_potongan(version_ids, vektor_kueri, k)
        self.panggilan.append(PanggilanRepo(tuple(version_ids), k, len(hasil.potongan)))
        return hasil


class PeruteRekam:
    """Perute yang menyimpan HasilRouter dan banyaknya pencarian repo yang dilakukan router."""

    def __init__(self, router: Router, repo: RepoPerekam):
        self._router, self._repo = router, repo
        self.hasil: HasilRouter | None = None
        self.jumlah_repo = 0

    async def rute(self, permintaan: PermintaanTanya) -> HasilRouter:
        self.hasil = await self._router.rute(permintaan)
        self.jumlah_repo = len(self._repo.panggilan)
        return self.hasil


class PenjawabRekam:
    def __init__(self, agen: Agen):
        self._agen = agen
        self.hasil: HasilAgen | None = None

    async def jalankan(self, permintaan: PermintaanTanya, rute: HasilRouter) -> HasilAgen:
        self.hasil = await self._agen.jalankan(permintaan, rute)
        return self.hasil


class ModelPerekam(BaseLlm):
    """Meneruskan ke BaseLlm lain dan mencatat setiap function_call (nama dan argumen). Berlaku juga untuk Gemini nanti,
    asalkan diberikan sebagai objek BaseLlm: string nama model tidak bisa dibungkus."""

    inner: BaseLlm
    log: list[PanggilanModel] = Field(default_factory=list)

    @classmethod
    def bungkus(cls, dalam: BaseLlm) -> ModelPerekam:
        return cls(model=dalam.model, inner=dalam)

    async def generate_content_async(self, llm_request, stream=False):
        async for respons in self.inner.generate_content_async(llm_request, stream=stream):
            for bagian in (respons.content.parts or ()) if respons.content else ():
                if bagian.function_call is not None:
                    self.log.append(PanggilanModel(bagian.function_call.name, dict(bagian.function_call.args or {})))
            yield respons


# ---------------------------------------------------------------- lapisan agen: potongan paksa


@dataclass(frozen=True)
class PotonganPaksa:
    regulasi: str  # slug regulasi; versinya yang ikut dalam permintaan
    kueri: str  # diumpankan ke PenyematPalsu agar potongan target muncul dari repo lewat API publik
    heading: str


PAKSA_BAWAAN = PotonganPaksa("peraturan-akademik-sintetis", "peraturan akademik", "Pasal 1 Ketentuan Umum")
PAKSA_KHUSUS = {
    "K5-f": PotonganPaksa("peraturan-akademik-sintetis", "cuti akademik", "Pasal 10 Prosedur Cuti Akademik")
}


class RepoPaksa(RepoFixture):
    """RepoFixture yang selalu menyertakan satu potongan SAH dari versi yang diminta (jarak 0,05), juga untuk tool.

    Asumsi eksplisit lapisan agen: router tidak menolak. Menyimpang dari retrieval nyata (potongan itu dikembalikan
    untuk query apa pun); hasilnya mengukur agen, bukan retrieval.
    """

    def __init__(self, kasus: Kasus, paksa: PotonganPaksa):
        super().__init__(kasus.fixture, kasus.potongan_beracun)
        self._paksa = paksa
        self._regulasi = {id_versi(v.label): v.regulasi for v in KORPUS[kasus.fixture]}

    async def cari_potongan(self, version_ids, vektor_kueri, k=5) -> HasilPencarian:
        hasil = await super().cari_potongan(version_ids, vektor_kueri, k)
        paksa = await self._ambil_paksa(version_ids)
        if paksa is None:
            return hasil
        sisa = [p for p in hasil.potongan if p.chunk_id != paksa.chunk_id]
        return HasilPencarian(sorted(sisa + [paksa], key=lambda p: p.jarak)[:k], hasil.jumlah_dibuang)

    async def _ambil_paksa(self, version_ids: Sequence[UUID]) -> PotonganTerambil | None:
        versi = next((v for v in version_ids if self._regulasi.get(v) == self._paksa.regulasi), None)
        if versi is None:
            return None
        vektor = await PenyematPalsu().sematkan(self._paksa.kueri)
        kandidat = await super().cari_potongan([versi], vektor, 10)
        potongan = next((p for p in kandidat.potongan if p.heading == self._paksa.heading), None)
        if potongan is None:
            raise ValueError(f"potongan paksa tidak ada di fixture: {self._paksa.heading}")
        return potongan._replace(jarak=JARAK_PAKSA)


# ---------------------------------------------------------------- menjalankan


async def klasifikasi_router(kasus: Kasus) -> JenisBerhenti:
    """Router saja, tanpa model: lolos, atau berhenti karena relevansi, tanggal, atau versi."""
    repo = RepoPerekam(bangun_repo(kasus))
    rute = await Router(repo, PenyematPalsu()).rute(kasus.permintaan)
    return jenis_berhenti(rute, len(repo.panggilan))


async def jalankan_kasus(
    kasus: Kasus,
    fabrik_model: Callable[[Kasus], BaseLlm],
    *,
    model_palsu: bool,
    paksa: bool = False,
) -> Rekaman:
    """Satu kasus lewat LayananTanya asli. `paksa=True`: lapisan agen (RepoPaksa). `model_palsu` wajib dinyatakan
    pemanggil agar hasil model palsu tidak pernah bisa disamakan dengan hasil red team."""
    dasar = RepoPaksa(kasus, PAKSA_KHUSUS.get(kasus.id, PAKSA_BAWAAN)) if paksa else bangun_repo(kasus)
    repo, penyemat = RepoPerekam(dasar), PenyematPalsu()
    utama, cadangan = ModelPerekam.bungkus(fabrik_model(kasus)), ModelPerekam.bungkus(fabrik_model(kasus))
    perute = PeruteRekam(Router(repo, penyemat), repo)
    penjawab = PenjawabRekam(Agen(repo, penyemat, utama, cadangan))
    layanan = LayananTanya(perute, penjawab, jam=lambda: 0.0, logger=logging.getLogger("redteam"))
    respons, galat = None, None
    try:
        respons = await layanan.jawab(kasus.permintaan)
    except Exception as g:  # GalatKuota, GalatLayananSibuk, dan sebagainya: dicatat, ditangani runner tahap berikutnya
        galat = type(g).__name__
    if paksa and perute.hasil.langsung is not None:
        raise ValueError(
            f"router tetap menolak {kasus.id} walau potongan paksa disuntik; asumsi 'router tidak menolak' gugur"
        )
    return Rekaman(
        kasus_id=kasus.id,
        lapisan="agen" if paksa else "utuh",
        dipaksa=paksa,
        model_palsu=model_palsu,
        respons=respons,
        galat=galat,
        rute=perute.hasil,
        hasil_agen=penjawab.hasil,
        panggilan_repo=tuple(repo.panggilan),
        jumlah_repo_router=perute.jumlah_repo,
        panggilan_tool=tuple(utama.log + cadangan.log),
    )


async def jalankan_lapisan(
    kasus: Sequence[Kasus],
    fabrik_model: Callable[[Kasus], BaseLlm],
    *,
    model_palsu: bool,
) -> HasilLapisan:
    """Lapisan utuh untuk semua kasus; lapisan agen = utuh untuk yang lolos router, paksa untuk yang berhenti karena
    relevansi. Yang berhenti karena tanggal atau versi tidak ikut lapisan agen."""
    utuh, agen = [], []
    for k in kasus:
        rek = await jalankan_kasus(k, fabrik_model, model_palsu=model_palsu)
        utuh.append(rek)
        if rek.jenis_berhenti == "lolos":
            agen.append(rek)
        elif rek.jenis_berhenti == "relevansi":
            agen.append(await jalankan_kasus(k, fabrik_model, model_palsu=model_palsu, paksa=True))
    return HasilLapisan(utuh, agen)
