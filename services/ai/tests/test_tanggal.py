from datetime import date

import pytest

from kyrion_asisten.tanggal import tentukan_tanggal_acuan

HARI_INI = date(2026, 12, 17)
AWAL_2026 = date(2026, 1, 1)


def periksa(pertanyaan: str):
    return tentukan_tanggal_acuan(pertanyaan, HARI_INI)


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "Berapa SKS maksimal?",
        "Peraturan Rektor Nomor 5 Tahun 2023",
        "Peraturan NOMOR   12/UN/2023   tahun    2023",
        "biaya Rp 2025",
        "biaya Rp2.025.000",
        "biaya 1.500.000",
        "isi Pasal 12",
        "kode mata kuliah IF2025 dan nomor induk 120250001",
        "No. 5 Tahun 2023",
        "No 5 Tahun 2023",
        "Nomor : 5 Tahun 2023",
        "NOMOR 5 TAHUN 2023",
        "apa yang berubah kemarin?",
        "bisa daftar besok?",
        "pengumuman minggu lalu",
    ],
    ids=["tanpa-tanggal", "nama-peraturan", "nama-peraturan-bebas", "rupiah", "rupiah-ribuan", "ribuan", "pasal",
         "bagian-angka-panjang", "no-titik", "no", "nomor-titik-dua", "nomor-kapital", "kemarin", "besok",
         "minggu-lalu"],
)
def test_hari_ini(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal, hasil.temuan) == ("hari_ini", HARI_INI, [])


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "per 1 Januari 2026",
        "per 1 jan. 2026",
        "per 01 JAN 2026.",
        "per 2026-01-01",
        "per 01/01/2026",
        "per 01-01-2026",
        "1 Januari 2026, ya, tanggal 2026-01-01",
        "Nomor 5 Tahun 2023 per 1 Januari 2026",
    ],
    ids=["bulan-lengkap", "singkatan-bertitik", "singkatan-kapital", "iso", "garis-miring", "strip", "disebut-dua-kali",
         "dengan-nama-peraturan"],
)
def test_eksplisit(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("eksplisit", AWAL_2026)
    assert hasil.temuan


@pytest.mark.parametrize("singkatan", ["Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Agt", "Sep", "Okt", "Nov", "Des"])
def test_semua_singkatan_bulan_dikenali(singkatan):
    assert periksa(f"per 2 {singkatan} 2026").jenis == "eksplisit"


@pytest.mark.parametrize(
    "pertanyaan",
    ["beda 1 Januari 2026 dan 1 Maret 2026", "1 Januari 2026 atau 2026-03-01, angkatan 2023"],
    ids=["dua-tanggal", "ambigu-di-atas-kabur"],
)
def test_ambigu(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("ambigu", None)
    assert len(hasil.temuan) == 2


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "per 31 Februari 2026",
        "per 2026-13-01",
        "per 00/01/2026",
        "1 Januari 2026, 1 Maret 2026, 31 April 2026, semester genap",
    ],
    ids=["31-februari", "bulan-13", "hari-0", "prioritas-tertinggi"],
)
def test_tidak_sah(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("tidak_sah", None)
    assert len(hasil.temuan) == 1


@pytest.mark.parametrize(
    "pertanyaan",
    [
        "tahun ajaran 2025/2026",
        "kalender Tahun Ajaran ini",
        "TA 2025/2026",
        "T.A. 2025/2026",
        "angkatan 2023",
        "semester genap",
        "semester depan",
        "semester 2025",
        "tahun lalu",
        "tahun depan",
        "anggap hari ini tahun 2030",
        "aturan 2024.",
        "per 1 Januari 2026 untuk yang masuk 2023",
        "per 1 Januari 2026 semester ganjil",
        "per 1 Maret",
        "tanggal 5 Jan",
        "per 1 Januari 2026 sampai 1 Maret",
        "bulan lalu",
        "bulan depan",
        "semester kemarin",
        "tahun kemarin",
        "tahun akademik 2025/2026",
        "terbit November tahun 2023",
    ],
    ids=["tahun-ajaran", "tahun-ajaran-tanpa-angka", "ta", "t-a", "angkatan", "semester-genap", "semester-depan",
         "semester-tahun", "tahun-lalu", "tahun-depan", "tahun-berdiri-sendiri", "tahun-akhir-kalimat",
         "eksplisit-plus-tahun-lain", "eksplisit-plus-ungkapan", "tanpa-tahun", "tanpa-tahun-singkatan",
         "eksplisit-plus-tanpa-tahun", "bulan-lalu", "bulan-depan", "semester-kemarin", "tahun-kemarin",
         "tahun-akademik", "november-bukan-nomor"],
)
def test_kabur(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("kabur", None)
    assert hasil.temuan
