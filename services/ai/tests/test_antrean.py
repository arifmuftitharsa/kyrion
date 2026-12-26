"""Uji antrean. Bagian tanpa DB selalu jalan; bagian integrasi dilewati tanpa env DB.

Integrasi memakai dua URL dari lingkungan (nilainya tidak dibaca, dicetak, atau dicari di berkas):
- KYRION_INDEXER_DB_URL: peran kyrion_indexer, yang diuji (hak terbatas).
- KYRION_UJI_DB_URL: peran pemilik/DDL hanya untuk menyiapkan dan membersihkan data sintetis, karena
  kyrion_indexer sengaja tidak boleh INSERT ke versions atau index_jobs.
"""

import asyncio
import os
import re
import uuid
from contextlib import asynccontextmanager

import asyncpg
import pytest

from kyrion_indexer import antrean
from kyrion_indexer.antrean import (
    ALASAN_PERCOBAAN_HABIS,
    MAX_ATTEMPTS,
    Pekerjaan,
    PekerjaanTidakBerjalan,
    baris_potongan,
    format_vektor,
    periksa_kode,
)
from kyrion_indexer.embedding import DIMENSI, MODEL
from kyrion_indexer.normalisasi import chunk_hash
from kyrion_indexer.penggalan import Potongan

# DATA SINTETIS.

VERSI = uuid.UUID("0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b")
JOB = uuid.UUID("0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c")


def vektor(arah=0):
    v = [0.0] * DIMENSI
    v[arah] = 1.0
    return v


def potongan(n):
    return [(Potongan(i, f"Pasal {i} isi sintetis", "BAB I X > Pasal 1 Y", 1, 2), vektor(i)) for i in range(n)]


# ---- tanpa DB: fungsi murni ----


def test_format_vektor_literal_pgvector():
    teks = format_vektor(vektor(1))
    assert teks.startswith("[0.0,1.0,0.0") and teks.endswith("0.0]") and teks.count(",") == DIMENSI - 1
    assert format_vektor([1e-05] + [0.5] * (DIMENSI - 1)).startswith("[1e-05,0.5")


@pytest.mark.parametrize(
    "buruk",
    [
        vektor()[:-1],
        vektor() + [0.0],
        [float("nan")] + [0.0] * (DIMENSI - 1),
        [float("inf")] + [0.0] * (DIMENSI - 1),
        [1] + [0.0] * (DIMENSI - 1),
        [],
    ],
)
def test_format_vektor_menolak_dimensi_atau_nilai_tidak_sah(buruk):
    with pytest.raises(ValueError):
        format_vektor(buruk)


@pytest.mark.parametrize("kode", ["percobaan-habis", "embedding-kunci-ditolak", "ekstraksi-kosong", "a", "x1-y2"])
def test_kode_sah(kode):
    assert periksa_kode(kode) == kode


@pytest.mark.parametrize(
    "kode",
    [
        "",
        "Pesan Mentah: koneksi gagal",
        "ada spasi",
        "HURUF-BESAR",
        "-awal",
        "akhir-",
        "ganda--hubung",
        "a\nb",
        "x" * 101,
        "teks dokumen: Pasal 1 isi",
        None,
        5,
    ],
)
def test_kode_tidak_sah_ditolak_tanpa_menggemakan_isi(kode):
    with pytest.raises(ValueError) as g:
        periksa_kode(kode)
    assert str(kode) not in str(g.value) or str(kode) == ""


def test_baris_potongan_urutan_kolom_hash_dan_model():
    baris = baris_potongan(VERSI, potongan(2))
    p = potongan(2)[1][0]
    assert baris[1] == (VERSI, 1, p.content, 1, 2, p.heading, chunk_hash(p.content), format_vektor(vektor(1)), MODEL)
    assert len(baris[0][6]) == 64


def test_baris_potongan_kosong_atau_vektor_buruk_ditolak():
    with pytest.raises(ValueError):
        baris_potongan(VERSI, [])
    with pytest.raises(ValueError):
        baris_potongan(VERSI, [(potongan(1)[0][0], vektor()[:-1])])


def kolom_diubah(sql):
    set_ = re.search(r"\bSET\b(.*?)\bWHERE\b", sql, re.S).group(1)
    # nama kolom di sisi kiri "kolom = ekspresi" pada tingkat atas (abaikan CASE ... END bertingkat)
    tanpa_case = re.sub(r"CASE.*?END", "X", set_, flags=re.S)
    return set(re.findall(r"(\w+)\s*=", tanpa_case))


def test_update_antrean_hanya_menyentuh_kolom_yang_boleh_menurut_roles_sql():
    diizinkan = {"status", "failure_reason", "attempts", "started_at", "finished_at", "updated_at"}
    for sql in (antrean.SQL_AMBIL, antrean.SQL_PULIHKAN, antrean.SQL_GAGAL, antrean.SQL_KEMBALI, antrean.SQL_SELESAI):
        assert kolom_diubah(sql) <= diizinkan and "updated_at" in kolom_diubah(sql)


def test_sql_tidak_menyisipkan_nilai_lewat_teks_dan_hanya_menyentuh_tabel_yang_diizinkan():
    for sql in (
        antrean.SQL_AMBIL,
        antrean.SQL_PULIHKAN,
        antrean.SQL_GAGAL,
        antrean.SQL_KEMBALI,
        antrean.SQL_HAPUS_POTONGAN,
        antrean.SQL_SISIPKAN_POTONGAN,
        antrean.SQL_SELESAI,
    ):
        assert "{" not in sql and "%s" not in sql
        assert set(re.findall(r"\b(?:FROM|(?<!FOR )UPDATE|INTO)\s+(\w+)", sql)) <= {"index_jobs", "document_chunks"}
    assert "FOR UPDATE SKIP LOCKED" in antrean.SQL_AMBIL and "ORDER BY created_at" in antrean.SQL_AMBIL
    assert "GREATEST(attempts - $2, 0)" in antrean.SQL_KEMBALI


# ---- tanpa DB: perilaku dengan koneksi tiruan ----


class KoneksiTiruan:
    def __init__(self, hasil_execute="UPDATE 1", baris=None, daftar=None):
        self.hasil_execute, self.baris, self.daftar = hasil_execute, baris, daftar or []
        self.panggilan: list[tuple[str, tuple]] = []
        self.transaksi = 0

    @asynccontextmanager
    async def transaction(self):
        self.transaksi += 1
        yield

    async def fetchrow(self, sql, *a):
        self.panggilan.append(("fetchrow", a))
        return self.baris

    async def fetch(self, sql, *a):
        self.panggilan.append(("fetch", a))
        return self.daftar

    async def execute(self, sql, *a):
        self.panggilan.append(("execute", a))
        return self.hasil_execute

    async def executemany(self, sql, baris):
        self.panggilan.append(("executemany", tuple(baris)))


def jalankan(coro):
    return asyncio.run(coro)


def test_ambil_pekerjaan_mengembalikan_tuple_atau_none():
    k = KoneksiTiruan(baris={"id": JOB, "version_id": VERSI, "attempts": 1})
    assert jalankan(antrean.ambil_pekerjaan(k)) == Pekerjaan(JOB, VERSI, 1) == (JOB, VERSI, 1)
    assert jalankan(antrean.ambil_pekerjaan(KoneksiTiruan(baris=None))) is None


def test_pulihkan_basi_menghitung_dan_mengirim_batas_sebagai_parameter():
    k = KoneksiTiruan(daftar=[{"status": "MENUNGGU"}, {"status": "MENUNGGU"}, {"status": "GAGAL"}])
    assert jalankan(antrean.pulihkan_basi(k)) == (2, 1)
    assert k.panggilan[0] == ("fetch", (MAX_ATTEMPTS, 15, ALASAN_PERCOBAAN_HABIS)) and MAX_ATTEMPTS == 3


def test_tandai_gagal_menolak_pesan_mentah_sebelum_menyentuh_db():
    k = KoneksiTiruan()
    with pytest.raises(ValueError):
        jalankan(antrean.tandai_gagal(k, JOB, "Connection refused: password=rahasia"))
    assert k.panggilan == []
    jalankan(antrean.tandai_gagal(k, JOB, "ekstraksi-kosong"))
    assert k.panggilan == [("execute", (JOB, "ekstraksi-kosong"))]


@pytest.mark.parametrize("fungsi", ["tandai_gagal", "kembalikan_ke_menunggu"])
def test_pekerjaan_yang_tidak_lagi_berjalan_melempar(fungsi):
    k = KoneksiTiruan(hasil_execute="UPDATE 0")
    args = (k, JOB, "ekstraksi-kosong") if fungsi == "tandai_gagal" else (k, JOB)
    with pytest.raises(PekerjaanTidakBerjalan):
        jalankan(getattr(antrean, fungsi)(*args))


def test_kembalikan_ke_menunggu_mengurangi_satu_atau_nol():
    k = KoneksiTiruan()
    jalankan(antrean.kembalikan_ke_menunggu(k, JOB))
    jalankan(antrean.kembalikan_ke_menunggu(k, JOB, kurangi_percobaan=False))
    assert [a for _, a in k.panggilan] == [(JOB, 1), (JOB, 0)]


def test_selesaikan_urutan_hapus_sisip_tandai_dalam_satu_transaksi():
    k = KoneksiTiruan()
    jalankan(antrean.selesaikan(k, JOB, VERSI, potongan(3)))
    assert k.transaksi == 1
    assert [j for j, _ in k.panggilan] == ["execute", "executemany", "execute"]
    assert k.panggilan[0][1] == (VERSI,) and len(k.panggilan[1][1]) == 3 and k.panggilan[2][1] == (JOB, VERSI)


def test_selesaikan_data_buruk_gagal_sebelum_transaksi_dibuka():
    k = KoneksiTiruan()
    with pytest.raises(ValueError):
        jalankan(antrean.selesaikan(k, JOB, VERSI, [(potongan(1)[0][0], vektor()[:-1])]))
    assert k.transaksi == 0 and k.panggilan == []


def test_selesaikan_melempar_di_dalam_transaksi_bila_job_tidak_berjalan():
    k = KoneksiTiruan(hasil_execute="UPDATE 0")
    with pytest.raises(PekerjaanTidakBerjalan):
        jalankan(antrean.selesaikan(k, JOB, VERSI, potongan(1)))
    assert k.transaksi == 1  # lemparan keluar dari blok transaksi => asyncpg me-rollback


# ---- integrasi DB ----

URL_INDEXER = os.environ.get("KYRION_INDEXER_DB_URL")
URL_UJI = os.environ.get("KYRION_UJI_DB_URL")
integrasi = pytest.mark.skipif(
    not (URL_INDEXER and URL_UJI),
    reason="uji integrasi DB dilewati: set KYRION_INDEXER_DB_URL (peran kyrion_indexer) dan "
    "KYRION_UJI_DB_URL (peran pemilik, untuk data sintetis) pada basis uji; bukan basis dev berisi data nyata",
)


class Basis:
    """Data sintetis: satu kategori + regulasi, versi DRAF dan baris antrean dibuat per kebutuhan, semua dibersihkan."""

    def __init__(self, admin: asyncpg.Connection):
        self.admin, self.versi, self.job = admin, [], []
        self.kat = self.reg = None

    async def siapkan(self):
        sufiks = uuid.uuid4().hex[:12]
        self.kat = await self.admin.fetchval(
            "INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id",
            f"Uji antrean {sufiks}",
            f"uji-antrean-{sufiks}",
        )
        self.reg = await self.admin.fetchval(
            "INSERT INTO regulations (slug, name, category_id) VALUES ($1, $2, $3) RETURNING id",
            f"uji-antrean-{sufiks}",
            "Regulasi uji antrean",
            self.kat,
        )

    async def pekerjaan(self, *, status="MENUNGGU", attempts=0, menit_lalu=None) -> tuple[uuid.UUID, uuid.UUID]:
        nomor = f"{len(self.versi) + 1}.0"
        v = await self.admin.fetchval(
            "INSERT INTO versions (regulation_id, version_number, effective_date) VALUES ($1, $2, DATE '2026-01-01') RETURNING id",
            self.reg,
            nomor,
        )
        self.versi.append(v)
        if status == "BERJALAN":
            j = await self.admin.fetchval(
                "INSERT INTO index_jobs (version_id, status, attempts, started_at) VALUES ($1, 'BERJALAN', $2, "
                "now() - make_interval(mins => $3)) RETURNING id",
                v,
                attempts,
                menit_lalu or 0,
            )
        else:
            j = await self.admin.fetchval(
                "INSERT INTO index_jobs (version_id, attempts) VALUES ($1, $2) RETURNING id", v, attempts
            )
        self.job.append(j)
        return j, v

    async def baris(self, j):
        return await self.admin.fetchrow(
            "SELECT status::text AS status, attempts, failure_reason, started_at, finished_at FROM index_jobs WHERE id = $1",
            j,
        )

    async def bersihkan(self):
        if self.versi:
            await self.admin.execute("DELETE FROM document_chunks WHERE version_id = ANY($1)", self.versi)
            await self.admin.execute("DELETE FROM index_jobs WHERE version_id = ANY($1)", self.versi)
            await self.admin.execute("DELETE FROM versions WHERE id = ANY($1)", self.versi)
        if self.reg:
            await self.admin.execute("DELETE FROM regulations WHERE id = $1", self.reg)
        if self.kat:
            await self.admin.execute("DELETE FROM categories WHERE id = $1", self.kat)


def dengan_basis(uji):
    """Dekorator: jalankan `uji(basis, indexer)` dengan koneksi indexer + data sintetis yang dibersihkan."""

    async def jalan():
        admin = await asyncpg.connect(URL_UJI)
        indexer = await asyncpg.connect(URL_INDEXER)
        basis = Basis(admin)
        try:
            await basis.siapkan()
            await uji(basis, indexer)
        finally:
            await basis.bersihkan()
            await indexer.close()
            await admin.close()

    def pembungkus():
        asyncio.run(jalan())

    pembungkus.__name__ = uji.__name__
    return pytest.mark.integrasi(integrasi(pembungkus))


@dengan_basis
async def test_integrasi_ambil_menaikkan_attempts_dan_urut_created_at(basis, indexer):
    pertama, _ = await basis.pekerjaan()
    kedua, _ = await basis.pekerjaan()
    p = await antrean.ambil_pekerjaan(indexer)
    assert p.job_id == pertama and p.attempts == 1
    b = await basis.baris(pertama)
    assert b["status"] == "BERJALAN" and b["started_at"] is not None
    assert (await basis.baris(kedua))["status"] == "MENUNGGU"


@dengan_basis
async def test_integrasi_dua_pekerja_bersamaan_tidak_mengambil_baris_sama(basis, indexer):
    jobs = {(await basis.pekerjaan())[0] for _ in range(6)}
    koneksi = [await asyncpg.connect(URL_INDEXER) for _ in range(6)]
    try:
        diambil = await asyncio.gather(*(antrean.ambil_pekerjaan(c) for c in koneksi))
    finally:
        await asyncio.gather(*(c.close() for c in koneksi))
    ids = [p.job_id for p in diambil if p]
    assert len(ids) == len(set(ids)) == 6 and set(ids) == jobs  # tiap pekerja satu baris berbeda, tidak ada yang kosong
    assert await antrean.ambil_pekerjaan(indexer) is None  # antrean habis


@dengan_basis
async def test_integrasi_baris_terkunci_dilewati_bukan_ditunggu(basis, indexer):
    terkunci, _ = await basis.pekerjaan()
    bebas, _ = await basis.pekerjaan()
    async with basis.admin.transaction():
        await basis.admin.fetchrow("SELECT id FROM index_jobs WHERE id = $1 FOR UPDATE", terkunci)
        p = await asyncio.wait_for(antrean.ambil_pekerjaan(indexer), timeout=5)
    assert p.job_id == bebas


@dengan_basis
async def test_integrasi_basi_dipulihkan_dan_attempts_ke_3_jadi_gagal(basis, indexer):
    segar, _ = await basis.pekerjaan(status="BERJALAN", attempts=1, menit_lalu=2)
    basi1, _ = await basis.pekerjaan(status="BERJALAN", attempts=1, menit_lalu=20)
    basi2, _ = await basis.pekerjaan(status="BERJALAN", attempts=MAX_ATTEMPTS - 1, menit_lalu=20)
    habis, _ = await basis.pekerjaan(status="BERJALAN", attempts=MAX_ATTEMPTS, menit_lalu=20)
    dipulihkan, gagal = await antrean.pulihkan_basi(indexer)
    assert (dipulihkan, gagal) >= (2, 1)
    assert (await basis.baris(segar))["status"] == "BERJALAN"
    for j in (basi1, basi2):
        b = await basis.baris(j)
        assert b["status"] == "MENUNGGU" and b["started_at"] is None and b["finished_at"] is None
    b = await basis.baris(habis)
    assert b["status"] == "GAGAL" and b["failure_reason"] == ALASAN_PERCOBAAN_HABIS and b["finished_at"] is not None


@dengan_basis
async def test_integrasi_gagal_tidak_diambil_lagi_dan_tanpa_pesan_mentah(basis, indexer):
    j, _ = await basis.pekerjaan()
    p = await antrean.ambil_pekerjaan(indexer)
    assert p.job_id == j
    await antrean.tandai_gagal(indexer, j, "ekstraksi-kosong")
    b = await basis.baris(j)
    assert (b["status"], b["failure_reason"]) == ("GAGAL", "ekstraksi-kosong") and b["finished_at"] is not None
    assert await antrean.ambil_pekerjaan(indexer) is None
    with pytest.raises(PekerjaanTidakBerjalan):
        await antrean.tandai_gagal(indexer, j, "ekstraksi-kosong")  # sudah GAGAL: tidak ditimpa


@dengan_basis
async def test_integrasi_kembalikan_ke_menunggu_attempts_tidak_negatif(basis, indexer):
    j, _ = await basis.pekerjaan()
    await antrean.ambil_pekerjaan(indexer)  # attempts 1
    await antrean.kembalikan_ke_menunggu(indexer, j)
    b = await basis.baris(j)
    assert (b["status"], b["attempts"], b["started_at"]) == ("MENUNGGU", 0, None)
    j2, _ = await basis.pekerjaan(
        status="BERJALAN", attempts=0, menit_lalu=1
    )  # sudah 0: tetap 0, CHECK tidak dilanggar
    await antrean.kembalikan_ke_menunggu(indexer, j2)
    assert (await basis.baris(j2))["attempts"] == 0
    j3, _ = await basis.pekerjaan(status="BERJALAN", attempts=2, menit_lalu=1)
    await antrean.kembalikan_ke_menunggu(indexer, j3, kurangi_percobaan=False)
    assert (await basis.baris(j3))["attempts"] == 2


@dengan_basis
async def test_integrasi_selesaikan_mengganti_potongan_dan_menandai_selesai(basis, indexer):
    j, v = await basis.pekerjaan()
    await antrean.ambil_pekerjaan(indexer)
    await antrean.selesaikan(indexer, j, v, potongan(3))
    await antrean.ambil_pekerjaan(indexer)  # tidak ada apa-apa
    b = await basis.baris(j)
    assert b["status"] == "SELESAI" and b["failure_reason"] is None and b["finished_at"] is not None
    baris = await basis.admin.fetch(
        "SELECT ordinal, chunk_hash, embedding_model, vector_dims(embedding) AS dim FROM document_chunks "
        "WHERE version_id = $1 ORDER BY ordinal",
        v,
    )
    assert [r["ordinal"] for r in baris] == [0, 1, 2] and {r["dim"] for r in baris} == {768}
    assert {r["embedding_model"] for r in baris} == {MODEL}
    assert baris[0]["chunk_hash"] == chunk_hash(potongan(3)[0][0].content)


@dengan_basis
async def test_integrasi_selesaikan_ulang_mengganti_bukan_menambah(basis, indexer):
    j, v = await basis.pekerjaan()
    await antrean.ambil_pekerjaan(indexer)
    await antrean.selesaikan(indexer, j, v, potongan(5))
    await basis.admin.execute(
        "UPDATE index_jobs SET status = 'BERJALAN', finished_at = NULL WHERE id = $1", j
    )  # simulasi pemulihan manual
    await antrean.selesaikan(indexer, j, v, potongan(2))
    assert await basis.admin.fetchval("SELECT count(*) FROM document_chunks WHERE version_id = $1", v) == 2


@dengan_basis
async def test_integrasi_selesaikan_gagal_di_tengah_rollback_penuh(basis, indexer):
    j, v = await basis.pekerjaan()
    await antrean.ambil_pekerjaan(indexer)
    await antrean.selesaikan(indexer, j, v, potongan(2))  # potongan lama
    await basis.admin.execute("UPDATE index_jobs SET status = 'BERJALAN', finished_at = NULL WHERE id = $1", j)
    ganda = [
        potongan(3)[0],
        potongan(3)[1],
        (Potongan(1, "duplikat ordinal", None, 1, 1), vektor(5)),
    ]  # ordinal 1 dua kali
    with pytest.raises(asyncpg.UniqueViolationError):
        await antrean.selesaikan(indexer, j, v, ganda)
    ada = await basis.admin.fetch(
        "SELECT ordinal, content FROM document_chunks WHERE version_id = $1 ORDER BY ordinal", v
    )
    assert [(r["ordinal"], r["content"]) for r in ada] == [
        (i, potongan(2)[i][0].content) for i in range(2)
    ]  # potongan lama utuh
    assert (await basis.baris(j))["status"] == "BERJALAN"  # tidak SELESAI setengah jalan


@dengan_basis
async def test_integrasi_selesaikan_pada_job_bukan_berjalan_rollback_dan_tidak_menyentuh_potongan(basis, indexer):
    j, v = await basis.pekerjaan()  # masih MENUNGGU
    with pytest.raises(PekerjaanTidakBerjalan):
        await antrean.selesaikan(indexer, j, v, potongan(2))
    assert await basis.admin.fetchval("SELECT count(*) FROM document_chunks WHERE version_id = $1", v) == 0


@dengan_basis
async def test_integrasi_hak_peran_indexer_terbatas(basis, indexer):
    j, v = await basis.pekerjaan()
    with pytest.raises(asyncpg.InsufficientPrivilegeError):
        await indexer.execute("UPDATE versions SET change_summary = 'x' WHERE id = $1", v)
    with pytest.raises(asyncpg.InsufficientPrivilegeError):
        await indexer.execute("UPDATE index_jobs SET created_at = now() WHERE id = $1", j)
    with pytest.raises(asyncpg.InsufficientPrivilegeError):
        await indexer.fetchval("SELECT count(*) FROM audit_logs")
