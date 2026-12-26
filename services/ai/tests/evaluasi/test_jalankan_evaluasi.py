"""Runner evaluasi dengan tiruan: tanpa jaringan, Gemini, atau DB. DATA SINTETIS."""

import json
import re

import pytest
from google.genai import errors

import jalankan_evaluasi
from jalankan_evaluasi import main
from kyrion_asisten.__main__ import PenyematGemini
from kyrion_asisten.router import AMBANG_JARAK
from kyrion_indexer.embedding import KlienEmbedding
from laporan_evaluasi import sidik_jawaban
from palsu_evaluasi import DbPalsu, ModelSkrip, RepoPalsu, blok, pembuka, tulis_soal
from soal_evaluasi import KOMPOSISI

KUNCI = "AIza" + "x" * 35
DSN = "postgresql://pengguna:rahasia-db@localhost:5432/kyrion_eval"
ENV = {"GOOGLE_API_KEY": KUNCI, "KYRION_AGENT_DB_URL": DSN}
SOAL = [blok("ISI-01"), blok("ISI-02")]


@pytest.fixture(autouse=True)
def commit_tetap(monkeypatch):
    # image CI (python slim) tidak punya git
    monkeypatch.setattr(jalankan_evaluasi, "_commit_git", lambda: "a" * 40)


class Lari:
    """Satu folder kerja: soal, keluaran, dan jeda yang direkam."""

    def __init__(self, tmp_path, soal=SOAL):
        self.soal = tulis_soal(tmp_path / "soal", soal)
        self.keluaran = tmp_path / "hasil.jsonl"
        self.buta = tmp_path / "hasil.jsonl.buta.jsonl"
        self.jeda: list[float] = []

    def __call__(self, *argv, env=ENV, **palsu) -> int:
        return main(
            ["jalan", "--keluaran", str(self.keluaran), "--soal", str(self.soal), *argv],
            env,
            buka=pembuka(**palsu),
            tidur=self.jeda.append,
        )

    def baris(self, berkas=None) -> list[dict]:
        teks = (berkas or self.keluaran).read_text(encoding="utf-8")
        return [json.loads(b) for b in teks.splitlines()]


@pytest.mark.parametrize(
    "env",
    [
        {},
        {"KYRION_AGENT_DB_URL": DSN},
        {"GOOGLE_API_KEY": "  "},
        {"GOOGLE_API_KEY_FILE": "x", "KYRION_AGENT_DB_URL": DSN},
        {"GOOGLE_API_KEY": KUNCI},
        {"GOOGLE_API_KEY": KUNCI, "KYRION_AGENT_DB_URL": "mysql://x"},
    ],
)
def test_konfigurasi_kurang_keluar_2_tanpa_berkas(tmp_path, env):
    lari = Lari(tmp_path)
    assert lari(env=env) == 2
    assert not lari.keluaran.exists() and not lari.buta.exists()


def test_soal_tidak_valid_keluar_2_tanpa_berkas(tmp_path):
    lari = Lari(tmp_path, [blok(diverifikasi_oleh="")])
    assert lari() == 2
    assert not lari.keluaran.exists()


def test_kunci_dan_db_dibaca_dari_berkas_secret(tmp_path):
    for nama, isi in (("kunci", KUNCI), ("db", DSN)):
        (tmp_path / nama).write_text(isi + "\n", encoding="utf-8")
    env = {"GOOGLE_API_KEY_FILE": str(tmp_path / "kunci"), "KYRION_AGENT_DB_URL_FILE": str(tmp_path / "db")}
    assert Lari(tmp_path)(env=env) == 0


@pytest.mark.parametrize("commit, kode", [("b" * 40, 0), ("fe9eb25", 2), ("B" * 40, 2)])
def test_commit_dari_env_harus_lengkap(tmp_path, commit, kode):
    lari = Lari(tmp_path)
    assert lari(env=ENV | {"KYRION_COMMIT": commit}) == kode
    assert not lari.keluaran.exists() if kode else lari.baris()[0]["commit"] == commit


def test_kode_asisten_yang_beda_dari_checkout_ditolak(tmp_path, monkeypatch):
    lain = tmp_path / "checkout" / "services" / "ai" / "kyrion_asisten"
    lain.mkdir(parents=True)
    (lain / "router.py").write_text("AMBANG_JARAK = 0.9\n", encoding="utf-8")
    monkeypatch.setattr(jalankan_evaluasi, "AKAR", tmp_path / "checkout")
    lari = Lari(tmp_path)
    assert lari() == 2
    assert not lari.keluaran.exists()


@pytest.mark.parametrize("db", [DbPalsu(versi=()), DbPalsu(versi=("0023/UP-R",)), DbPalsu(regulasi="Regulasi Lain")])
def test_preflight_gagal_keluar_2_tanpa_berkas(tmp_path, db):
    lari = Lari(tmp_path)
    assert lari(db=db) == 2
    assert not lari.keluaran.exists() and not lari.buta.exists()


def test_header_dan_baris_soal(tmp_path):
    lari = Lari(tmp_path)
    assert lari("--hari-ini", "2026-12-21", "--seed", "7") == 0
    header, *baris = lari.baris()
    assert set(header) == {
        "jenis",
        "skema",
        "waktu_mulai",
        "commit",
        "hash_soal",
        "jumlah_soal",
        "model_utama",
        "model_cadangan",
        "ambang_jarak",
        "k_potongan",
        "hari_ini",
        "seed_buta",
    }
    assert header["jumlah_soal"] == 2 and header["seed_buta"] == 7 and header["hari_ini"] == "2026-12-21"
    assert header["ambang_jarak"] == AMBANG_JARAK and header["k_potongan"] == 5 and len(header["commit"]) == 40
    assert header["model_utama"] == "gemini-3.5-flash-lite"
    assert [b["id"] for b in baris] == ["ISI-01", "ISI-02"]
    b = baris[0]
    assert set(b) == {
        "jenis",
        "id",
        "kategori",
        "heldout",
        "selesai_pada",
        "jawaban",
        "status",
        "alasan",
        "alasan_validator",
        "sitasi",
        "model_dipakai",
        "panggilan_model",
        "token",
        "latensi_ms",
        "langkah_alat",
        "panggilan_alat",
        "penilaian",
        "galat",
    }
    assert b["status"] == "JAWABAN" and b["galat"] is None and b["model_dipakai"] == "utama-palsu"
    assert b["alasan_validator"] is None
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


def test_alasan_validator_dicatat_untuk_jawaban_yang_ditolak(tmp_path):
    lari = Lari(tmp_path, [blok("ISI-01")])
    lari(utama=ModelSkrip(skrip="kutipan-salah"))
    baris = lari.baris()[1]
    assert (baris["status"], baris["alasan"]) == ("TOLAK", "tidak_terverifikasi")
    assert "kutipan bukan substring persis" in baris["alasan_validator"]


def test_tanggal_dibaca_dari_pertanyaan_bukan_dikirim_terpisah(tmp_path):
    pertanyaan = "Per 2 Oktober 2025, berapa beban studi maksimal?"  # sengaja beda dengan tanggal_acuan soal
    lari = Lari(tmp_path, [blok("TGL-01", "tanggal", pertanyaan=pertanyaan), blok("ISI-01")])
    repo = RepoPalsu()
    assert lari("--hari-ini", "2026-12-21", repo=repo) == 0
    assert [t.isoformat() for t in repo.tanggal] == ["2025-10-02", "2026-12-21"]
    assert [b["penilaian"]["tanggal_cocok"] for b in lari.baris()[1:]] == [False, None]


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
        ("ISI-01", "GalatLayananSibuk", None),
        ("ISI-02", None, "utama-palsu"),
    ]


def test_429_embedding_keluar_3(tmp_path):
    class Models:
        def embed_content(self, **_):
            raise errors.ClientError(429, {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "x"}})

    class Klien:
        models = Models()

    lari = Lari(tmp_path)
    assert lari(penyemat=PenyematGemini(KlienEmbedding(Klien(), rpm=1, batch=1))) == 3
    assert [b["jenis"] for b in lari.baris()] == ["header"]


@pytest.mark.parametrize(
    "argv, skrip, jeda", [((), "jawab", [4.0]), ((), "cari", [8.0]), (("--jeda-detik", "1.5"), "cari", [1.5])]
)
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


# ---------------------------------------------------------------- label manual


def _label(tmp_path, jawaban, monkeypatch):
    masukan = iter(jawaban)
    monkeypatch.setattr("builtins.input", lambda _="": next(masukan))
    buta, label = tmp_path / "hasil.jsonl.buta.jsonl", tmp_path / "label.jsonl"
    return main(["label", "--buta", str(buta), "--label", str(label)], {})


def test_label_menampilkan_butir_dan_menyimpan_tiap_jawaban(tmp_path, monkeypatch, capsys):
    lari = Lari(tmp_path)
    assert lari("--seed", "1") == 0
    urutan = [b["id"] for b in lari.baris(lari.buta)]
    assert _label(tmp_path, ["?", "b", "q"], monkeypatch) == 0  # ?: ditanya lagi; q: berhenti
    sidik = sidik_jawaban("Beban studi maksimal 24 SKS.")
    assert lari.baris(tmp_path / "label.jsonl") == [{"id": urutan[0], "label": "benar", "sidik": sidik}]
    layar = capsys.readouterr().out
    assert "Berapa beban studi maksimal?" in layar and "Menyebut 24 SKS" in layar and "sitasi_sah" not in layar
    assert _label(tmp_path, ["s"], monkeypatch) == 0  # melanjutkan yang belum
    assert lari.baris(tmp_path / "label.jsonl")[1] == {"id": urutan[1], "label": "sebagian", "sidik": sidik}


def test_label_tanpa_berkas_buta_ditolak(tmp_path, monkeypatch):
    assert _label(tmp_path, [], monkeypatch) == 2


# ---------------------------------------------------------------- periksa soal sebelum dibekukan


def _set_lengkap():
    """60 soal dengan komposisi dan held-out sesuai PROTOKOL bagian 3."""
    return [
        blok(f"{k[:3].upper()}-{n:02}", k, heldout=n <= KOMPOSISI[k][1])
        for k in KOMPOSISI
        for n in range(1, KOMPOSISI[k][0] + 1)
    ]


def _ubah(id_, **isi):
    return [s | isi if s["id"] == id_ else s for s in _set_lengkap()]


def _periksa(tmp_path, soal):
    (tmp_path / "penyetelan.txt").write_text("# judul\n\nKapan UAS\n", encoding="utf-8")
    folder = tulis_soal(tmp_path / "soal", soal)
    return main(["periksa", "--soal", str(folder), "--penyetelan", str(tmp_path / "penyetelan.txt")], {})


def test_periksa_mencetak_jumlah_per_kategori_dan_hash(tmp_path, capsys):
    assert _periksa(tmp_path, _set_lengkap()) == 0
    layar = capsys.readouterr().out
    assert "60 soal sah: ambigu 10, antarversi 8, isi 20, luar_cakupan 12, tanggal 10; held-out 12" in layar
    assert re.search(r"^[0-9a-f]{64}  isi\.yaml$", layar, re.MULTILINE)


def test_periksa_menolak_pertanyaan_yang_sudah_dipakai_menyetel(tmp_path, capsys):
    assert _periksa(tmp_path, _ubah("ISI-02", pertanyaan="kapan  uas?")) == 2
    galat = capsys.readouterr().err
    assert "ISI-02" in galat and "ISI-01" not in galat


@pytest.mark.parametrize(
    "soal, pesan",
    [
        (_set_lengkap()[:-1], "ambigu 9, seharusnya 10"),
        (_ubah("ISI-01", heldout=False), "held-out isi 3, seharusnya 4"),
        (_ubah("TAN-03", pertanyaan="Kalau IPS 3,10, dulu boleh ambil berapa SKS?"), "TAN-03"),
        (_ubah("TAN-03", pertanyaan="Per Oktober 2025, berapa beban studi maksimal?"), "TAN-03"),
        (_ubah("ANT-03", pertanyaan="Apa beda aturan 2022 dan 2025?"), "ANT-03"),
        (_ubah("ISI-03", pertanyaan="Versi mana yang berlaku sekarang?"), "ISI-03"),
    ],
    ids=["jumlah", "held-out", "tanpa-tanggal", "tanpa-hari", "antarversi-bertahun", "hanya-versi"],
)
def test_periksa_menolak_set_yang_melanggar_protokol(tmp_path, capsys, soal, pesan):
    assert _periksa(tmp_path, soal) == 2
    assert pesan in capsys.readouterr().err


def test_periksa_menerima_tanggal_dengan_penulisan_lain(tmp_path):
    assert _periksa(tmp_path, _ubah("TAN-03", pertanyaan="per 01/10/2025 beban studi maksimalnya berapa?")) == 0
