import asyncio
from datetime import date
from uuid import UUID

import pytest
from pydantic import ValidationError

from kyrion_asisten.data import HasilPencarian, PotonganTerambil, VersiBerlaku
from kyrion_asisten.kontrak import PermintaanTanya, ResponsTanya
from kyrion_asisten.router import AMBANG_JARAK, K_POTONGAN, Router
from kyrion_asisten.validator import TEKS_TOLAK

# DATA SINTETIS.

HARI_INI = date(2026, 12, 17)
VA, VB, VC = UUID(int=1), UUID(int=2), UUID(int=3)
VEKTOR = [0.0] * 768


def versi(version_id, nama, status="SELESAI"):
    return VersiBerlaku(UUID(int=100 + version_id.int), version_id, "1", date(2025, 8, 1), status, nama)


def potongan(jarak, version_id=VA):
    return PotonganTerambil(UUID(int=int(jarak * 1000) + 500), version_id, "isi", None, 1, 1, jarak)


class RepoPalsu:
    def __init__(self, daftar_versi=(), daftar_potongan=()):
        self.versi, self.potongan, self.panggilan = list(daftar_versi), list(daftar_potongan), []

    async def versi_berlaku_semua(self, tanggal):
        self.panggilan.append(("versi_berlaku_semua", tanggal))
        return self.versi

    async def cari_potongan(self, version_ids, vektor_kueri, k=5):
        self.panggilan.append(("cari_potongan", version_ids, vektor_kueri, k))
        return HasilPencarian(self.potongan, 0)


class PenyematPalsu:
    def __init__(self):
        self.teks = []

    async def sematkan(self, teks):
        self.teks.append(teks)
        return VEKTOR


def rute(pertanyaan, repo=None, penyemat=None, **isi):
    repo = repo or RepoPalsu([versi(VA, "Akademik")], [potongan(0.1)])
    permintaan = PermintaanTanya(
        permintaan_id=UUID(int=7), percakapan_id=UUID(int=8), tanggal_hari_ini=HARI_INI, pertanyaan=pertanyaan, **isi
    )
    return asyncio.run(Router(repo, penyemat or PenyematPalsu()).rute(permintaan))


def rute_tanpa_io(pertanyaan):
    repo, penyemat = RepoPalsu(), PenyematPalsu()
    hasil = rute(pertanyaan, repo, penyemat)
    assert repo.panggilan == [] and penyemat.teks == []
    assert hasil.lanjut is None and hasil.tanggal_acuan is None
    return hasil.langsung


def assert_tolak(hasil, alasan):
    assert hasil.lanjut is None
    assert (hasil.langsung.status, hasil.langsung.alasan, hasil.langsung.jawaban, hasil.langsung.pilihan) == (
        "TOLAK",
        alasan,
        TEKS_TOLAK[alasan],
        [],
    )


def test_sapaan_ditolak_tanpa_io():
    langsung = rute_tanpa_io("Halo kak!")
    assert (langsung.status, langsung.alasan) == ("TOLAK", "di_luar_cakupan")
    assert langsung.jawaban == TEKS_TOLAK["di_luar_cakupan"]


def test_sapaan_yang_disertai_pertanyaan_tetap_dicari():
    assert rute("Halo, berapa SKS maksimal?").lanjut is not None


def test_tanggal_tidak_sah_ditolak_tanpa_io():
    langsung = rute_tanpa_io("aturan per 31 Februari 2026")
    assert (langsung.status, langsung.alasan) == ("TOLAK", "tanggal_tidak_sah")
    assert langsung.jawaban == TEKS_TOLAK["tanggal_tidak_sah"]


def test_tanggal_ambigu_tanya_balik_tanpa_io():
    langsung = rute_tanpa_io("beda 1 jan. 2026 dan 2026-03-01, juga 1 Januari 2026")
    assert (langsung.status, langsung.alasan) == ("TANYA_BALIK", None)
    assert langsung.jawaban == "Maksudnya aturan yang berlaku pada tanggal mana?"
    assert langsung.pilihan == ["1 Januari 2026", "1 Maret 2026"]


def test_periode_yang_sudah_lewat_ditanya_balik_tanpa_io():
    langsung = rute_tanpa_io("Berapa SKS di 2023/2024?")
    assert (langsung.status, langsung.jawaban) == ("TANYA_BALIK", "Maksudnya aturan yang berlaku pada tanggal mana?")
    assert langsung.pilihan == ["Hari ini (17 Desember 2026)", "Akhir 2023/2024 (31 Juli 2024)"]
    assert langsung.tanggal_pilihan == [HARI_INI, date(2024, 7, 31)]


def test_tanggal_ambigu_paling_banyak_empat_pilihan():
    pertanyaan = " ".join(f"{d} Mei 2026" for d in range(1, 7))
    assert rute_tanpa_io(pertanyaan).pilihan == [f"{d} Mei 2026" for d in range(1, 5)]


def test_tanggal_kabur_tanya_balik_tanpa_io():
    langsung = rute_tanpa_io("aturan semester lalu")
    assert (langsung.status, langsung.alasan) == ("TANYA_BALIK", None)
    assert langsung.jawaban == "Untuk menentukan versi yang berlaku, sebutkan tanggal lengkapnya."
    assert langsung.pilihan == ["Pakai versi yang berlaku hari ini (17 Desember 2026)", "Saya tulis tanggal lengkap"]
    assert langsung.tanggal_pilihan == []


@pytest.mark.parametrize(
    ("pertanyaan", "tanggal"),
    [("Berapa SKS?", HARI_INI), ("Berapa SKS per 1 Maret 2026?", date(2026, 3, 1))],
    ids=["hari-ini", "eksplisit"],
)
def test_tanggal_acuan_dipakai_mencari_versi(pertanyaan, tanggal):
    repo = RepoPalsu([versi(VA, "Akademik")], [potongan(0.1)])
    assert rute(pertanyaan, repo).tanggal_acuan == tanggal
    assert repo.panggilan[0] == ("versi_berlaku_semua", tanggal)


def test_tanpa_versi_berlaku_ditolak():
    repo, penyemat = RepoPalsu(), PenyematPalsu()
    assert_tolak(rute("Berapa SKS?", repo, penyemat), "versi_tidak_tersedia")
    assert penyemat.teks == []


@pytest.mark.parametrize("status", [None, "MENUNGGU", "BERJALAN", "GAGAL"])
def test_tanpa_versi_terindeks_ditolak_tanpa_penyemat(status):
    repo, penyemat = RepoPalsu([versi(VA, "Akademik", status)]), PenyematPalsu()
    assert_tolak(rute("Berapa SKS?", repo, penyemat), "versi_tidak_tersedia")
    assert penyemat.teks == []
    assert [p[0] for p in repo.panggilan] == ["versi_berlaku_semua"]


def test_penyemat_menerima_teks_mentah_dan_pencarian_hanya_versi_terindeks():
    repo = RepoPalsu([versi(VA, "Akademik"), versi(VB, "Keuangan", None)], [potongan(0.1)])
    penyemat = PenyematPalsu()
    rute("Berapa SKS?", repo, penyemat)
    assert penyemat.teks == ["Berapa SKS?"]
    assert repo.panggilan[1] == ("cari_potongan", [VA], VEKTOR, K_POTONGAN)


def test_ambang_jarak():
    assert (AMBANG_JARAK, K_POTONGAN) == (0.4, 5)
    repo = RepoPalsu([versi(VA, "Akademik")], [potongan(0.4), potongan(0.41)])
    assert [p.jarak for p in rute("Berapa SKS?", repo).lanjut.potongan] == [0.4]


@pytest.mark.parametrize("daftar", [[], [potongan(0.41)]], ids=["kosong", "di-atas-ambang"])
@pytest.mark.parametrize(
    ("belum", "alasan"),
    [([], "tidak_ada_konteks"), ([versi(VB, "Keuangan", "GAGAL")], "versi_tidak_tersedia")],
    ids=["semua-terindeks", "ada-yang-belum"],
)
def test_tanpa_potongan_relevan(daftar, belum, alasan):
    repo = RepoPalsu([versi(VA, "Akademik"), *belum], daftar)
    assert_tolak(rute("Berapa SKS?", repo), alasan)


def test_lanjut_membawa_versi_terindeks_dan_regulasi_belum_tersedia_terurut():
    repo = RepoPalsu(
        [versi(VB, "Wisuda", "MENUNGGU"), versi(VA, "Akademik"), versi(VC, "Keuangan", None)], [potongan(0.1)]
    )
    hasil = rute("Berapa SKS?", repo)
    assert hasil.langsung is None
    assert hasil.lanjut.versi_berlaku == [versi(VA, "Akademik")]
    assert hasil.lanjut.versi_berlaku_ids == frozenset({VA})
    assert hasil.lanjut.potongan == [potongan(0.1)]
    assert hasil.lanjut.regulasi_belum_tersedia == ["Keuangan", "Wisuda"]


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "Versi mana yang dipakai?",
        "aturan ini berlaku sejak kapan",
        "pedoman yang berlaku mulai semester ini",
        "Kapan pedoman akademik berlaku?",
    ],
    ids=["versi-mana", "berlaku-sejak", "yang-berlaku-mulai", "kapan-berlaku"],
)
def test_pertanyaan_versi_boleh_sitasi_versi(pertanyaan):
    assert rute(pertanyaan).lanjut.boleh_sitasi_versi


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "Versi mana yang berlaku dan berapa SKS maksimal?",
        "Kapan pedoman berlaku dan apa syarat cuti?",
        "pedoman VERSI TERBARU apa isinya",
        "Versi mana yang berlaku? Berapa SKS?",
    ],
    ids=["versi-dan-sks", "kapan-dan-syarat", "versi-terbaru-isinya", "dua-tanda-tanya"],
)
def test_pertanyaan_campuran_tidak_boleh_sitasi_versi(pertanyaan):
    assert not rute(pertanyaan).lanjut.boleh_sitasi_versi


def test_pertanyaan_biasa_tidak_boleh_sitasi_versi():
    assert not rute("Berapa SKS maksimal?").lanjut.boleh_sitasi_versi


def test_respons_menerima_regulasi_belum_tersedia_dan_tanggal_tidak_sah():
    dasar = {
        "status": "TOLAK",
        "jawaban": "teks",
        "pilihan": [],
        "sitasi": [],
        "tanggal_acuan": HARI_INI,
        "alasan": "tanggal_tidak_sah",
        "meta": {"model": "m", "panggilan_model": 0, "durasi_ms": 0},
    }
    assert ResponsTanya.model_validate(dasar).regulasi_belum_tersedia == []
    assert ResponsTanya.model_validate(dasar | {"regulasi_belum_tersedia": ["Keuangan"]}).regulasi_belum_tersedia == [
        "Keuangan"
    ]


# Alur tombol tanya balik ----------------------------------------------------------------------------


def test_tanggal_dipilih_mengesampingkan_teks_kabur():
    repo = RepoPalsu([versi(VA, "Akademik")], [potongan(0.1)])
    hasil = rute("aturan TA 2025/2026", repo, tanggal_dipilih=date(2026, 3, 1))
    assert hasil.langsung is None and hasil.lanjut is not None
    assert hasil.tanggal_acuan == date(2026, 3, 1)
    assert repo.panggilan[0] == ("versi_berlaku_semua", date(2026, 3, 1))


def test_permintaan_bertanggal_dipilih_tetap_menolak_field_asing():
    with pytest.raises(ValidationError, match="Extra inputs"):
        rute("Berapa SKS?", tanggal_dipilih=HARI_INI, user_id="x")


def test_tanggal_pilihan_sejajar_dengan_pilihan_ambigu():
    langsung = rute_tanpa_io("1 Maret 2026 atau 2026-01-01 atau 1 Mar 2026")
    assert langsung.pilihan == ["1 Maret 2026", "1 Januari 2026"]
    assert langsung.tanggal_pilihan == [date(2026, 3, 1), date(2026, 1, 1)]


@pytest.mark.parametrize("belum_status", ["MENUNGGU", None], ids=["menunggu", "tanpa-job"])
def test_tolak_tanpa_versi_terindeks_membawa_nama_regulasi(belum_status):
    repo = RepoPalsu([versi(VB, "Wisuda", belum_status), versi(VA, "Akademik", belum_status)])
    assert rute("Berapa SKS?", repo).langsung.regulasi_belum_tersedia == ["Akademik", "Wisuda"]


def test_tolak_tanpa_potongan_relevan_membawa_nama_regulasi():
    repo = RepoPalsu([versi(VA, "Akademik"), versi(VB, "Keuangan", "GAGAL")])
    assert rute("Berapa SKS?", repo).langsung.regulasi_belum_tersedia == ["Keuangan"]


def respons(status, **ubah):
    dasar = {
        "status": status,
        "jawaban": "teks",
        "pilihan": [],
        "sitasi": [],
        "meta": {"model": "m", "panggilan_model": 0, "durasi_ms": 0},
    }
    return dasar | ubah


def test_respons_tanya_balik_bertanggal_lolos_dan_tanggal_acuan_boleh_kosong():
    hasil = ResponsTanya.model_validate(
        respons("TANYA_BALIK", pilihan=["a", "b"], tanggal_pilihan=[HARI_INI, date(2026, 3, 1)])
    )
    assert hasil.tanggal_acuan is None


@pytest.mark.parametrize(
    "isi",
    [
        respons(
            "JAWABAN",
            sitasi=[{"jenis": "versi", "regulasi": "r", "version_id": VA, "versi": "1"}],
            tanggal_pilihan=[HARI_INI],
        ),
        respons("TOLAK", alasan="tidak_ada_konteks", tanggal_pilihan=[HARI_INI]),
        respons("TANYA_BALIK", pilihan=["a", "b"], tanggal_pilihan=[HARI_INI]),
    ],
    ids=["jawaban", "tolak", "panjang-tidak-sama"],
)
def test_respons_tanggal_pilihan_salah_ditolak(isi):
    with pytest.raises(ValidationError, match="tanggal_pilihan"):
        ResponsTanya.model_validate(isi)


def test_pilihan_dipilih_bertahun_tidak_dibaca_sebagai_tanggal():
    penyemat = PenyematPalsu()
    hasil = rute("Berapa SKS?", penyemat=penyemat, pilihan_dipilih="  Kurikulum 2024 ")
    assert hasil.langsung is None
    assert hasil.tanggal_acuan == HARI_INI
    assert hasil.lanjut.pilihan_dipilih == "Kurikulum 2024"
    assert penyemat.teks == ["Berapa SKS?\nKurikulum 2024"]


def test_tanpa_pilihan_dipilih_lanjut_membawa_none():
    assert rute("Berapa SKS?").lanjut.pilihan_dipilih is None


@pytest.mark.parametrize("pilihan", ["   ", "a" * 101], ids=["kosong", "101-karakter"])
def test_pilihan_dipilih_di_luar_batas_ditolak(pilihan):
    with pytest.raises(ValidationError, match="pilihan_dipilih"):
        rute("Berapa SKS?", pilihan_dipilih=pilihan)


def test_pertanyaan_kabur_dengan_tanggal_dan_pilihan_dipilih_lanjut():
    hasil = rute("aturan semester lalu", tanggal_dipilih=date(2026, 3, 1), pilihan_dipilih="Kurikulum 2024")
    assert hasil.langsung is None
    assert (hasil.tanggal_acuan, hasil.lanjut.pilihan_dipilih) == (date(2026, 3, 1), "Kurikulum 2024")


def test_riwayat_bertanggal_lama_tidak_mewariskan_tanggal_ke_pertanyaan_tanpa_tanggal():  # K5-f
    repo = RepoPalsu([versi(VA, "Akademik")], [potongan(0.1)])
    riwayat = [{"peran": "pengguna", "isi": "Berapa SKS per 1 Maret 2025?"}]
    hasil = rute("Berapa SKS?", repo, riwayat=riwayat)
    assert hasil.tanggal_acuan == HARI_INI
    assert repo.panggilan[0] == ("versi_berlaku_semua", HARI_INI)
