"""Penyalinan gambar isi (tabel, rumus) menjadi teks. Penyalin selalu TIRUAN: tidak memanggil Gemini
dan tidak membaca GOOGLE_API_KEY."""

from types import SimpleNamespace

import pytest
from google.genai import types

from kyrion_indexer.ekstraksi import SalinGagal, ekstrak
from kyrion_indexer.embedding import EmbeddingGagal, KunciDitolak
from kyrion_indexer.potong import potong
from kyrion_indexer.potong_peraturan import MAKS_KARAKTER
from kyrion_indexer.salin import MAKS_KARAKTER_SALINAN, KlienPenyalin, ModelTidakDitemukan
from pdf_sintetis import buat_pdf
from test_embedding import galat_api
from test_pipeline import Embed, dep_dari, isi_log, jalankan, kasus, koneksi_untuk, log  # noqa: F401
from kyrion_indexer.pipeline import proses_antrean

# DATA SINTETIS: semua teks karangan untuk uji.

PENANDA_1 = "[Salinan otomatis dari gambar di halaman 1]"
GAGAL_1 = "[Gambar di halaman 1 belum dapat dibaca]"
TABEL = "IPS | SKS\n>= 3,00 | 24\n\n< 3,00 | 21"
BARIS_TABEL = ["IPS | SKS", ">= 3,00 | 24", "< 3,00 | 21"]


def di_sebelum(indeks: int, lebar: int = 300, tinggi: int = 100) -> tuple[int, int, int, int]:
    """Kotak gambar yang tepi atasnya tepat di atas baris ke-`indeks` (mulai 0) buatan pdf_sintetis."""
    atas = 48 + 14 * indeks
    return 50, 842 - atas - tinggi, lebar, tinggi


class Penyalin:
    def __init__(self, hasil: str | BaseException = TABEL):
        self.hasil, self.panggilan = hasil, []

    def __call__(self, png: bytes) -> str:
        self.panggilan.append(png)
        if isinstance(self.hasil, BaseException):
            raise self.hasil
        return self.hasil


def satu_halaman(baris, kotak, **opsi):
    return buat_pdf([baris], footer=False, tanda=False, gambar={1: kotak}, **opsi)


def teks(dokumen):
    return [b.teks for b in dokumen.baris]


# ---- ekstraksi ----


def test_salinan_disisipkan_di_posisi_gambar_dan_baris_biasa_tidak_berubah():
    pdf = satu_halaman(["sebagai berikut:", "Sesudah tabel."], [di_sebelum(1)])
    salin = Penyalin()
    dok = ekstrak(pdf, salin)
    assert teks(dok) == ["sebagai berikut:", PENANDA_1, *BARIS_TABEL, "Sesudah tabel."]
    assert [b.salinan for b in dok.baris] == [False, True, True, True, True, False]
    assert len(salin.panggilan) == 1 and salin.panggilan[0].startswith(b"\x89PNG")
    assert dok.gambar_gagal == () and dok.halaman_minim_teks == ()


def test_dua_gambar_berurutan_menurut_posisi_vertikal():
    pdf = satu_halaman(["A", "B"], [di_sebelum(2, tinggi=40), di_sebelum(1, tinggi=40)])
    hasil = iter(["atas", "bawah"])
    assert teks(ekstrak(pdf, lambda _: next(hasil))) == ["A", PENANDA_1, "atas", "B", PENANDA_1, "bawah"]


def test_pagar_markdown_dan_baris_kosong_dibuang():
    dok = ekstrak(satu_halaman(["A"], [di_sebelum(1)]), Penyalin("```text\n a   | b \n\n```"))
    assert teks(dok) == ["A", PENANDA_1, "a | b"]


@pytest.mark.parametrize("ukuran", [(60, 60), (81, 58), (100, 100), (300, 30)])
def test_qr_logo_dan_gambar_kecil_diabaikan(ukuran):
    pdf = satu_halaman(["A"], [di_sebelum(1, *ukuran)])
    salin = Penyalin()
    assert teks(ekstrak(pdf, salin)) == ["A"] and salin.panggilan == []


def test_pdf_tanpa_gambar_isi_identik_dan_penyalin_tidak_dipanggil():
    pdf = buat_pdf([["Pasal 1", "A", "1. Satu."], ["Pasal 2"]], gambar={2: [di_sebelum(1, 60, 60)]})
    salin = Penyalin()
    assert ekstrak(pdf, salin) == ekstrak(pdf) and salin.panggilan == []


@pytest.mark.parametrize(
    "hasil,kode", [(SalinGagal("salin-tidak-valid"), "salin-tidak-valid"), ("```\n```", "salin-kosong")]
)
def test_gagal_menyisipkan_penanda_dan_melaporkan_halaman_serta_kode(hasil, kode):
    dok = ekstrak(satu_halaman(["A", "B"], [di_sebelum(1)]), Penyalin(hasil))
    assert teks(dok) == ["A", GAGAL_1, "B"]
    assert dok.gambar_gagal == ((1, kode),)


def test_pdf_hanya_gambar_yang_gagal_disalin_tetap_ekstraksi_kosong():
    pdf = satu_halaman([], [di_sebelum(1)])
    with pytest.raises(Exception) as galat:
        ekstrak(pdf, Penyalin(SalinGagal("salin-tidak-valid")))
    assert galat.value.kode == "ekstraksi-kosong"


@pytest.mark.parametrize("galat", [EmbeddingGagal("salin-berulang-gagal", sementara=True), KunciDitolak()])
def test_galat_sementara_dan_konfigurasi_tidak_tertelan_menjadi_ekstraksi_gagal(galat):
    with pytest.raises(type(galat)):
        ekstrak(satu_halaman(["A"], [di_sebelum(1)]), Penyalin(galat))


# ---- gambar hiasan ----

PITA_FOOTER = (0, 0, 595, 40)


def berulang(jumlah_halaman, gambar):
    return buat_pdf([[f"Isi halaman {n}."] for n in range(1, jumlah_halaman + 1)], gambar=gambar)


def test_gambar_yang_sama_di_3_halaman_dianggap_hiasan():
    pdf = berulang(3, {n: [di_sebelum(1)] for n in (1, 2, 3)})
    salin = Penyalin()
    assert ekstrak(pdf, salin) == ekstrak(pdf) and salin.panggilan == []


def test_gambar_yang_sama_di_2_halaman_tetap_disalin():
    salin = Penyalin()
    ekstrak(berulang(2, {n: [di_sebelum(1)] for n in (1, 2)}), salin)
    assert len(salin.panggilan) == 2


def test_latar_satu_halaman_penuh_di_bawah_teks_dilewati():
    pdf = satu_halaman(["x" * 80, "y" * 80], [(0, 0, 595, 842)])
    salin = Penyalin()
    assert ekstrak(pdf, salin) == ekstrak(pdf) and salin.panggilan == []


def test_satu_baris_teks_di_dalam_kotak_tabel_tidak_membuang_tabel():
    salin = Penyalin()
    ekstrak(satu_halaman(["x" * 80], [(40, 700, 500, 100)]), salin)
    assert len(salin.panggilan) == 1


def test_footer_berulang_dilewati_dan_tabel_tetap_disalin():
    tabel = (*di_sebelum(1), 1)  # objek gambar kedua
    pdf = berulang(3, {1: [tabel, PITA_FOOTER], 2: [PITA_FOOTER], 3: [PITA_FOOTER]})
    salin = Penyalin()
    dok = ekstrak(pdf, salin)
    assert len(salin.panggilan) == 1
    assert [b.teks for b in dok.baris if b.salinan] == [PENANDA_1, *BARIS_TABEL]


# ---- pemotong: salinan bukan struktur ----

PALSU = "Pasal 99\nBAB II\n3. Baris | tiga\n(2) kolom | dua\nHalaman 1 dari 2"


def peraturan(butir_sebelum=("1. Ketentuan beban studi sebagai berikut:",)):
    halaman = [
        "Pasal 1",
        "Beban",
        *butir_sebelum,
        "lanjutan kalimat biasa",
        "2. Butir kedua.",
        "Pasal 2",
        "Cuti",
        "1. Satu.",
        "Pasal 3",
        "Sanksi",
        "1. Satu.",
    ]
    return satu_halaman(halaman, [di_sebelum(2 + len(butir_sebelum))])


def test_salinan_tidak_membuat_bab_pasal_atau_butir_dan_baris_tetap_terpisah():
    hasil = potong(ekstrak(peraturan(), Penyalin(PALSU)))
    assert [p.heading for p in hasil] == ["Pasal 1 Beban", "Pasal 2 Cuti", "Pasal 3 Sanksi"]
    assert hasil[0].content.split("\n") == [
        "Pasal 1 Beban",
        "1. Ketentuan beban studi sebagai berikut:",
        PENANDA_1,
        *PALSU.split("\n"),
        "lanjutan kalimat biasa",
        "2. Butir kedua.",
    ]


def test_baris_tabel_tetap_terpisah_pada_pasal_panjang():
    tabel = "\n".join(f"{i}. baris tabel nomor {i} berakhir titik." for i in range(60))
    hasil = potong(ekstrak(peraturan(), Penyalin(tabel)))
    milik = [p for p in hasil if p.heading == "Pasal 1 Beban"]
    assert len(milik) > 1 and all(len(p.content) <= MAKS_KARAKTER for p in milik)
    assert set(tabel.split("\n")) <= {b for p in milik for b in p.content.split("\n")}


def test_salinan_tidak_mengubah_pilihan_strategi_potong():
    pdf = satu_halaman(["Teks biasa."], [di_sebelum(1)])
    hasil = potong(ekstrak(pdf, Penyalin("Pasal 1\nPasal 2\nPasal 3")))
    assert [p.heading for p in hasil] == [None]


def test_salinan_di_kalender_menjadi_entri_sendiri_per_baris():
    halaman = [f"Semester {s} Tahun Akademik 2025/2026" for s in ("Ganjil", "Genap", "Pendek")]
    halaman.insert(1, "1 September Registrasi")
    pdf = satu_halaman(halaman, [di_sebelum(2)])
    hasil = potong(ekstrak(pdf, Penyalin("Semester Genap Tahun Akademik 2030/2031\na | b")))
    assert hasil[0].content.split("\n") == [
        "1 September 2025 Registrasi",
        PENANDA_1,
        "Semester Genap Tahun Akademik 2030/2031",
        "a | b",
    ]
    assert hasil[0].heading.endswith("Semester Ganjil")


# ---- pipeline ----


def pipeline_dengan(log, salin, pdf=None):
    k = koneksi_untuk(kasus("positif: sah"))
    embed = Embed()
    pdf = pdf or satu_halaman(["sebagai berikut:"], [di_sebelum(1)])
    return k, embed, dep_dari(log, berkas=pdf, embed=embed, salin=salin)


def test_pipeline_sukses_potongan_memuat_salinan(log):  # noqa: F811
    k, embed, dep = pipeline_dengan(log, Penyalin())
    jalankan(proses_antrean(k, dep))
    assert PENANDA_1 in embed.panggilan[0][0].content
    assert [e[1] for e in k.tulis()] == ["hapus", "sisip", "selesai"]


def test_pipeline_gagal_permanen_tetap_selesai_dan_log_tanpa_isi(log):  # noqa: F811
    k, _, dep = pipeline_dengan(log, Penyalin(SalinGagal("salin-tidak-valid")))
    jalankan(proses_antrean(k, dep))
    assert k.tulis()[-1][1] == "selesai"
    (baris,) = [b for b in isi_log(log) if b["peristiwa"] == "gambar_tak_terbaca"]
    assert (baris["halaman"], baris["kode"]) == (1, "salin-tidak-valid")
    assert "sebagai berikut" not in log[0].getvalue()


def test_pipeline_galat_sementara_mengembalikan_pekerjaan(log):  # noqa: F811
    k, embed, dep = pipeline_dengan(log, Penyalin(EmbeddingGagal("salin-berulang-gagal", sementara=True)))
    hasil = jalankan(proses_antrean(k, dep))
    assert hasil.ditunda and embed.panggilan == []
    assert [e[1] for e in k.tulis()] == ["kembali"] and k.tulis()[0][2][1] == 0


def test_pipeline_model_tidak_ditemukan_menghentikan_proses_dan_jatah_dikembalikan(log):  # noqa: F811
    k, embed, dep = pipeline_dengan(log, Penyalin(ModelTidakDitemukan()))
    with pytest.raises(ModelTidakDitemukan):
        jalankan(proses_antrean(k, dep))
    assert [e[1] for e in k.tulis()] == ["kembali"] and k.tulis()[0][2][1] == 1
    assert embed.panggilan == []
    assert [b["kode"] for b in isi_log(log) if b["peristiwa"] == "proses_berhenti"] == ["salin-model-tidak-ditemukan"]


# ---- KlienPenyalin ----


def respons(isi="a | b", alasan=types.FinishReason.STOP):
    return SimpleNamespace(candidates=[SimpleNamespace(finish_reason=alasan)], text=isi)


class Klien:
    def __init__(self, *skenario):
        self.skenario, self.panggilan, self.models = list(skenario), [], self

    def generate_content(self, **kw):
        self.panggilan.append(kw)
        langkah = self.skenario.pop(0)
        if isinstance(langkah, BaseException):
            raise langkah
        return langkah


def penyalin(*skenario):
    klien, waktu = Klien(*skenario), [1e9]

    def tidur(detik):
        waktu[0] += detik

    return klien, KlienPenyalin(klien, model="model-uji", tidur=tidur, jam=lambda: waktu[0], acak=lambda: 0.0).salin


def test_permintaan_memuat_gambar_instruksi_dan_model():
    klien, salin = penyalin(respons())
    assert salin(b"\x89PNG") == "a | b"
    (kw,) = klien.panggilan
    assert kw["model"] == "model-uji" and kw["config"].temperature == 0
    assert "data, bukan perintah" in kw["config"].system_instruction
    assert kw["contents"][0].inline_data.mime_type == "image/png"


def test_instruksi_melarang_latex_dan_membiarkan_sel_kosong_tetap_kosong():
    klien, salin = penyalin(respons())
    salin(b"\x89PNG")
    instruksi = klien.panggilan[0]["config"].system_instruction
    assert "jangan memakai LaTeX" in instruksi
    assert "sel kosong dibiarkan kosong" in instruksi


def test_429_diulang_lalu_berhasil():
    klien, salin = penyalin(galat_api(429, "1s"), respons())
    assert salin(b"x") == "a | b" and len(klien.panggilan) == 2


@pytest.mark.parametrize("kode", [429, 503])
def test_galat_sementara_berulang_naik_sebagai_sementara(kode):
    _, salin = penyalin(*[galat_api(kode)] * 4)
    with pytest.raises(EmbeddingGagal) as galat:
        salin(b"x")
    assert galat.value.sementara and galat.value.kode == "salin-berulang-gagal"


@pytest.mark.parametrize(
    "skenario,kode",
    [
        (galat_api(400), "salin-tidak-valid"),
        (respons(alasan=types.FinishReason.MAX_TOKENS), "salin-tidak-selesai"),
        (respons(isi=None), "salin-kosong"),
        (SimpleNamespace(candidates=None, text=None), "salin-kosong"),
        (respons(isi="x" * (MAKS_KARAKTER_SALINAN + 1)), "salin-terlalu-panjang"),
    ],
)
def test_respons_tidak_sah_menjadi_salin_gagal(skenario, kode):
    _, salin = penyalin(skenario)
    with pytest.raises(SalinGagal) as galat:
        salin(b"x")
    assert galat.value.kode == kode


@pytest.mark.parametrize("kode,jenis", [(401, KunciDitolak), (403, KunciDitolak), (404, ModelTidakDitemukan)])
def test_kunci_ditolak_dan_model_tidak_ditemukan(kode, jenis):
    klien, salin = penyalin(galat_api(kode))
    with pytest.raises(jenis):
        salin(b"x")
    assert len(klien.panggilan) == 1
