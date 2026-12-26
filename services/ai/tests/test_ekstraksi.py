import hashlib
import subprocess
import sys

import pytest

from kyrion_indexer.ekstraksi import EkstraksiGagal, ekstrak
from kyrion_indexer.normalisasi import chunk_hash, normalisasi
from pdf_sintetis import PENANDA, buat_pdf

# DATA SINTETIS.


def per_halaman(dokumen):
    hasil: dict[int, list[str]] = {}
    for b in dokumen.baris:
        hasil.setdefault(b.halaman, []).append(b.teks)
    return hasil


def test_baris_berurut_dari_atas_ke_bawah_dengan_nomor_halaman_fisik():
    dok = ekstrak(buat_pdf([["Baris A", "Baris B"], ["Baris C"], ["Baris D", "Baris E", "Baris F"]]))
    h = per_halaman(dok)
    assert dok.jumlah_halaman == 3
    assert [b for b in h[1] if b.startswith("Baris")] == ["Baris A", "Baris B"]
    assert [b for b in h[3] if b.startswith("Baris")] == ["Baris D", "Baris E", "Baris F"]
    assert dok.halaman_minim_teks == ()


def test_footer_di_akhir_halaman_dan_penanda_sintetis_ada_di_setiap_halaman():
    h = per_halaman(ekstrak(buat_pdf([["Isi satu"], ["Isi dua"]])))
    for nomor in (1, 2):
        assert "Halaman %d dari 2" % nomor in h[nomor]
        assert PENANDA in h[nomor]
        # urutan geometri: isi dulu, footer sesudahnya
        assert h[nomor].index("Halaman %d dari 2" % nomor) > 0


def test_tanpa_footer_dan_tanpa_penanda_bila_diminta():
    h = per_halaman(ekstrak(buat_pdf([["Isi"]], footer=False, tanda=False)))
    assert h[1] == ["Isi"]


def test_teks_dinormalisasi_nfc_dan_spasi_dirapatkan():
    dok = ekstrak(buat_pdf([["Kurikulum  évaluasi   akhir"]], footer=False, tanda=False))
    assert [b.teks for b in dok.baris] == ["Kurikulum évaluasi akhir"]


def test_halaman_bergambar_tanpa_teks_dilaporkan_tetapi_tidak_gagal():
    dok = ekstrak(
        buat_pdf([["Halaman isi " + "kata " * 20], ["tabel"], ["Halaman isi lagi " + "kata " * 20]], gambar_pada=[2])
    )
    assert dok.halaman_minim_teks == (2,)
    assert dok.jumlah_halaman == 3


def test_bukan_pdf_gagal_tanpa_membocorkan_isi():
    with pytest.raises(EkstraksiGagal) as galat:
        ekstrak(b"rahasia-sintetis bukan pdf")
    assert galat.value.kode == "ekstraksi-gagal"
    assert "rahasia-sintetis" not in str(galat.value)


def test_pdf_terpotong_gagal():
    pdf = buat_pdf([["Isi"]])
    with pytest.raises(EkstraksiGagal) as galat:
        ekstrak(pdf[: len(pdf) // 3])
    assert galat.value.kode == "ekstraksi-gagal"


def test_pdf_tanpa_teks_kosong():
    with pytest.raises(EkstraksiGagal) as galat:
        ekstrak(buat_pdf([[]], footer=False, tanda=False))
    assert galat.value.kode == "ekstraksi-kosong"


def test_cli_penulis_pdf_sintetis_tidak_menimpa(tmp_path):
    keluar = tmp_path / "s.pdf"
    perintah = [sys.executable, "-m", "tests.pdf_sintetis", "buat", "--keluar", str(keluar)]
    assert subprocess.run(perintah, capture_output=True).returncode == 0
    assert PENANDA in {b.teks for b in ekstrak(keluar.read_bytes()).baris}
    assert subprocess.run(perintah, capture_output=True).returncode != 0  # berkas sudah ada


# ---- normalisasi dan hash ----


@pytest.mark.parametrize(
    ("masukan", "harapan"),
    [
        ("a b", "a b"),
        ("a\tb", "a b"),
        ("a\r\nb\rc", "a\nb\nc"),
        ("a\x00b\x07c\x7fd", "abcd"),
        ("  a   b  \n  c  ", "a b\nc"),
        ("café", "café"),
        ("ab\ud800cd", "abcd"),
        ("ﬁsik", "ﬁsik"),  # ligatur tidak diubah (NFC, bukan NFKC)
        ("x²", "x²"),
    ],
)
def test_normalisasi(masukan, harapan):
    assert normalisasi(masukan) == harapan


def test_normalisasi_idempoten():
    teks = "  a  b\t\r\ncafé  \x00\n\n  "
    sekali = normalisasi(teks)
    assert normalisasi(sekali) == sekali


def test_chunk_hash_adalah_sha256_byte_utf8():
    assert chunk_hash("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    teks = normalisasi("Pasal 1 café – \U0001f4c4")
    assert chunk_hash(teks) == hashlib.sha256(teks.encode("utf-8")).hexdigest()
    assert len(chunk_hash(teks)) == 64


def test_hash_tergantung_normalisasi_nfc_dan_dekomposisi_sama_setelah_normalisasi():
    assert chunk_hash("café") != chunk_hash("café")
    assert chunk_hash(normalisasi("café")) == chunk_hash(normalisasi("café"))
