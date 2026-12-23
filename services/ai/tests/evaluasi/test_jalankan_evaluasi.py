"""Runner evaluasi dengan tiruan: tanpa jaringan, Gemini, atau DB. DATA SINTETIS."""

import json

import pytest
from google.genai import errors

import jalankan_evaluasi
from jalankan_evaluasi import main
from kyrion_asisten.__main__ import PenyematGemini
from kyrion_asisten.router import AMBANG_JARAK
from kyrion_indexer.embedding import KlienEmbedding
from palsu_evaluasi import DbPalsu, ModelSkrip, RepoPalsu, blok, pembuka, tulis_soal

KUNCI = "AIza" + "x" * 35
DSN = "postgresql://pengguna:rahasia-db@localhost:5432/kyrion_eval"
ENV = {"GOOGLE_API_KEY": KUNCI, "KYRION_AGENT_DB_URL": DSN}
SOAL = [blok("ISI-01"), blok("ISI-02")]


@pytest.fixture(autouse=True)
def commit_tetap(monkeypatch):
    # image CI (python slim) tidak punya git
    monkeypatch.setattr(jalankan_evaluasi, "_commit", lambda: "a" * 40)


class Lari:
    """Satu folder kerja: soal, keluaran, dan jeda yang direkam."""

    def __init__(self, tmp_path, soal=SOAL):
        self.soal = tulis_soal(tmp_path / "soal", soal)
        self.keluaran = tmp_path / "hasil.jsonl"
        self.buta = tmp_path / "hasil.jsonl.buta.jsonl"
        self.jeda: list[float] = []

    def __call__(self, *argv, env=ENV, **palsu) -> int:
        return main(["jalan", "--keluaran", str(self.keluaran), "--soal", str(self.soal), *argv], env,
                    buka=pembuka(**palsu), tidur=self.jeda.append)

    def baris(self, berkas=None) -> list[dict]:
        teks = (berkas or self.keluaran).read_text(encoding="utf-8")
        return [json.loads(b) for b in teks.splitlines()]


@pytest.mark.parametrize("env", [{}, {"KYRION_AGENT_DB_URL": DSN}, {"GOOGLE_API_KEY": "  "},
                                 {"GOOGLE_API_KEY_FILE": "x", "KYRION_AGENT_DB_URL": DSN},
                                 {"GOOGLE_API_KEY": KUNCI},
                                 {"GOOGLE_API_KEY": KUNCI, "KYRION_AGENT_DB_URL": "mysql://x"}])
def test_konfigurasi_kurang_keluar_2_tanpa_berkas(tmp_path, env):
    lari = Lari(tmp_path)
    assert lari(env=env) == 2
    assert not lari.keluaran.exists() and not lari.buta.exists()


def test_soal_tidak_valid_keluar_2_tanpa_berkas(tmp_path):
    lari = Lari(tmp_path, [blok(diverifikasi_oleh="")])
    assert lari() == 2
    assert not lari.keluaran.exists()


@pytest.mark.parametrize("db", [DbPalsu(versi=()), DbPalsu(versi=("0023/UP-R",))])
def test_preflight_gagal_keluar_2_tanpa_berkas(tmp_path, db):
    lari = Lari(tmp_path)
    assert lari(db=db) == 2
    assert not lari.keluaran.exists() and not lari.buta.exists()


def test_header_dan_baris_soal(tmp_path):
    lari = Lari(tmp_path)
    assert lari("--hari-ini", "2026-12-21", "--seed", "7") == 0
    header, *baris = lari.baris()
    assert set(header) == {"jenis", "skema", "waktu_mulai", "commit", "hash_soal", "jumlah_soal", "model_utama",
                           "model_cadangan", "ambang_jarak", "k_potongan", "hari_ini", "seed_buta"}
    assert header["jumlah_soal"] == 2 and header["seed_buta"] == 7 and header["hari_ini"] == "2026-12-21"
    assert header["ambang_jarak"] == AMBANG_JARAK and header["k_potongan"] == 5 and len(header["commit"]) == 40
    assert header["model_utama"] == "gemini-3.5-flash-lite"
    assert [b["id"] for b in baris] == ["ISI-01", "ISI-02"]
    b = baris[0]
    assert set(b) == {"jenis", "id", "kategori", "heldout", "selesai_pada", "jawaban", "status", "alasan", "sitasi",
                      "model_dipakai", "panggilan_model", "token", "latensi_ms", "langkah_alat", "panggilan_alat",
                      "penilaian", "galat"}
    assert b["status"] == "JAWABAN" and b["galat"] is None and b["model_dipakai"] == "utama-palsu"
    assert b["sitasi"][0]["versi"] == "2025" and b["sitasi"][0]["page_start"] == 9
    assert b["penilaian"]["sitasi_sah"] is True
    assert b["panggilan_model"] == 1 and b["token"] == {"masukan": 100, "keluaran": 20, "total": 120}


def test_token_dijumlahkan_dan_alat_dicatat(tmp_path):
    lari = Lari(tmp_path)
    assert lari(utama=ModelSkrip(skrip="cari")) == 0
    for b in lari.baris()[1:]:  # per soal, tidak menumpuk
        assert b["panggilan_model"] == 2 and b["token"] == {"masukan": 200, "keluaran": 40, "total": 240}
        assert b["langkah_alat"] == 1
        assert b["panggilan_alat"] == [{"nama": "kyrion_cari_potongan", "args": {"kueri": "beban studi"}}]


def test_tanggal_acuan_dikirim_sebagai_tanggal_dipilih(tmp_path):
    lari = Lari(tmp_path, [blok("TGL-01", "tanggal", pertanyaan="Apa aturan tahun 2022?"), blok("ISI-01")])
    repo = RepoPalsu()
    assert lari("--hari-ini", "2026-12-21", repo=repo) == 0
    assert [t.isoformat() for t in repo.tanggal] == ["2025-10-01", "2026-12-21"]


def test_resume_melewati_selesai_dan_mengulang_galat(tmp_path):
    lari = Lari(tmp_path)
    assert lari(utama=ModelSkrip(skrip="503")) == 1
    assert [b["galat"] for b in lari.baris()[1:]] == ["GalatLayananSibuk"] * 2
    model = ModelSkrip()
    assert lari(utama=model) == 0
    assert len(model.panggilan) == 2
    assert lari(utama=model) == 0
    assert len(model.panggilan) == 2 and len(lari.baris()) == 5  # header, 2 galat, 2 selesai


def test_resume_setelah_baris_terpotong(tmp_path):
    lari = Lari(tmp_path)
    assert lari() == 0
    utuh = lari.keluaran.read_text(encoding="utf-8").splitlines()
    lari.keluaran.write_text("\n".join(utuh[:2]) + '\n{"jenis": "so', encoding="utf-8", newline="\n")
    assert lari() == 0
    assert json.loads(lari.keluaran.read_text(encoding="utf-8").splitlines()[-1])["id"] == "ISI-02"


@pytest.mark.parametrize("ubah", [{"commit": "0" * 40}, {"ambang_jarak": 0.5}, {"model_utama": "lain"}])
def test_header_beda_ditolak_tanpa_mengubah_berkas(tmp_path, ubah):
    lari = Lari(tmp_path)
    assert lari() == 0
    header, *sisa = lari.baris()
    lari.keluaran.write_text("".join(json.dumps(b) + "\n" for b in [header | ubah, *sisa]), encoding="utf-8")
    sebelum = lari.keluaran.read_bytes()
    assert lari() == 2
    assert lari.keluaran.read_bytes() == sebelum


def test_soal_berubah_atau_hari_ini_beda_ditolak(tmp_path):
    lari = Lari(tmp_path)
    assert lari("--hari-ini", "2026-12-21") == 0
    assert lari("--hari-ini", "2026-12-22") == 2
    assert lari() == 0  # tanpa --hari-ini: memakai nilai di header
    tulis_soal(lari.soal, [blok("ISI-01", pertanyaan="Pertanyaan lain?")])
    assert lari() == 2


def test_berkas_asing_tidak_ditimpa(tmp_path):
    lari = Lari(tmp_path)
    lari.keluaran.write_text("bukan hasil\n", encoding="utf-8")
    assert lari() == 2
    assert lari.keluaran.read_text(encoding="utf-8") == "bukan hasil\n"
    lari.keluaran.unlink()
    lari.buta.write_text("punya orang\n", encoding="utf-8")
    assert lari() == 2
    assert lari.buta.read_text(encoding="utf-8") == "punya orang\n" and not lari.keluaran.exists()
    assert lari("--buta", str(lari.keluaran)) == 2


def test_429_model_utama_berhenti_tanpa_memanggil_cadangan(tmp_path):
    lari = Lari(tmp_path)
    utama, cadangan = ModelSkrip(skrip="429"), ModelSkrip(model="cadangan-palsu")
    assert lari(utama=utama, cadangan=cadangan) == 3
    assert len(utama.panggilan) == 1 and cadangan.panggilan == []
    assert [b["jenis"] for b in lari.baris()] == ["header"]


def test_503_memblokir_cadangan_hanya_untuk_soal_yang_kena(tmp_path):
    lari = Lari(tmp_path)
    utama, cadangan = ModelSkrip(skrip="503-sekali"), ModelSkrip(model="cadangan-palsu")
    assert lari(utama=utama, cadangan=cadangan) == 1
    assert len(utama.panggilan) == 2 and cadangan.panggilan == []
    assert [(b["id"], b["galat"], b["model_dipakai"]) for b in lari.baris()[1:]] == [
        ("ISI-01", "GalatLayananSibuk", None), ("ISI-02", None, "utama-palsu")]


def test_429_embedding_keluar_3(tmp_path):
    class Models:
        def embed_content(self, **_):
            raise errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "x"}})

    class Klien:
        models = Models()

    lari = Lari(tmp_path)
    assert lari(penyemat=PenyematGemini(KlienEmbedding(Klien(), rpm=1, batch=1))) == 3
    assert [b["jenis"] for b in lari.baris()] == ["header"]


@pytest.mark.parametrize("argv, skrip, jeda", [((), "jawab", [4.0]), ((), "cari", [8.0]),
                                               (("--jeda-detik", "1.5"), "cari", [1.5])])
def test_jeda_antarsoal(tmp_path, argv, skrip, jeda):
    lari = Lari(tmp_path)
    assert lari(*argv, utama=ModelSkrip(skrip=skrip)) == 0
    assert lari.jeda == jeda


def test_kunci_dan_dsn_tidak_bocor(tmp_path, capsys, caplog):
    class RepoRusak(RepoPalsu):
        async def versi_berlaku_semua(self, tanggal):
            raise RuntimeError(f"gagal menyambung {DSN} dengan {KUNCI}")

    lari = Lari(tmp_path)
    assert lari(repo=RepoRusak()) == 1
    keluar = capsys.readouterr()
    semua = keluar.out + keluar.err + caplog.text + lari.keluaran.read_text(encoding="utf-8")
    assert "RuntimeError" in keluar.err
    assert KUNCI not in semua and "rahasia-db" not in semua


def test_berkas_buta_hanya_empat_kunci_dan_urutan_tetap(tmp_path):
    soal = [blok(f"ISI-{n:02}") for n in range(1, 7)] + [blok("LUAR-01", "luar_cakupan")]
    urutan = []
    for nama in ("a", "b"):
        lari = Lari(tmp_path / nama, soal)
        assert lari("--seed", "3") == 0
        buta = lari.baris(lari.buta)
        assert all(set(b) == {"id", "pertanyaan", "jawaban", "butir_wajib"} for b in buta)
        urutan.append([b["id"] for b in buta])
    assert urutan[0] == urutan[1]
    assert sorted(urutan[0]) == [f"ISI-{n:02}" for n in range(1, 7)] != urutan[0]
