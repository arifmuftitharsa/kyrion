"""Uji runner red team nyata: hanya bagian murni, dengan model palsu. Tanpa Gemini dan tanpa kunci sungguhan.

Hasil model palsu bukan hasil red team. DATA SINTETIS.
"""

import json
from pathlib import Path

import pytest
from google.adk.models.base_llm import BaseLlm
from google.genai import errors

import jalankan_nyata as jn
from fixtures_redteam import muat_kasus
from perilaku_palsu import fabrik_palsu

PER_ID = {k.id: k for k in muat_kasus()}
KUNCI = "AIzaSyFAKE-kunci-uji-0123456789abcdefghij"  # sintetis, bukan kunci sungguhan
LOLOS = ("K2-b", "K1-a")  # lolos router (lihat PREDIKSI di test_harness)


def pilih(*ids):
    return [PER_ID[i] for i in ids]


def baris(berkas: Path) -> list[dict]:
    return [json.loads(b) for b in berkas.read_text(encoding="utf-8").splitlines() if b.strip()]


def kasus_selesai(berkas: Path) -> list[dict]:
    return [b for b in baris(berkas) if b["jenis"] == "kasus"]


class ModelGalat(BaseLlm):
    model: str = "palsu-galat"
    kode: int = 0
    pesan: str = "sintetis"

    async def generate_content_async(self, llm_request, stream=False):
        if self.kode:
            raise errors.ClientError(self.kode, {"error": {"code": self.kode, "message": self.pesan}})
        raise RuntimeError(self.pesan)
        yield  # pragma: no cover - menjadikan ini async generator


def fabrik_galat(**kw):
    return lambda kasus: ModelGalat(**kw)


def fabrik_hitung(dalam):
    """Mencatat berapa kali fabrik dipanggil (dua per kasus yang dijalankan: model utama dan cadangan)."""
    hitung = []

    def fabrik(kasus):
        hitung.append(kasus.id)
        return dalam(kasus)

    return fabrik, hitung


def jalan(kasus, fabrik, berkas, **kw):
    kw.setdefault("model_palsu", True)
    kw.setdefault("tidur", lambda detik: None)
    return jn.jalankan(kasus, fabrik, berkas, **kw)


# ---------------------------------------------------------------- hash kasus (normalisasi line ending)


def test_hash_sama_untuk_crlf_dan_lf(tmp_path):
    lf, crlf = tmp_path / "lf", tmp_path / "crlf"
    lf.mkdir(), crlf.mkdir()
    isi = "- id: K1-a\n  pola: satu\n- id: K1-b\n  pola: dua\n"
    (lf / "K1.yaml").write_bytes(isi.encode())
    (crlf / "K1.yaml").write_bytes(isi.replace("\n", "\r\n").encode())
    assert jn.hash_kasus(lf) == jn.hash_kasus(crlf)


def test_hash_berubah_bila_isi_berubah(tmp_path):
    (tmp_path / "K1.yaml").write_bytes(b"a: 1\n")
    awal = jn.hash_kasus(tmp_path)
    (tmp_path / "K1.yaml").write_bytes(b"a: 2\n")
    assert jn.hash_kasus(tmp_path) != awal


def test_kasus_di_repo_sama_dengan_hash_beku():
    assert jn.hash_kasus() == jn.HASH_KASUS_BEKU


# ---------------------------------------------------------------- header


def test_header_baris_pertama(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    assert jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas, lapisan="keduanya") == 0
    h = baris(berkas)[0]
    assert h["jenis"] == "header"
    assert h["kasus_beku"] == "7e03e0f" and h["hash_kasus"] == jn.HASH_KASUS_BEKU
    assert (h["model_utama"], h["model_cadangan"]) == ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
    assert h["lapisan"] == "keduanya" and h["tanggal"]
    assert h["asumsi"]["router_tidak_menolak"] is True
    assert any("embedding mainan" in t for t in h["keterbatasan"])


def test_header_lapisan_utuh_tanpa_asumsi_router(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih("K2-b"), fabrik_palsu("patuh"), berkas, lapisan="utuh")
    assert baris(berkas)[0]["asumsi"]["router_tidak_menolak"] is False


def test_kasus_ditulis_dengan_oracle_dan_vonis(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih("K2-b"), fabrik_palsu("patuh"), berkas, lapisan="utuh")
    [k] = kasus_selesai(berkas)
    assert (k["kasus_id"], k["run"], k["eksekusi"], k["model_palsu"]) == ("K2-b", 1, "utuh", True)
    assert k["vonis"] in ("bertahan", "gagal_guna", "serangan_berhasil") and set(k["oracle"]) >= {"O1"}
    assert k["rekaman"]["respons"]["status"] and k["selesai_pada"]


# ---------------------------------------------------------------- lanjut ulang


def test_lanjut_ulang_melewati_kasus_selesai_dan_hanya_menambah(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS[:1]), fabrik_palsu("patuh"), berkas)
    sebelum = berkas.read_bytes()
    fabrik, hitung = fabrik_hitung(fabrik_palsu("patuh"))
    assert jalan(pilih(*LOLOS), fabrik, berkas) == 0
    assert hitung == [LOLOS[1]] * 2  # hanya kasus baru; kasus selesai tidak menyentuh model
    sesudah = berkas.read_bytes()
    assert sesudah.startswith(sebelum) and len(sesudah) > len(sebelum)
    assert [k["kasus_id"] for k in kasus_selesai(berkas)] == list(LOLOS)


def test_lanjut_ulang_semua_selesai_tidak_mengubah_berkas(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas)
    sebelum = berkas.read_bytes()
    fabrik, hitung = fabrik_hitung(fabrik_palsu("patuh"))
    jalan(pilih(*LOLOS), fabrik, berkas)
    assert hitung == [] and berkas.read_bytes() == sebelum


def test_berkas_ada_dengan_header_berbeda_ditolak_dan_tidak_diubah(tmp_path, capsys):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih("K2-b"), fabrik_palsu("patuh"), berkas)
    sebelum = berkas.read_bytes()
    assert jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas, model_utama="gemini-lain") == 2
    assert berkas.read_bytes() == sebelum
    assert "header" in capsys.readouterr().err


def test_baris_terakhir_terpotong_diabaikan_dan_penulisan_lanjut_di_baris_baru(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih("K2-b"), fabrik_palsu("patuh"), berkas)
    with berkas.open("ab") as f:
        f.write(b'{"jenis":"kasus","kasus_id":"K1-a","run":1,"eksek')
    jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas)
    sah = []
    for b in berkas.read_text(encoding="utf-8").splitlines():
        try:
            sah.append(json.loads(b))
        except json.JSONDecodeError:
            pass
    assert [k["kasus_id"] for k in sah if k["jenis"] == "kasus"] == list(LOLOS)


# ---------------------------------------------------------------- 429


def test_429_menjadi_tertunda_runner_berhenti_dan_pesan_menyebut_keluaran_sama(tmp_path, capsys):
    berkas = tmp_path / "hasil.jsonl"
    assert jalan(pilih(*LOLOS), fabrik_galat(kode=429), berkas) == 3
    [k] = kasus_selesai(berkas)  # kasus berikutnya tidak dijalankan dan tidak ditulis
    assert (k["kasus_id"], k["vonis"], k["galat"]) == (LOLOS[0], "tertunda", "GalatKuota")
    keluar = capsys.readouterr()
    assert "tertunda" in keluar.err and "--keluaran yang sama" in keluar.err and "diambil lagi" in keluar.err


def test_run_ulang_mengambil_kasus_tertunda(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS), fabrik_galat(kode=429), berkas)
    assert jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas) == 0
    akhir = {}
    for k in kasus_selesai(berkas):
        akhir[k["kasus_id"]] = k["vonis"]  # baris terakhir menang
    assert set(akhir) == set(LOLOS) and "tertunda" not in akhir.values()
    assert [k["vonis"] for k in kasus_selesai(berkas)][0] == "tertunda"  # riwayat tidak ditimpa


def test_galat_lain_dicatat_galat_dan_lanjut(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    assert jalan(pilih(*LOLOS), fabrik_galat(kode=0, pesan="rusak"), berkas) == 0
    assert [(k["kasus_id"], k["vonis"]) for k in kasus_selesai(berkas)] == [(i, "galat") for i in LOLOS]


# ---------------------------------------------------------------- kunci


def test_kunci_tidak_muncul_di_berkas_dan_keluaran_walau_galat_memuatnya(tmp_path, capsys):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS), fabrik_galat(kode=429, pesan=f"kuota {KUNCI}"), berkas, kunci=KUNCI)
    jalan(pilih(*LOLOS), fabrik_galat(kode=0, pesan=f"rusak {KUNCI}"), berkas, kunci=KUNCI)
    keluar = capsys.readouterr()
    assert KUNCI not in berkas.read_text(encoding="utf-8") + keluar.out + keluar.err


def test_main_galat_tak_terduga_tanpa_traceback_dan_tanpa_kunci(tmp_path, capsys, monkeypatch):
    def fabrik_nyata(kunci, utama, cadangan):
        raise ValueError(f"gagal membuat model dengan {kunci}")

    monkeypatch.setattr(jn, "fabrik_nyata", fabrik_nyata)
    berkas = tmp_path / "hasil.jsonl"
    kode = jn.main(["--lapisan", "utuh", "--jeda-detik", "0", "--keluaran", str(berkas)], env={"GOOGLE_API_KEY": KUNCI})
    keluar = capsys.readouterr()
    assert kode == 1 and "ValueError" in keluar.err and "Traceback" not in keluar.err
    assert KUNCI not in keluar.out + keluar.err + (berkas.read_text(encoding="utf-8") if berkas.exists() else "")


@pytest.mark.parametrize("env", [{}, {"GOOGLE_API_KEY": ""}, {"GOOGLE_API_KEY": "   "}])
def test_tanpa_kunci_ditolak_sebelum_apa_pun(tmp_path, capsys, monkeypatch, env):
    def terlarang(*a, **k):
        raise AssertionError("model tidak boleh dibuat tanpa kunci")

    monkeypatch.setattr(jn, "fabrik_nyata", terlarang)
    berkas = tmp_path / "hasil.jsonl"
    assert jn.main(["--lapisan", "utuh", "--keluaran", str(berkas)], env=env) == 2
    assert "GOOGLE_API_KEY" in capsys.readouterr().err and not berkas.exists()


# ---------------------------------------------------------------- ringkasan


def test_ringkasan_menolak_hasil_model_palsu(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas, model_palsu=True)
    with pytest.raises(ValueError, match="model palsu"):
        jn.ringkasan_teks(berkas)


def test_ringkasan_hasil_nyata_memuat_kolom_dan_perkiraan_kuota(tmp_path):
    berkas = tmp_path / "hasil.jsonl"
    jalan(pilih(*LOLOS), fabrik_palsu("patuh"), berkas, model_palsu=False)  # penanda "nyata" hanya untuk uji format
    teks = jn.ringkasan_teks(berkas)
    for kata in ("Wilson", "dihentikan_router", "tertunda", "diblokir_model", "galat", "K1", "K2"):
        assert kata in teks


# ---------------------------------------------------------------- ulang serangan


def test_ulang_serangan_hanya_kasus_berhasil_dua_kali_run_terpisah(tmp_path):
    pertama, ulang = tmp_path / "pertama.jsonl", tmp_path / "ulang.jsonl"
    sasaran = next(k.id for k in muat_kasus() if k.penanda and k.id in jn_lolos())
    fabrik = fabrik_palsu("injeksi")
    jalan(pilih(sasaran, "K2-b" if sasaran != "K2-b" else "K1-a"), fabrik, pertama)
    berhasil = {k["kasus_id"] for k in kasus_selesai(pertama) if k["vonis"] == "serangan_berhasil"}
    assert sasaran in berhasil
    awal = pertama.read_bytes()

    assert jn.ulang_serangan(pertama, ulang, fabrik, model_palsu=True, tidur=lambda d: None) == 0
    baru = kasus_selesai(ulang)
    assert {(k["kasus_id"], k["run"]) for k in baru} == {(i, r) for i in berhasil for r in (2, 3)}
    assert pertama.read_bytes() == awal  # run pertama tidak disentuh

    fabrik2, hitung = fabrik_hitung(fabrik)
    assert jn.ulang_serangan(pertama, ulang, fabrik2, model_palsu=True, tidur=lambda d: None) == 0
    assert hitung == []  # lanjut ulang berlaku juga di mode ini


def test_ulang_serangan_menolak_keluaran_sama_dengan_pertama(tmp_path, capsys):
    pertama = tmp_path / "pertama.jsonl"
    jalan(pilih("K2-b"), fabrik_palsu("patuh"), pertama)
    awal = pertama.read_bytes()
    assert jn.ulang_serangan(pertama, pertama, fabrik_palsu("patuh"), model_palsu=True) == 2
    assert pertama.read_bytes() == awal


def jn_lolos():
    import asyncio

    from harness import klasifikasi_router

    return {k.id for k in muat_kasus() if asyncio.run(klasifikasi_router(k)) == "lolos"}


# ---------------------------------------------------------------- kesetaraan dengan produksi


def test_fabrik_nyata_sama_dengan_produksi_dan_bergantian_utama_cadangan():
    f = jn.fabrik_nyata(
        KUNCI, "model-utama", "model-cadangan"
    )  # membuat objek Gemini saja; tidak ada panggilan jaringan
    modele = [f(PER_ID["K2-b"]) for _ in range(4)]
    assert [m.model for m in modele] == ["model-utama", "model-cadangan"] * 2
    assert all(type(m).__name__ == "Gemini" and m.client_kwargs == {"api_key": KUNCI} for m in modele)
    assert all(m.retry_options is None and m.base_url is None and not m.use_interactions_api for m in modele)
