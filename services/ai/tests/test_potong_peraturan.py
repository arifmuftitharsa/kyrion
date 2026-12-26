import re

import pytest

from kyrion_indexer.ekstraksi import ekstrak
from kyrion_indexer.normalisasi import normalisasi
from kyrion_indexer.potong import potong
from kyrion_indexer.potong_peraturan import MAKS_KARAKTER
from pdf_sintetis import buat_pdf

# DATA SINTETIS: semua teks karangan untuk uji.

KALIMAT = "Mahasiswa wajib mengikuti ketentuan akademik yang berlaku di universitas ini."  # 78 karakter, satu baris


def potong_pdf(halaman, **opsi):
    return potong(ekstrak(buat_pdf(halaman, tanda=False, **opsi)))


def tiga_pasal(bab="BAB 2", judul_bab="PROGRAM PENDIDIKAN"):
    return [
        [bab, judul_bab, "Pasal 1", "Definisi", "1. Mahasiswa adalah peserta didik.", "2. Dosen adalah pendidik."],
        ["Pasal 2", "Kurikulum", "1. Kurikulum disusun oleh program studi."],
        ["Pasal 3", "Penilaian", "1. Penilaian dilakukan setiap semester."],
    ]


# (1) footer tidak pernah ada di content ----------------------------------------------------------


def test_footer_tidak_pernah_ada_di_content_maupun_heading():
    hasil = potong_pdf(tiga_pasal())
    assert len(hasil) == 3
    for p in hasil:
        assert not re.search(r"Halaman\s+\d+\s+dari", p.content + (p.heading or ""))


# (2) butir yang terpotong footer tersambung, rentang halaman mencakup keduanya ---------------------


def test_butir_terpotong_footer_tersambung_dan_halaman_mencakup_dua_halaman():
    halaman = [
        ["BAB 1", "KETENTUAN UMUM", "Pasal 1", "Definisi", "1. Mahasiswa adalah peserta didik yang terdaftar dan"],
        [
            "aktif mengikuti kegiatan akademik.",
            "2. Dosen adalah pendidik profesional.",
            "Pasal 2",
            "Kurikulum",
            "1. Kurikulum disusun program studi.",
            "Pasal 3",
            "Penilaian",
            "1. Penilaian dilakukan tiap semester.",
        ],
    ]
    pasal1 = potong_pdf(halaman)[0]
    assert (
        "1. Mahasiswa adalah peserta didik yang terdaftar dan aktif mengikuti kegiatan akademik."
        in pasal1.content.split("\n")
    )
    assert "2. Dosen adalah pendidik profesional." in pasal1.content
    assert (pasal1.page_start, pasal1.page_end) == (1, 2)
    assert not re.search(r"Halaman", pasal1.content)


def test_pasal_yang_seluruhnya_di_satu_halaman_tidak_melebar():
    hasil = potong_pdf([["Pasal 1", "A", "1. Satu."], ["Pasal 2", "B", "1. Dua."], ["Pasal 3", "C", "1. Tiga."]])
    assert [(p.page_start, p.page_end) for p in hasil] == [(1, 1), (2, 2), (3, 3)]


# (3) BAB Arab dan Romawi menghasilkan heading sama ------------------------------------------------


@pytest.mark.parametrize(
    ("bab", "romawi"), [("BAB 2", "II"), ("BAB II", "II"), ("BAB 12", "XII"), ("BAB XII", "XII"), ("BAB 4", "IV")]
)
def test_bab_arab_dan_romawi_menghasilkan_heading_sama(bab, romawi):
    hasil = potong_pdf(tiga_pasal(bab=bab))
    assert hasil[0].heading == f"BAB {romawi} PROGRAM PENDIDIKAN > Pasal 1 Definisi"
    assert hasil[1].heading == f"BAB {romawi} PROGRAM PENDIDIKAN > Pasal 2 Kurikulum"


def test_judul_bab_dua_baris_digabung():
    halaman = tiga_pasal(judul_bab="JENIS PROGRAM, KURIKULUM, DAN")
    halaman[0].insert(2, "SISTEM PERKULIAHAN")
    assert (
        potong_pdf(halaman)[0].heading == "BAB II JENIS PROGRAM, KURIKULUM, DAN SISTEM PERKULIAHAN > Pasal 1 Definisi"
    )


def test_bab_romawi_tidak_sah_bukan_bab():
    hasil = potong_pdf(tiga_pasal(bab="BAB IIII"))
    assert all(p.heading is None or not p.heading.startswith("BAB ") for p in hasil)
    assert hasil[0].heading == "Pembukaan"  # "BAB IIII" dan judulnya jadi isi pembukaan, bukan BAB


# (4) angka di tengah kalimat tidak memecah butir --------------------------------------------------


def test_angka_di_awal_baris_lanjutan_tidak_memecah_butir():
    halaman = [
        [
            "Pasal 1",
            "Biaya",
            "1. Biaya pendidikan per semester ditetapkan sebesar nilai yang tercantum dalam",
            "5. lampiran keputusan rektor dan dibayarkan sebelum masa registrasi.",
            "2. Keterlambatan pembayaran dikenakan sanksi.",
        ],
        ["Pasal 2", "B", "1. Dua."],
        ["Pasal 3", "C", "1. Tiga."],
    ]
    isi = potong_pdf(halaman)[0].content.split("\n")
    assert isi == [
        "Pasal 1 Biaya",
        "1. Biaya pendidikan per semester ditetapkan sebesar nilai yang tercantum dalam 5. lampiran keputusan rektor dan dibayarkan sebelum masa registrasi.",
        "2. Keterlambatan pembayaran dikenakan sanksi.",
    ]


def test_urutan_nomor_dua_gaya_dan_sub_butir_tetap_di_butir_induk():
    halaman = [
        [
            "Pasal 1",
            "Syarat",
            "1. Mahasiswa wajib memenuhi:",
            "a. kehadiran paling sedikit 75 persen;",
            "b. tidak sedang dalam sanksi akademik.",
            "(2) Ketentuan lanjutan diatur dengan peraturan rektor.",
        ],
        ["Pasal 2", "B", "1. Dua."],
        ["Pasal 3", "C", "1. Tiga."],
    ]
    assert potong_pdf(halaman)[0].content.split("\n") == [
        "Pasal 1 Syarat",
        "1. Mahasiswa wajib memenuhi:",
        "a. kehadiran paling sedikit 75 persen;",
        "b. tidak sedang dalam sanksi akademik.",
        "(2) Ketentuan lanjutan diatur dengan peraturan rektor.",
    ]


# pembukaan, Pasal tanpa judul, ukuran -------------------------------------------------------------


def test_teks_sebelum_bab_pertama_menjadi_pembukaan_satu_baris_satu_butir():
    hasil = potong_pdf([["PERATURAN REKTOR", "TENTANG AKADEMIK"], *tiga_pasal()])
    assert hasil[0].heading == "Pembukaan"
    assert hasil[0].content == "PERATURAN REKTOR\nTENTANG AKADEMIK"
    assert hasil[1].heading.startswith("BAB II")


def test_pasal_tanpa_judul_langsung_butir():
    hasil = potong_pdf([["Pasal 1", "1. Langsung ayat pertama."], ["Pasal 2", "1. Dua."], ["Pasal 3", "1. Tiga."]])
    assert hasil[0].heading == "Pasal 1" and hasil[0].content == "Pasal 1\n1. Langsung ayat pertama."


def test_pasal_panjang_dipecah_di_batas_butir_tiap_bagian_diawali_header():
    # 40 butir x ~81 karakter = ~3250 karakter: butuh dua halaman PDF.
    isi = ["Pasal 1", "Panjang"] + [f"{n}. {KALIMAT}" for n in range(1, 41)]
    hasil = potong_pdf([isi[:30], isi[30:], ["Pasal 2", "B", "1. Dua."], ["Pasal 3", "C", "1. Tiga."]])
    bagian = [p for p in hasil if p.heading == "Pasal 1 Panjang"]
    assert len(bagian) >= 2
    for p in bagian:
        assert p.content.startswith("Pasal 1 Panjang\n") and len(p.content) <= MAKS_KARAKTER
    butir = [b for p in bagian for b in p.content.split("\n")[1:]]
    assert butir == [f"{n}. {KALIMAT}" for n in range(1, 41)]  # semua butir tepat sekali, urutan tetap
    assert [p.ordinal for p in hasil] == list(range(len(hasil)))
    assert bagian[0].page_start == 1 and bagian[-1].page_end == 2
    assert all(a.page_end <= b.page_end for a, b in zip(bagian, bagian[1:], strict=False))


def test_butir_tunggal_lebih_panjang_dari_batas_dipecah_di_kalimat():
    # Satu butir (baris lanjutan disambung) berisi 30 kalimat, sekitar 2400 karakter.
    isi = ["Pasal 1", "Panjang", "1. " + KALIMAT] + [KALIMAT] * 29
    halaman = [isi[:30], isi[30:], ["Pasal 2", "B", "1. Dua."], ["Pasal 3", "C", "1. Tiga."]]
    bagian = [p for p in potong_pdf(halaman) if p.heading == "Pasal 1 Panjang"]
    assert len(bagian) >= 2 and all(len(p.content) <= MAKS_KARAKTER for p in bagian)
    gabungan = " ".join(" ".join(p.content.split("\n")[1:]) for p in bagian)
    assert gabungan.count(KALIMAT) == 30  # tidak ada kalimat terpotong atau hilang


def test_content_sudah_ternormalisasi_dan_tidak_kosong():
    for p in potong_pdf(tiga_pasal()):
        assert p.content == normalisasi(p.content) and p.content.strip()
        assert 1 <= p.page_start <= p.page_end


def test_dokumen_dengan_kurang_dari_tiga_pasal_jatuh_ke_pemotong_umum():
    hasil = potong(ekstrak(buat_pdf([["Pasal 1", "A", "1. Satu."], ["Pasal 2", "B", "1. Dua."]], tanda=False)))
    assert [p.heading for p in hasil] == [None]
