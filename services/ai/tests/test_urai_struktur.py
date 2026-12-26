"""Pemotong langsung dari baris, untuk struktur yang sulit dibuat lewat PDF sintetis. DATA SINTETIS."""

from kyrion_indexer.ekstraksi import Baris
from kyrion_indexer.potong_kalender import potong_kalender
from kyrion_indexer.potong_peraturan import potong_peraturan


def ringkas(potongan):
    return [(p.content, p.page_start, p.page_end) for p in potongan]


def test_nomor_yang_tidak_berurutan_melanjutkan_butir_sebelumnya():
    baris = [Baris(1, t) for t in ("Pasal 1", "Isi", "1. pertama menurut ayat", "5. bukan butir", "2. kedua")]
    assert ringkas(potong_peraturan(baris)) == [("Pasal 1 Isi\n1. pertama menurut ayat 5. bukan butir\n2. kedua", 1, 1)]


def test_butir_pertama_harus_bernomor_satu():
    baris = [Baris(1, t) for t in ("Pasal 1", "Isi", "kalimat pembuka", "2. bukan butir", "1. pertama")]
    assert ringkas(potong_peraturan(baris)) == [("Pasal 1 Isi\nkalimat pembuka 2. bukan butir\n1. pertama", 1, 1)]


def test_potongan_pertama_memuat_halaman_header_dan_pasal_kosong_tetap_ada():
    baris = [Baris(1, "Pasal 1"), Baris(2, "1. isi di halaman berikutnya."), Baris(3, "Pasal 2")]
    assert ringkas(potong_peraturan(baris)) == [
        ("Pasal 1\n1. isi di halaman berikutnya.", 1, 2),
        ("Pasal 2", 3, 3),
    ]


def test_salinan_gambar_tidak_menjadi_judul_pasal():
    hasil = potong_peraturan([Baris(1, "Pasal 1"), Baris(1, "Tabel nilai", True), Baris(1, "1. isi")])
    assert hasil[0].heading == "Pasal 1"
    assert hasil[0].content == "Pasal 1\nTabel nilai\n1. isi"


def test_kalender_baris_lanjutan_hanya_disambung_ke_entri_bertanggal():
    baris = [Baris(1, t) for t in ("Semester Ganjil Tahun Akademik 2023/2024", "Catatan umum", "lanjutan catatan")]
    assert ringkas(potong_kalender(baris)) == [("Catatan umum\nlanjutan catatan", 1, 1)]
