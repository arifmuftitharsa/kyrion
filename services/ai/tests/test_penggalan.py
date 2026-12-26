import pytest

from kyrion_indexer.penggalan import Penggalan, kemas, pecah


def test_kemas_mengisi_sampai_tepat_batas_dan_mencatat_rentang_halaman():
    isi = [Penggalan("aaaa", 1, 1), Penggalan("bbbbb", 2, 3), Penggalan("c", 3, 3)]
    assert kemas(isi, 10) == [Penggalan("aaaa\nbbbbb", 1, 3), Penggalan("c", 3, 3)]
    assert kemas(isi, 9) == [Penggalan("aaaa", 1, 1), Penggalan("bbbbb\nc", 2, 3)]


def test_kemas_membiarkan_penggalan_yang_melebihi_batas_utuh():
    assert kemas([Penggalan("x" * 12, 1, 1), Penggalan("y", 1, 1)], 10) == [
        Penggalan("x" * 12, 1, 1),
        Penggalan("y", 1, 1),
    ]


@pytest.mark.parametrize(
    ("teks", "maks", "harapan"),
    [
        ("Satu.\nDua.", 10, ["Satu.\nDua."]),  # tepat di batas: pergantian baris tidak diubah
        ("Satu. Dua. Tiga.", 10, ["Satu. Dua.", "Tiga."]),
        ("Awal. kata kata panjang", 10, ["Awal.", "kata kata", "panjang"]),  # urutan tetap
        ("x" * 25, 10, ["x" * 10, "x" * 10, "x" * 5]),
    ],
)
def test_pecah(teks, maks, harapan):
    assert pecah(teks, maks) == harapan
