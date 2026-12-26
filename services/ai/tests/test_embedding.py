import io
import json
import logging
import math
import traceback
from types import SimpleNamespace

import pytest
from google.genai import errors, types

from kyrion_indexer.embedding import (
    DIMENSI,
    MAKS_JEDA,
    MODEL,
    EmbeddingGagal,
    KlienEmbedding,
    KunciDitolak,
    KuotaEmbeddingHabis,
    teks_dokumen,
    teks_kueri,
)
from kyrion_indexer.log import NAMA_LOGGER, buat_logger
from kyrion_indexer.penggalan import Potongan

# Klien TIRUAN: tidak ada panggilan jaringan, tidak ada kunci API nyata. KUNCI_UJI sengaja ditanam di pesan galat.
KUNCI_UJI = "AIzaSy-KUNCI-SINTETIS-JANGAN-BOCOR"


def vektor(arah: int = 0, norma: float = 1.0) -> list[float]:
    v = [0.0] * DIMENSI
    v[arah % DIMENSI] = norma
    return v


def respons(*daftar: list[float]):
    return SimpleNamespace(embeddings=[SimpleNamespace(values=v) for v in daftar])


class KlienTiruan:
    """Memutar skenario: tiap panggilan mengembalikan respons atau melempar galat berikutnya."""

    def __init__(self, *skenario):
        self.skenario = list(skenario)
        self.panggilan: list[dict] = []
        self.models = self

    def embed_content(self, **kw):
        self.panggilan.append(kw)
        langkah = self.skenario.pop(0) if self.skenario else None
        if callable(langkah):
            langkah = langkah(kw)
        if isinstance(langkah, BaseException):
            raise langkah
        if langkah is None:  # bawaan: vektor sah per Content
            return respons(*[vektor(i) for i, _ in enumerate(kw["contents"])])
        return langkah


def galat_api(kode, retry_delay=None, pesan=KUNCI_UJI):
    detail = [{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": retry_delay}] if retry_delay else []
    return errors.APIError(kode, {"error": {"code": kode, "status": "X", "message": pesan, "details": detail}})


def jam_palsu(acak=0.0, rpm=6000, batch=16, tiruan=None):
    """Jam simulasi: tidur memajukan waktu, jadi pelambat rpm tidak menambah jeda di atas backoff/retryDelay."""
    waktu, tidur = [1e9], []

    def tidur_fn(detik):
        tidur.append(detik)
        waktu[0] += detik

    return KlienEmbedding(tiruan, rpm=rpm, batch=batch, tidur=tidur_fn, jam=lambda: waktu[0], acak=lambda: acak), tidur


def klien(tiruan, *, rpm=6000, batch=16):
    return jam_palsu(0.0, rpm, batch, tiruan)


def potongan(n, heading="BAB I JUDUL > Pasal 1 Isi"):
    return [Potongan(i, f"Pasal {i} isi sintetis", heading, 1, 1) for i in range(n)]


# (1) tiap potongan dibungkus Content sendiri; jumlah vektor dicek -------------------------------------


def test_tiap_potongan_dibungkus_content_sendiri_dengan_model_dan_dimensi():
    tiruan = KlienTiruan()
    hasil = klien(tiruan)[0].embed(potongan(3))
    kw = tiruan.panggilan[0]
    assert kw["model"] == MODEL == "gemini-embedding-2"
    assert len(kw["contents"]) == 3 and all(isinstance(c, types.Content) and len(c.parts) == 1 for c in kw["contents"])
    assert [c.parts[0].text for c in kw["contents"]] == [
        teks_dokumen("BAB I JUDUL > Pasal 1 Isi", f"Pasal {i} isi sintetis") for i in range(3)
    ]
    assert kw["config"].output_dimensionality == 768
    assert len(hasil) == 3 and all(len(v) == 768 for v in hasil)


def test_jumlah_vektor_beda_dari_jumlah_potongan_adalah_galat_permanen():
    gabungan = KlienTiruan(respons(vektor()))  # perilaku jebakan: satu embedding gabungan untuk 3 input
    with pytest.raises(EmbeddingGagal) as g:
        klien(gabungan)[0].embed(potongan(3))
    assert (g.value.kode, g.value.sementara) == ("embedding-tidak-valid", False)
    assert len(gabungan.panggilan) == 1  # tidak diulang


def test_batch_dipecah_urutan_dipertahankan_dan_daftar_kosong_tanpa_panggilan():
    tiruan = KlienTiruan()
    k, _ = klien(tiruan, batch=2)
    assert k.embed([]) == []
    hasil = k.embed(potongan(5))
    assert [len(c["contents"]) for c in tiruan.panggilan] == [2, 2, 1] and len(hasil) == 5


# (2) format teks ------------------------------------------------------------------------------------


def test_format_dokumen_dan_kueri():
    assert teks_dokumen("BAB II X > Pasal 3 Y", "isi") == "title: BAB II X > Pasal 3 Y | text: isi"
    assert teks_dokumen(None, "isi") == "title: none | text: isi"
    assert teks_dokumen("", "isi") == "title: none | text: isi"
    assert teks_kueri("kapan batas cuti?") == "task: search result | query: kapan batas cuti?"


# (3) dimensi dan norma ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "buruk",
    [
        vektor()[:767],  # dimensi kurang
        vektor() + [0.0],  # dimensi lebih
        vektor(norma=1.2),  # norma jauh dari 1
        vektor(norma=0.0),  # vektor nol
        [float("nan")] + [0.0] * 767,
        [float("inf")] + [0.0] * 767,
        [1] + [0] * 767,  # bukan float
    ],
)
def test_dimensi_norma_atau_nilai_tidak_sah_ditolak_permanen(buruk):
    with pytest.raises(EmbeddingGagal) as g:
        klien(KlienTiruan(respons(buruk)))[0].embed(potongan(1))
    assert (g.value.kode, g.value.sementara) == ("embedding-tidak-valid", False)


def test_norma_dalam_toleransi_diterima():
    v = vektor(norma=1.005)
    assert abs(math.sqrt(sum(x * x for x in v)) - 1) < 0.01
    assert klien(KlienTiruan(respons(v)))[0].embed(potongan(1)) == [v]


# (4) 429: retryDelay, lalu backoff -------------------------------------------------------------------


def test_429_dengan_retry_delay_menunggu_selama_itu_lalu_berhasil():
    k, tidur = klien(KlienTiruan(galat_api(429, "34s"), galat_api(429, "7.5s"), None))
    assert len(k.embed(potongan(1))) == 1
    assert tidur == [34.0, 7.5]


def test_429_tanpa_retry_delay_memakai_backoff_eksponensial():
    k, tidur = klien(KlienTiruan(galat_api(429), galat_api(429), galat_api(429), None))
    k.embed(potongan(1))
    assert tidur == [5.0, 10.0, 20.0]


def test_backoff_memakai_jitter_dan_5xx_dan_galat_jaringan_diulang():
    k, tidur = jam_palsu(1.0, tiruan=KlienTiruan(galat_api(503), TimeoutError("x"), None))
    k.embed(potongan(1))
    assert tidur == [6.0, 12.0]  # 5 dan 10 detik, masing-masing + jitter 20 persen


def test_retry_delay_di_atas_batas_tidak_ditunggu_dan_pekerjaan_kembali_ke_antrean():
    tiruan = KlienTiruan(galat_api(429, f"{int(MAKS_JEDA) + 1}s"))
    k, tidur = klien(tiruan)
    with pytest.raises(EmbeddingGagal) as g:
        k.embed(potongan(1))
    assert (g.value.kode, g.value.sementara) == ("embedding-berulang-gagal", True)
    assert tidur == [] and len(tiruan.panggilan) == 1


def test_gagal_terus_berhenti_setelah_percobaan_habis_dan_sementara():
    tiruan = KlienTiruan(*[galat_api(429)] * 10)
    k, tidur = klien(tiruan)
    with pytest.raises(EmbeddingGagal) as g:
        k.embed(potongan(1))
    assert (g.value.kode, g.value.sementara) == ("embedding-berulang-gagal", True)
    assert len(tiruan.panggilan) == 4 and tidur == [5.0, 10.0, 20.0]


def test_4xx_selain_429_permanen_tanpa_ulang():
    tiruan = KlienTiruan(galat_api(400))
    with pytest.raises(EmbeddingGagal) as g:
        klien(tiruan)[0].embed(potongan(1))
    assert (g.value.kode, g.value.sementara) == ("embedding-tidak-valid", False) and len(tiruan.panggilan) == 1


def test_pelambat_rpm_menjeda_antar_panggilan():
    tidur: list[float] = []
    k = KlienEmbedding(KlienTiruan(), rpm=10, batch=1, tidur=tidur.append, jam=lambda: 100.0, acak=lambda: 0.0)
    k.embed(potongan(3))
    assert tidur == [6.0, 6.0]  # 60/10 detik antar panggilan; panggilan pertama langsung


# (5) kunci API tidak pernah muncul ------------------------------------------------------------------


def test_kunci_api_tidak_muncul_di_log_pesan_atau_traceback():
    aliran = io.StringIO()
    buat_logger(aliran)
    try:
        k, _ = klien(KlienTiruan(galat_api(429), galat_api(503), ConnectionError(KUNCI_UJI), *[galat_api(500)] * 4))
        with pytest.raises(EmbeddingGagal) as g:
            k.embed(potongan(1))
    finally:
        logging.getLogger(NAMA_LOGGER).handlers.clear()
    keluaran = aliran.getvalue()
    assert keluaran and KUNCI_UJI not in keluaran
    assert all(
        set(json.loads(b)) <= {"waktu", "tingkat", "peristiwa", "kode", "percobaan", "galat"}
        for b in keluaran.splitlines()
    )
    assert KUNCI_UJI not in str(g.value) and KUNCI_UJI not in repr(g.value)
    assert KUNCI_UJI not in "".join(traceback.format_exception(g.value))
    assert g.value.__cause__ is None and g.value.__suppress_context__


@pytest.mark.parametrize("kode", [401, 403])
def test_kunci_ditolak_tidak_diulang_dan_tidak_membocorkan_kunci(kode):
    tiruan = KlienTiruan(galat_api(kode))
    k, tidur = klien(tiruan)
    with pytest.raises(KunciDitolak) as g:
        k.embed(potongan(1))
    assert g.value.kode == "embedding-kunci-ditolak" and not isinstance(g.value, EmbeddingGagal)
    assert len(tiruan.panggilan) == 1 and tidur == []
    assert KUNCI_UJI not in "".join(traceback.format_exception(g.value)) + str(g.value.args) + repr(g.value)
    assert g.value.__cause__ is None and g.value.__suppress_context__


def test_400_tetap_embedding_tidak_valid_bukan_kunci_ditolak():
    with pytest.raises(EmbeddingGagal) as g:
        klien(KlienTiruan(galat_api(400)))[0].embed(potongan(1))
    assert g.value.kode == "embedding-tidak-valid"


def test_galat_transport_dikenal_diulang_termasuk_httpx2():
    httpx2 = pytest.importorskip("httpx2")
    for galat in (httpx2.ConnectError("x"), httpx2.ReadTimeout("x"), httpx2.ReadError("x"), ConnectionResetError("x")):
        tiruan = KlienTiruan(galat, None)
        k, tidur = klien(tiruan)
        assert len(k.embed(potongan(1))) == 1 and len(tiruan.panggilan) == 2 and tidur == [5.0]


@pytest.mark.parametrize("galat", [ValueError(KUNCI_UJI), TypeError("x"), KeyError("x")])
def test_galat_non_transport_naik_langsung_tanpa_diulang(galat):
    tiruan = KlienTiruan(galat, None)
    k, tidur = klien(tiruan)
    with pytest.raises(type(galat)):
        k.embed(potongan(1))
    assert len(tiruan.panggilan) == 1 and tidur == []


def test_parameter_tidak_sah():
    with pytest.raises(ValueError):
        KlienEmbedding(KlienTiruan(), rpm=0, batch=1)
    with pytest.raises(ValueError):
        KlienEmbedding(KlienTiruan(), rpm=1, batch=0)


def test_embed_kueri_memasang_awalan_sekali_tanpa_awalan_dokumen_dengan_batas_waktu():
    tiruan = KlienTiruan()
    k, _ = klien(tiruan)
    assert k.embed_kueri("batas cuti?") == vektor(0)
    ((panggilan),) = tiruan.panggilan
    assert [c.parts[0].text for c in panggilan["contents"]] == ["task: search result | query: batas cuti?"]
    assert panggilan["config"].output_dimensionality == DIMENSI
    assert panggilan["config"].http_options.timeout == 10_000


@pytest.mark.parametrize(
    ("kode", "kelas"), [(429, KuotaEmbeddingHabis), (401, KunciDitolak), (503, EmbeddingGagal), (400, EmbeddingGagal)]
)
def test_embed_kueri_satu_percobaan_tanpa_tidur(kode, kelas):
    tiruan = KlienTiruan(galat_api(kode, "1s"), None)
    k, tidur = klien(tiruan, rpm=1)
    with pytest.raises(kelas) as info:
        k.embed_kueri("x")
    assert type(info.value) is kelas and KUNCI_UJI not in str(info.value)
    assert len(tiruan.panggilan) == 1 and tidur == []


def test_embed_kueri_memvalidasi_vektor():
    k, _ = klien(KlienTiruan(respons(vektor(norma=2.0))))
    with pytest.raises(EmbeddingGagal):
        k.embed_kueri("x")


def test_404_embedding_adalah_galat_permanen_bukan_kunci_ditolak():
    """Hanya penyalin gambar yang memperlakukan 404 sebagai model tidak ditemukan."""
    with pytest.raises(EmbeddingGagal) as g:
        klien(KlienTiruan(galat_api(404)))[0].embed(potongan(1))
    assert (g.value.kode, g.value.sementara) == ("embedding-tidak-valid", False)
