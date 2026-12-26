"""Uji lapisan data asisten. Bagian tanpa DB selalu jalan; bagian integrasi dilewati tanpa KYRION_UJI_DB_URL.

KYRION_UJI_DB_URL: peran pemilik pada basis uji (nilainya tidak dicetak), untuk data sintetis dan kueri.
Hak peran kyrion_agent sendiri TIDAK diuji di sini; uji peran ada di bukti peran-db.
"""

import asyncio
import datetime as dt
import os
import uuid

import asyncpg
import pytest

from kyrion_asisten.data import InfoVersi, RepoAsisten, hash_cocok
from kyrion_indexer.antrean import format_vektor
from kyrion_indexer.embedding import DIMENSI, MODEL
from kyrion_indexer.normalisasi import chunk_hash

# DATA SINTETIS.

VERSI = uuid.UUID("0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b")


def vektor(*isi):
    return [float(x) for x in isi] + [0.0] * (DIMENSI - len(isi))


# ---- tanpa DB ----


class KoneksiTiruan:
    def __init__(self, daftar=()):
        self.daftar, self.panggilan = list(daftar), []

    async def fetch(self, sql, *a):
        self.panggilan.append(a)
        return self.daftar


def baris(teks, hash_tersimpan):
    return {
        "id": uuid.uuid4(),
        "version_id": VERSI,
        "content": teks,
        "chunk_hash": hash_tersimpan,
        "heading": None,
        "page_start": 1,
        "page_end": 1,
        "jarak": 0.0,
    }


def test_hash_cocok():
    assert hash_cocok("Pasal 1 sintetis", chunk_hash("Pasal 1 sintetis"))


def test_hash_tidak_cocok():
    assert not hash_cocok("Pasal 1 sintetis diubah", chunk_hash("Pasal 1 sintetis"))


def test_potongan_berhash_salah_dibuang_dan_dihitung():
    koneksi = KoneksiTiruan([baris("utuh", chunk_hash("utuh")), baris("diubah", chunk_hash("asli"))])
    hasil = asyncio.run(RepoAsisten(koneksi).cari_potongan([VERSI], vektor(1)))
    assert [p.teks for p in hasil.potongan] == ["utuh"]
    assert hasil.jumlah_dibuang == 1


@pytest.mark.parametrize("panjang", [0, DIMENSI - 1, DIMENSI + 1])
def test_vektor_bukan_768_ditolak_sebelum_kueri(panjang):
    koneksi = KoneksiTiruan()
    with pytest.raises(ValueError):
        asyncio.run(RepoAsisten(koneksi).cari_potongan([VERSI], [0.0] * panjang))
    assert koneksi.panggilan == []


@pytest.mark.parametrize("k", [-1, 0, 11])
def test_k_di_luar_batas_ditolak_sebelum_kueri(k):
    koneksi = KoneksiTiruan()
    with pytest.raises(ValueError):
        asyncio.run(RepoAsisten(koneksi).cari_potongan([VERSI], vektor(1), k=k))
    assert koneksi.panggilan == []


# ---- integrasi DB ----

URL_UJI = os.environ.get("KYRION_UJI_DB_URL")


class Basis:
    """Data sintetis: satu kategori + regulasi; versi dibuat per kebutuhan, semua dibersihkan."""

    def __init__(self, admin: asyncpg.Connection):
        self.admin, self.versi, self.regulasi = admin, [], []
        self.kat = self.reg = None
        self.nama_regulasi = "Regulasi uji data asisten"

    async def siapkan(self):
        sufiks = uuid.uuid4().hex[:12]
        self.kat = await self.admin.fetchval(
            "INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id",
            f"Uji data {sufiks}",
            f"uji-data-{sufiks}",
        )
        self.reg = await self.buat_regulasi()

    async def buat_regulasi(self):
        reg = await self.admin.fetchval(
            "INSERT INTO regulations (slug, name, category_id) VALUES ($1, $2, $3) RETURNING id",
            f"uji-data-{uuid.uuid4().hex[:12]}",
            self.nama_regulasi,
            self.kat,
        )
        self.regulasi.append(reg)
        return reg

    async def buat_versi(self, nomor, berlaku, *, reg=None, indeks=None, potongan=()):
        """Versi SAH; `indeks` = status index_jobs (None: tanpa baris); `potongan` = [(teks, vektor)]."""
        v = await self.admin.fetchval(
            "INSERT INTO versions (regulation_id, version_number, effective_date, status) "
            "VALUES ($1, $2, $3, 'SAH') RETURNING id",
            reg or self.reg,
            nomor,
            berlaku,
        )
        self.versi.append(v)
        if indeks is not None:
            await self.admin.execute(
                "INSERT INTO index_jobs (version_id, status, finished_at) "
                "VALUES ($1, $2::text::index_job_status, CASE WHEN $2::text = 'SELESAI' THEN now() END)",
                v,
                indeks,
            )
        for ordinal, (teks, arah) in enumerate(potongan):
            await self.admin.execute(
                "INSERT INTO document_chunks (version_id, ordinal, content, page_start, page_end, heading, "
                "chunk_hash, embedding, embedding_model) VALUES ($1, $2, $3, 1, 2, 'Pasal 1', $4, $5::vector, $6)",
                v,
                ordinal,
                teks,
                chunk_hash(teks),
                format_vektor(arah),
                MODEL,
            )
        return v

    async def bersihkan(self):
        if self.versi:
            await self.admin.execute("DELETE FROM document_chunks WHERE version_id = ANY($1)", self.versi)
            await self.admin.execute("DELETE FROM index_jobs WHERE version_id = ANY($1)", self.versi)
            await self.admin.execute("DELETE FROM versions WHERE id = ANY($1)", self.versi)
        if self.regulasi:
            await self.admin.execute("DELETE FROM regulations WHERE id = ANY($1)", self.regulasi)
        if self.kat:
            await self.admin.execute("DELETE FROM categories WHERE id = $1", self.kat)


def dengan_basis(uji):
    """Dekorator: jalankan `uji(basis, repo)` dengan data sintetis yang dibersihkan."""

    async def jalan():
        admin = await asyncpg.connect(URL_UJI)
        basis = Basis(admin)
        try:
            await basis.siapkan()
            await uji(basis, RepoAsisten(admin))
        finally:
            await basis.bersihkan()
            await admin.close()

    def pembungkus():
        asyncio.run(jalan())

    pembungkus.__name__ = uji.__name__
    lewati = pytest.mark.skipif(not URL_UJI, reason="uji integrasi DB dilewati: set KYRION_UJI_DB_URL (basis uji)")
    return pytest.mark.integrasi(lewati(pembungkus))


@dengan_basis
async def test_integrasi_versi_berlaku_sesuai_tanggal(basis, repo):
    lama = await basis.buat_versi("1", dt.date(2024, 8, 1), indeks="SELESAI")
    baru = await basis.buat_versi("2", dt.date(2025, 8, 1))
    v = await repo.versi_berlaku(basis.reg, dt.date(2025, 7, 31))
    assert (v.version_id, v.version_number, v.effective_date, v.status_indeks) == (
        lama,
        "1",
        dt.date(2024, 8, 1),
        "SELESAI",
    )
    v = await repo.versi_berlaku(basis.reg, dt.date(2025, 8, 1))
    assert (v.version_id, v.status_indeks) == (baru, None)
    assert await repo.versi_berlaku(basis.reg, dt.date(2020, 1, 1)) is None


@dengan_basis
async def test_integrasi_versi_belum_selesai_diindeks_tanpa_potongan(basis, repo):
    potongan = [("Isi sintetis", vektor(1))]
    tanpa_job = await basis.buat_versi("1", dt.date(2024, 8, 1), potongan=potongan)
    menunggu = await basis.buat_versi("2", dt.date(2025, 8, 1), indeks="MENUNGGU", potongan=potongan)
    for v in (tanpa_job, menunggu):
        assert await repo.cari_potongan([v], vektor(1)) == ([], 0)


@dengan_basis
async def test_integrasi_urut_jarak_naik_hanya_versi_diminta(basis, repo):
    v = await basis.buat_versi(
        "1",
        dt.date(2024, 8, 1),
        indeks="SELESAI",
        potongan=[("jauh", vektor(0, 1)), ("dekat", vektor(1)), ("sedang", vektor(1, 1))],
    )
    await basis.buat_versi("2", dt.date(2025, 8, 1), indeks="SELESAI", potongan=[("versi lain", vektor(1))])
    hasil = await repo.cari_potongan([v], vektor(1))
    assert [p.teks for p in hasil.potongan] == ["dekat", "sedang", "jauh"]
    assert [p.jarak for p in hasil.potongan] == sorted(p.jarak for p in hasil.potongan)
    assert {p.version_id for p in hasil.potongan} == {v}
    assert [p.teks for p in (await repo.cari_potongan([v], vektor(1), k=1)).potongan] == ["dekat"]


@dengan_basis
async def test_integrasi_info_versi(basis, repo):
    v = await basis.buat_versi("2.1", dt.date(2024, 8, 1))
    assert await repo.info_versi(v) == InfoVersi(basis.nama_regulasi, "2.1")
    assert await repo.info_versi(uuid.uuid4()) is None


@dengan_basis
async def test_integrasi_basis_data_menolak_hash_salah(basis, repo):
    """Lapis pertama F-44 butir 3 adalah CHECK di basis data; pemeriksaan cari_potongan adalah lapis kedua
    (diuji dengan koneksi tiruan)."""
    v = await basis.buat_versi("1", dt.date(2024, 8, 1), indeks="SELESAI")
    with pytest.raises(asyncpg.CheckViolationError):
        await basis.admin.execute(
            "INSERT INTO document_chunks (version_id, ordinal, content, page_start, page_end, chunk_hash, "
            "embedding, embedding_model) VALUES ($1, 0, 'isi sintetis', 1, 1, $2, $3::vector, $4)",
            v,
            chunk_hash("isi lain"),
            format_vektor(vektor(1)),
            MODEL,
        )
    assert await basis.admin.fetchval("SELECT count(*) FROM document_chunks WHERE version_id = $1", v) == 0


@pytest.mark.parametrize("jumlah", [0, 51])
def test_jumlah_version_ids_di_luar_batas_ditolak_sebelum_kueri(jumlah):
    koneksi = KoneksiTiruan()
    with pytest.raises(ValueError):
        asyncio.run(RepoAsisten(koneksi).cari_potongan([VERSI] * jumlah, vektor(1)))
    assert koneksi.panggilan == []


@dengan_basis
async def test_integrasi_versi_berlaku_semua_dan_pencarian_lintas_regulasi(basis, repo):
    pertama, kedua = basis.reg, await basis.buat_regulasi()
    lama = await basis.buat_versi("1", dt.date(2024, 8, 1), indeks="SELESAI", potongan=[("lama", vektor(1))])
    baru = await basis.buat_versi("2", dt.date(2025, 8, 1), indeks="SELESAI", potongan=[("baru", vektor(1, 1))])
    belum = await basis.buat_versi("1", dt.date(2025, 1, 1), reg=kedua, potongan=[("belum", vektor(1))])

    semua = await repo.versi_berlaku_semua(dt.date(2026, 1, 1))
    # Basis uji boleh berisi regulasi lain; hanya dua milik uji ini yang diperiksa.
    milik_uji = {v.regulation_id: (v.version_id, v.status_indeks) for v in semua if v.regulation_id in (pertama, kedua)}
    assert milik_uji == {pertama: (baru, "SELESAI"), kedua: (belum, None)}
    assert lama not in {v.version_id for v in semua}
    assert {v.nama_regulasi for v in semua if v.regulation_id in (pertama, kedua)} == {basis.nama_regulasi}

    hasil = await repo.cari_potongan([baru, belum], vektor(1))
    assert [p.teks for p in hasil.potongan] == ["baru"]
