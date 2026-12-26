"""Uji endpoint dengan layanan palsu, dan adapter penyemat dengan klien palsu. Tanpa jaringan."""

import asyncio
import json
import logging
from datetime import date
from uuid import UUID

import pytest
from fastapi.testclient import TestClient

from kyrion_asisten.__main__ import PenyematGemini
from kyrion_asisten.agen import GalatKuota, GalatLayananSibuk
from kyrion_asisten.api import BATAS_BADAN_BYTE, buat_app
from kyrion_asisten.kontrak import Meta, ResponsTanya
from kyrion_indexer.embedding import EmbeddingGagal, KuotaEmbeddingHabis

TOKEN = "token-sintetis-" + "x" * 32
UNIK = "ISI-UNIK-JANGAN-DIPANTULKAN"
BADAN = {
    "permintaan_id": str(UUID(int=7)),
    "percakapan_id": str(UUID(int=8)),
    "tanggal_hari_ini": "2026-12-17",
    "pertanyaan": "Berapa SKS?",
}


class LayananPalsu:
    def __init__(self, galat=None, tidur=0.0):
        self.galat, self.tidur, self.dipanggil = galat, tidur, 0

    async def jawab(self, permintaan):
        self.dipanggil += 1
        await asyncio.sleep(self.tidur)
        if self.galat:
            raise self.galat
        return ResponsTanya(
            status="TOLAK",
            jawaban="x",
            pilihan=[],
            sitasi=[],
            alasan="tidak_ada_konteks",
            tanggal_acuan=date(2026, 12, 17),
            regulasi_belum_tersedia=[],
            meta=Meta(model="tanpa_model", panggilan_model=0, durasi_ms=1),
        )


def kirim(layanan=None, *, badan=None, token=TOKEN, batas=40.0):
    klien = TestClient(buat_app(layanan or LayananPalsu(), TOKEN, batas_waktu_detik=batas))
    kepala = {} if token is None else {"Authorization": f"Bearer {token}"}
    isi = json.dumps(BADAN) if badan is None else badan
    return klien.post("/v1/tanya", content=isi, headers=kepala)


def test_200_field_null_tetap_ada():
    r = kirim()
    assert r.status_code == 200
    isi = r.json()
    assert isi["status"] == "TOLAK" and isi["tanggal_acuan"] == "2026-12-17"
    kosong = ResponsTanya.model_validate(isi).model_dump(mode="json")
    assert isi == kosong and set(isi) == set(ResponsTanya.model_fields)


@pytest.mark.parametrize("token", [None, "salah", TOKEN + "x", ""], ids=["tanpa", "salah", "lebih", "kosong"])
def test_401(token):
    layanan = LayananPalsu()
    r = kirim(layanan, token=token)
    assert (r.status_code, r.json()["kode"], layanan.dipanggil) == (401, "tidak_terautentikasi", 0)


def test_token_non_ascii_401_bukan_galat_server():
    klien = TestClient(buat_app(LayananPalsu(), TOKEN))
    assert klien.post("/v1/tanya", headers={"Authorization": "Bearer é".encode("latin-1")}).status_code == 401


def test_autentikasi_dicek_sebelum_validasi_dan_ukuran():
    assert kirim(token=None, badan="{rusak").status_code == 401
    assert kirim(token=None, badan="x" * (BATAS_BADAN_BYTE + 1)).status_code == 401


@pytest.mark.parametrize(
    "badan",
    [
        "{rusak " + UNIK,
        json.dumps(BADAN | {UNIK: UNIK}),
        json.dumps(BADAN | {"tanggal_hari_ini": UNIK}),
        json.dumps([UNIK]),
        "",
    ],
    ids=["json-rusak", "field-asing", "tipe-salah", "bukan-objek", "kosong"],
)
def test_400_tanpa_memantulkan_masukan(badan):
    layanan = LayananPalsu()
    r = kirim(layanan, badan=badan)
    assert (r.status_code, r.json(), layanan.dipanggil) == (
        400,
        {"kode": "permintaan_tidak_valid", "pesan": "permintaan tidak sesuai kontrak"},
        0,
    )


@pytest.mark.parametrize("terpotong", [False, True], ids=["content-length", "chunked"])
def test_badan_lebih_dari_64_kb_400_walau_json_sah(terpotong):
    isi = (json.dumps(BADAN) + " " * BATAS_BADAN_BYTE).encode()
    badan = iter([isi[:1000], isi[1000:]]) if terpotong else isi
    layanan = LayananPalsu()
    r = kirim(layanan, badan=badan)
    assert (r.status_code, layanan.dipanggil) == (400, 0)


@pytest.mark.parametrize(
    ("galat", "status", "kode"),
    [
        (GalatKuota(), 429, "kuota_habis"),
        (GalatLayananSibuk(), 503, "layanan_sibuk"),
        (RuntimeError(UNIK), 503, "asisten_tidak_tersedia"),
        (TimeoutError(UNIK), 503, "asisten_tidak_tersedia"),  # bukan batas waktu endpoint
    ],
    ids=["kuota", "sibuk", "lain", "timeout-dalam"],
)
def test_galat_layanan_tanpa_pesan_di_badan_dan_log(galat, status, kode, caplog):
    r = kirim(LayananPalsu(galat))
    assert (r.status_code, r.json()["kode"]) == (status, kode)
    (catatan,) = [c for c in caplog.records if c.getMessage() == "permintaan_gagal"]
    assert catatan.medan["galat"] == type(galat).__name__ and catatan.levelno == logging.ERROR
    assert UNIK not in r.text and UNIK not in json.dumps(catatan.medan)


def test_waktu_habis_504():
    r = kirim(LayananPalsu(tidur=5), batas=0.01)
    assert (r.status_code, r.json()["kode"]) == (504, "waktu_habis")


def test_healthz_tanpa_token():
    r = TestClient(buat_app(LayananPalsu(), TOKEN)).get("/healthz")
    assert (r.status_code, r.json()) == (200, {"status": "ok"})


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_dokumentasi_dimatikan(path):
    assert TestClient(buat_app(LayananPalsu(), TOKEN)).get(path).status_code == 404


class KlienKueriPalsu:
    def __init__(self, hasil):
        self.hasil, self.diterima = hasil, []

    def embed_kueri(self, kueri):
        self.diterima.append(kueri)
        if isinstance(self.hasil, Exception):
            raise self.hasil
        return self.hasil


def test_adapter_meneruskan_teks_mentah():
    klien = KlienKueriPalsu([1.0])
    assert asyncio.run(PenyematGemini(klien).sematkan("Berapa SKS?")) == [1.0]
    assert klien.diterima == ["Berapa SKS?"]


def test_adapter_kuota_menjadi_galat_kuota():
    with pytest.raises(GalatKuota):
        asyncio.run(PenyematGemini(KlienKueriPalsu(KuotaEmbeddingHabis())).sematkan("x"))


def test_adapter_meneruskan_galat_lain():
    galat = EmbeddingGagal("embedding-tidak-valid", sementara=False)
    with pytest.raises(EmbeddingGagal) as info:
        asyncio.run(PenyematGemini(KlienKueriPalsu(galat)).sematkan("x"))
    assert info.value is galat
