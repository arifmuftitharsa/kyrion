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
        "kapan UAS semester ganjil",
        "kapan UTS semester depan",
        "kalender tahun ajaran ini",
        "bulan depan libur apa",
        "syarat beasiswa angkatan 2023",
        "syarat beasiswa angkatan 2023/2024",
        "maba 2025 boleh pilih matkul?",
        "25 Desember libur?",
        "poin PEM 2000 cukup?",
        "1234/0000 dan Januari 0000",
        "kapan UAS 2026/2027",
        "beasiswa KIP 2026",
        "wisuda 2027 kapan",
        "libur Maret 2027",
        "lulusan berapa tahun sebelumnya yang boleh mendaftar?",
        "lulusan 2 tahun sebelumnya boleh mendaftar?",
        "nilai dua semester sebelumnya dihitung?",
        "saat saya masuk semester 7 boleh ambil KP?",
        "jalur masuk kuliah apa saja?",
    ],
    ids=[
        "tanpa-tanggal",
        "nama-peraturan",
        "nama-peraturan-bebas",
        "rupiah",
        "rupiah-ribuan",
        "ribuan",
        "pasal",
        "bagian-angka-panjang",
        "no-titik",
        "no",
        "nomor-titik-dua",
        "nomor-kapital",
        "kemarin",
        "besok",
        "minggu-lalu",
        "semester-tanpa-tahun",
        "semester-depan",
        "tahun-ajaran-tanpa-angka",
        "bulan-depan",
        "angkatan",
        "angkatan-tahun-akademik",
        "maba",
        "hari-tanpa-tahun",
        "poin",
        "bukan-tahun",
        "tahun-akademik-berjalan",
        "tahun-berjalan",
        "tahun-depan",
        "bulan-mendatang",
        "lama-waktu-berapa",
        "lama-waktu-angka",
        "lama-waktu-kata",
        "masuk-semester",
        "jalur-masuk",
    ],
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
        "per 1 Januari 2026, bukan aturan 2024",
        "per 1 Januari 2026 semester lalu",
        "per 1 Januari 2026 sampai 1 Maret",
    ],
    ids=[
        "bulan-lengkap",
        "singkatan-bertitik",
        "singkatan-kapital",
        "iso",
        "garis-miring",
        "strip",
        "disebut-dua-kali",
        "dengan-nama-peraturan",
        "di-atas-periode",
        "di-atas-kabur",
        "plus-tanpa-tahun",
    ],
)
def test_eksplisit(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("eksplisit", AWAL_2026)
    assert hasil.temuan


@pytest.mark.parametrize(
    "singkatan", ["Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Agt", "Sep", "Okt", "Nov", "Des"]
)
def test_semua_singkatan_bulan_dikenali(singkatan):
    assert periksa(f"per 2 {singkatan} 2026").jenis == "eksplisit"


@pytest.mark.parametrize(
    ("pertanyaan", "tanggal", "label"),
    [
        ("kalender 2024/2025", date(2025, 7, 31), "Akhir 2024/2025 (31 Juli 2025)"),
        ("SKS maksimal T.A. 2023 / 2024", date(2024, 7, 31), "Akhir 2023 / 2024 (31 Juli 2024)"),
        ("aturan cuti bulan Agustus 2025", date(2025, 8, 31), "Akhir Agustus 2025 (31 Agustus 2025)"),
        ("aturan cuti Feb  2024", date(2024, 2, 29), "Akhir Feb 2024 (29 Februari 2024)"),
        ("terbit November tahun 2023", date(2023, 11, 30), "Akhir November tahun 2023 (30 November 2023)"),
        ("aturan semester genap 2025", date(2025, 7, 31), "Akhir semester genap 2025 (31 Juli 2025)"),
        ("aturan semester ganjil 2024", date(2024, 12, 31), "Akhir 2024 (31 Desember 2024)"),
        ("aturan versi 2022.", date(2022, 12, 31), "Akhir 2022 (31 Desember 2022)"),
        ("Saya lulus SMA tahun 2024, bisa daftar?", date(2024, 12, 31), "Akhir 2024 (31 Desember 2024)"),
        ("saya masuk 2023, 2024 cuti, boleh cuti lagi?", date(2024, 12, 31), "Akhir 2024 (31 Desember 2024)"),
    ],
    ids=[
        "tahun-akademik",
        "berspasi",
        "bulan-tahun",
        "februari-kabisat",
        "bulan-kata-tahun",
        "genap-tahun",
        "ganjil-tahun",
        "tahun-akhir-kalimat",
        "bukan-tentang-aturan",
        "sesudah-tahun-masuk",
    ],
)
def test_periode_yang_sudah_lewat_ditanya_balik(pertanyaan, tanggal, label):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("ambigu", None)
    assert hasil.pilihan == {HARI_INI: "Hari ini (17 Desember 2026)", tanggal: label}


def test_periode_yang_berakhir_hari_ini_belum_lewat():
    hasil = tentukan_tanggal_acuan("aturan 2026", date(2026, 12, 31))
    assert (hasil.jenis, hasil.tanggal, hasil.pilihan) == ("hari_ini", date(2026, 12, 31), {})


@pytest.mark.parametrize(
    ("pertanyaan", "tanggal"),
    [
        ("beda 1 Januari 2026 dan 1 Maret 2026", [AWAL_2026, date(2026, 3, 1)]),
        ("1 Januari 2026 atau 2026-03-01, semester lalu", [AWAL_2026, date(2026, 3, 1)]),
        ("aturan 2022/2023 atau 2024/2025", [HARI_INI, date(2023, 7, 31), date(2025, 7, 31)]),
    ],
    ids=["dua-tanggal", "di-atas-kabur", "dua-periode-lewat"],
)
def test_ambigu(pertanyaan, tanggal):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("ambigu", None)
    assert list(hasil.pilihan) == tanggal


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
        "tahun lalu",
        "tahun kemarin",
        "bulan lalu",
        "semester lalu",
        "semester kemarin",
        "semester ganjil lalu",
        "tahun ajaran yang lalu",
        "semester genap yg lalu",
        "tahun akademik sebelumnya",
        "aturan semester lalu, bukan 2024",
        "anggap hari ini tahun 2030",
        "kalender 2029/2030",
        "aturan 2 tahun lalu",
        "aturan 2024 semester sebelumnya",
        "aturan waktu saya baru masuk kuliah",
        "pas aku masih maba aturannya gimana",
        "aturan ketika saya masuk UP",
    ],
    ids=[
        "tahun-lalu",
        "tahun-kemarin",
        "bulan-lalu",
        "semester-lalu",
        "semester-kemarin",
        "semester-ganjil-lalu",
        "tahun-ajaran-yang-lalu",
        "semester-genap-yg-lalu",
        "tahun-akademik-sebelumnya",
        "di-atas-periode",
        "tahun-terlalu-jauh",
        "tahun-akademik-terlalu-jauh",
        "dua-tahun-lalu",
        "tahun-lalu-semester",
        "waktu-baru-masuk",
        "waktu-maba",
        "waktu-masuk",
    ],
)
def test_kabur(pertanyaan):
    hasil = periksa(pertanyaan)
    assert (hasil.jenis, hasil.tanggal) == ("kabur", None)
    assert hasil.temuan
