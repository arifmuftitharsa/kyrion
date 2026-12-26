import io
import json
import logging

from kyrion_indexer.ekstraksi import ekstrak
from kyrion_indexer.log import NAMA_LOGGER, buat_logger
from kyrion_indexer.potong import potong
from kyrion_indexer.potong_kalender import MAKS_KARAKTER
from pdf_sintetis import buat_pdf

# DATA SINTETIS: semua tanggal dan kegiatan karangan untuk uji.


def potong_pdf(halaman, **opsi):
    return potong(ekstrak(buat_pdf(halaman, tanda=False, **opsi)))


def semester(nama, awal):
    return f"Semester {nama} Tahun Akademik {awal}/{awal + 1}"


# (1a) gaya 2022-2024: entri per tanggal bertahun -----------------------------------------------------

GAYA_LAMA = [
    [
        "KEPUTUSAN REKTOR",
        "Nomor: 001/SK/2023",
        "1. Kalender Akademik Program Sarjana",
        semester("Ganjil", 2023),
        "1 Juli 2023 s/d 6 Agustus 2023 Pengajuan cicilan biaya",
        "pendidikan semester ganjil",
        "10 Agustus 2023 Registrasi mahasiswa baru",
    ],
    [
        semester("Genap", 2023),
        "15 Januari 2024 s/d 20 Februari 2024 Perkuliahan semester genap",
        "1 Juli 2024 Batas akhir yudisium",
        semester("Pendek", 2023),
        "3 Juni 2024 Pendaftaran semester pendek",
    ],
]


def test_gaya_lama_entri_bertahun_dan_baris_lanjutan_tersambung():
    hasil = potong_pdf(GAYA_LAMA)
    ganjil = next(p for p in hasil if p.heading == "Kalender Akademik Program Sarjana 2023/2024 > Semester Ganjil")
    assert ganjil.content.split("\n") == [
        "1 Juli 2023 s/d 6 Agustus 2023 Pengajuan cicilan biaya pendidikan semester ganjil",
        "10 Agustus 2023 Registrasi mahasiswa baru",
    ]
    genap = next(p for p in hasil if p.heading.endswith("Semester Genap"))
    assert genap.content.split("\n")[1] == "1 Juli 2024 Batas akhir yudisium"
    assert [p.heading for p in hasil][0] == "Pembukaan"
    assert hasil[0].content == "KEPUTUSAN REKTOR\nNomor: 001/SK/2023"  # program "1. Kalender ..." bukan isi


# (1b) + (2) gaya tabel 2025-2026: tahun dari tahun akademik ------------------------------------------

GAYA_TABEL = [
    [
        semester("Ganjil", 2025),
        "Juli 2025 1 Juli 6 Agustus Pengajuan cicilan SPP",
        "10 Agustus 12 Agustus Registrasi ulang",
        "Desember 2025 20 Desember Ujian akhir semester",
        "Januari 2026 5 Januari 9 Januari Pengisian nilai",
        "30 Juni Yudisium periode akhir",
    ],
    [
        semester("Genap", 2025),
        "Februari 2026 2 Februari 6 Februari Perkuliahan dimulai",
        "Agustus 2026 31 Agustus Penutupan semester",
        "Oktober 2026 5 Oktober Wisuda periode genap",
    ],
    [
        semester("Pendek", 2025),
        "Juni 2025 15 Juni Pendaftaran semester pendek",
    ],  # label sengaja menyimpang dari tahun akhir (2026)
]


def test_gaya_tabel_tahun_dari_tahun_akademik_termasuk_januari_sampai_juni():
    hasil = potong_pdf(GAYA_TABEL)
    ganjil = next(p for p in hasil if p.heading == "Kalender Akademik 2025/2026 > Semester Ganjil")
    assert ganjil.content.split("\n") == [
        "1 Juli 2025 s/d 6 Agustus 2025 Pengajuan cicilan SPP",  # Juli, Agustus >= 7: tahun awal
        "10 Agustus 2025 s/d 12 Agustus 2025 Registrasi ulang",
        "20 Desember 2025 Ujian akhir semester",
        "5 Januari 2026 s/d 9 Januari 2026 Pengisian nilai",  # Januari < 7: tahun awal + 1
        "30 Juni 2026 Yudisium periode akhir",  # Juni: batas atas, tahun awal + 1
    ]
    genap = next(p for p in hasil if p.heading.endswith("Semester Genap"))
    assert genap.content.split("\n") == [
        "2 Februari 2026 s/d 6 Februari 2026 Perkuliahan dimulai",
        "31 Agustus 2026 Penutupan semester",  # Genap seluruhnya tahun akhir, termasuk Juli-Oktober
        "5 Oktober 2026 Wisuda periode genap",
    ]
    pendek = next(p for p in hasil if p.heading.endswith("Semester Pendek"))
    assert pendek.content == "15 Juni 2026 Pendaftaran semester pendek"  # label 2025 menyimpang, aturan menang


def test_label_bulan_tahun_hanya_pemeriksa_silang_selisih_dicatat_bukan_galat():
    aliran = io.StringIO()
    buat_logger(aliran)
    try:
        potong_pdf(GAYA_TABEL)
    finally:
        logging.getLogger(NAMA_LOGGER).handlers.clear()
    baris = [json.loads(b) for b in aliran.getvalue().splitlines()]
    selisih = [b for b in baris if b["peristiwa"] == "kalender_label_tahun_selisih"]
    assert (
        selisih and selisih[0]["tingkat"] == "warning" and selisih[0]["jumlah"] == 1
    )  # hanya label "Juni 2025" di Semester Pendek
    assert "Agustus" not in aliran.getvalue()  # log tidak memuat isi dokumen


def test_label_bulan_tahun_sendirian_di_baris_tidak_menjadi_isi():
    halaman = [
        [
            semester("Ganjil", 2025),
            "Juli 2025",
            "1 Juli 6 Agustus Pengajuan cicilan SPP",
            semester("Genap", 2025),
            "Februari 2026",
            "2 Februari Perkuliahan dimulai",
            semester("Pendek", 2025),
            "Juni 2026",
            "15 Juni Pendaftaran",
        ]
    ]
    hasil = potong_pdf(halaman)
    assert all("Juli 2025\n" not in p.content and not p.content.startswith("Juli 2025") for p in hasil)
    assert hasil[0].content == "1 Juli 2025 s/d 6 Agustus 2025 Pengajuan cicilan SPP"


# (3) Tembusan --------------------------------------------------------------------------------------


def test_blok_tembusan_tidak_masuk_content_dan_isi_sesudah_lampiran_tetap_ada():
    halaman = [
        [semester("Ganjil", 2023), "1 Juli 2023 Registrasi"],
        [
            "Ditetapkan di Kota Uji",
            "Tembusan :",
            "1. Dekan Fakultas A",
            "2. Kepala Biro B",
            "Rahasia Tembusan Sintetis",
        ],
        [
            "3. Kepala Biro C",
            "Lampiran",
            semester("Genap", 2023),
            "15 Januari 2024 Perkuliahan",
            semester("Pendek", 2023),
            "3 Juni 2024 Pendaftaran",
        ],
    ]
    hasil = potong_pdf(halaman)
    seluruh = "\n".join(p.content for p in hasil)
    for kata in ("Tembusan", "Dekan", "Biro", "Rahasia Tembusan Sintetis"):
        assert kata not in seluruh
    assert "Ditetapkan di Kota Uji" in hasil[0].content or "Ditetapkan di Kota Uji" in seluruh.split("Lampiran")[0]
    assert "15 Januari 2024 Perkuliahan" in seluruh


def test_tembusan_berakhir_di_heading_semester_berikutnya_tanpa_lampiran():
    halaman = [
        [
            semester("Ganjil", 2023),
            "1 Juli 2023 Registrasi",
            "Tembusan :",
            "1. Dekan Fakultas A",
            semester("Genap", 2023),
            "15 Januari 2024 Perkuliahan",
            semester("Pendek", 2023),
            "3 Juni 2024 Pendaftaran",
        ]
    ]
    seluruh = "\n".join(p.content for p in potong_pdf(halaman))
    assert "Dekan" not in seluruh and "15 Januari 2024 Perkuliahan" in seluruh


# (4) entri tidak terpecah, potongan <= 1200 ---------------------------------------------------------


def test_entri_tidak_pernah_terpecah_dan_potongan_tidak_melebihi_batas():
    entri = [f"{(n % 28) + 1} Agustus 2023 Kegiatan nomor {n} " + "uraian " * 8 for n in range(60)]
    # 60 entri x ~85 karakter = ~5000 karakter: harus jadi beberapa potongan, tersebar di tiga halaman.
    halaman = [
        [semester("Ganjil", 2023), *entri[:20]],
        entri[20:40],
        [*entri[40:], semester("Genap", 2023), "1 Januari 2024 Satu", semester("Pendek", 2023), "1 Juni 2024 Dua"],
    ]
    hasil = potong_pdf(halaman)
    ganjil = [p for p in hasil if p.heading.endswith("Semester Ganjil")]
    assert len(ganjil) >= 4
    assert all(len(p.content) <= MAKS_KARAKTER for p in hasil)
    baris = [b for p in ganjil for b in p.content.split("\n")]
    assert baris == [e.strip() for e in entri]  # tiap entri satu baris utuh, urutan tetap, tidak hilang
    assert [p.ordinal for p in hasil] == list(range(len(hasil)))
    assert ganjil[0].page_start == 1 and ganjil[-1].page_end == 3


def test_entri_yang_menyeberang_halaman_mencakup_kedua_halaman():
    halaman = [
        [semester("Ganjil", 2023), "1 Juli 2023 s/d 6 Agustus 2023 Pengajuan cicilan biaya"],
        [
            "pendidikan semester ganjil",
            semester("Genap", 2023),
            "1 Januari 2024 Satu",
            semester("Pendek", 2023),
            "1 Juni 2024 Dua",
        ],
    ]
    p = potong_pdf(halaman)[0]
    assert p.content == "1 Juli 2023 s/d 6 Agustus 2023 Pengajuan cicilan biaya pendidikan semester ganjil"
    assert (p.page_start, p.page_end) == (1, 2)


# (5) pemotong umum ---------------------------------------------------------------------------------


def test_tanpa_pasal_dan_tanpa_heading_semester_jatuh_ke_pemotong_umum():
    hasil = potong_pdf(
        [["Pedoman Layanan", "Layanan perpustakaan buka setiap hari kerja."], ["Peminjaman maksimal tiga buku."]]
    )
    assert len(hasil) == 1
    assert hasil[0].heading is None
    assert (
        hasil[0].content
        == "Pedoman Layanan\nLayanan perpustakaan buka setiap hari kerja.\nPeminjaman maksimal tiga buku."
    )
    assert (hasil[0].page_start, hasil[0].page_end) == (1, 2)


def test_dua_heading_semester_belum_cukup_untuk_kalender():
    hasil = potong_pdf([[semester("Ganjil", 2023), "1 Juli 2023 A", semester("Genap", 2023), "1 Januari 2024 B"]])
    assert [p.heading for p in hasil] == [None]


def test_umum_dokumen_panjang_dipecah_di_batas_baris_dan_tidak_melebihi_batas():
    baris = [f"Baris pedoman nomor {n}: " + "isi layanan " * 5 for n in range(80)]
    hasil = potong_pdf([baris[:30], baris[30:60], baris[60:]])
    assert len(hasil) >= 3 and all(len(p.content) <= 1800 and p.heading is None for p in hasil)
    assert [b for p in hasil for b in p.content.split("\n")] == [b.strip() for b in baris]
    assert hasil[0].page_start == 1 and hasil[-1].page_end == 3


def test_salah_ketik_bulan_dikenali_untuk_batas_entri_tetapi_teks_sumber_dipertahankan():
    halaman = [
        [
            semester("Ganjil", 2025),
            "Agustus 2025 10 Agusutus 12 Agusutus Registrasi ulang",
            "20 Agusutus Ujian tengah semester",
            semester("Genap", 2025),
            "2 Februari Mulai",
            semester("Pendek", 2025),
            "15 Juni Daftar",
        ]
    ]
    ganjil = potong_pdf(halaman)[0]
    assert ganjil.content.split("\n") == [  # dua entri terpisah; tahun dari Agustus (>= 7, Ganjil); ejaan sumber utuh
        "10 Agusutus 2025 s/d 12 Agusutus 2025 Registrasi ulang",
        "20 Agusutus 2025 Ujian tengah semester",
    ]


# (6) judul semester satu baris penuh dan bagian hari libur --------------------------------------------


def test_kalimat_pembukaan_berawalan_semester_bukan_judul_dan_isinya_tidak_hilang():
    kalimat = "Semester Pendek Tahun Akademik 2030/2031 dengan ketentuan apabila"
    hasil = potong_pdf(
        [
            [
                "Menetapkan kalender",
                kalimat,
                "peserta mencukupi.",
                semester("Ganjil", 2030),
                "2 September 2030 Registrasi",
                semester("Genap", 2030),
                "3 Februari 2031 Perkuliahan",
                semester("Pendek", 2030),
                "1 Juli 2031 Pendaftaran",
            ]
        ]
    )
    assert [p.heading for p in hasil] == ["Pembukaan"] + [
        f"Kalender Akademik 2030/2031 > Semester {s}" for s in ("Ganjil", "Genap", "Pendek")
    ]
    assert hasil[0].content == f"Menetapkan kalender\n{kalimat}\npeserta mencukupi."


def test_hari_libur_menjadi_bagian_sendiri_tanpa_baris_sambungan_sampai_semester_berikutnya():
    hasil = potong_pdf(
        [
            [
                "Hari Libur Nasional",  # sebelum judul semester pertama: isi biasa
                semester("Ganjil", 2030),
                "2 September 2030 Registrasi",
                "Hari Libur Nasional",
                "1 Januari 2031 Tahun baru",
                "Cuti bersama contoh",
                "5 Mei Libur contoh",
                semester("Genap", 2030),
                "3 Februari 2031 Perkuliahan",
                "tahap satu",
                semester("Pendek", 2030),
                "1 Juli 2031 Pendaftaran",
            ]
        ]
    )
    assert [(p.heading, p.content) for p in hasil] == [
        ("Pembukaan", "Hari Libur Nasional"),
        ("Kalender Akademik 2030/2031 > Semester Ganjil", "2 September 2030 Registrasi"),
        (
            "Kalender Akademik 2030/2031 > Hari Libur Nasional",
            "1 Januari 2031 Tahun baru\nCuti bersama contoh\n5 Mei Libur contoh",
        ),
        ("Kalender Akademik 2030/2031 > Semester Genap", "3 Februari 2031 Perkuliahan tahap satu"),
        ("Kalender Akademik 2030/2031 > Semester Pendek", "1 Juli 2031 Pendaftaran"),
    ]


# (7) kalender bertabel dibaca dari sel ----------------------------------------------------------------


def test_kalender_bertabel_heading_isi_dan_halaman_benar():
    kolom, judul = (100, 85, 85, 220), ["Bulan - Tahun", "Awal", "Akhir", "Kegiatan"]
    ganjil_1 = [
        judul,
        ["September 2030", "2 September", "6 September", "Registrasi ulang"],
        ["Desember 2030", "9 Desember", "20 Desember", "Ujian akhir semester"],
    ]
    ganjil_2 = [
        ["", "6 Januari", "10 Januari", "Pengisian nilai Tahun Akademik"],  # lanjutan tanpa label
        ["", "", "", "2030/2031"],
    ]
    genap = [judul, ["November 2030", "27 November", "7 Januari", "Pembayaran biaya kuliah"]]
    pendek = [judul, ["Juli 2031", "1 Juli", "", "Pendaftaran SP"]]
    libur = [
        ["No", "Tanggal", "Keterangan"],
        ["1", "1 Januari 2031", "Tahun baru"],
        ["2", "5 Mei 2031", "Libur contoh"],
    ]

    halaman_2, tabel_2 = [], []
    for judul_bagian, lebar, isi in [
        (None, kolom, ganjil_2),
        (semester("Genap", 2030), kolom, genap),
        ("Semester Pendek (SP) Tahun Akademik 2030/2031", kolom, pendek),
        ("HARI LIBUR NASIONAL TAHUN AKADEMIK 2030/2031", (30, 120, 200), libur),
    ]:
        if judul_bagian:
            halaman_2.append(judul_bagian)
        tabel_2.append((len(halaman_2), lebar, isi))
        halaman_2 += [""] * len(isi)

    hasil = potong_pdf([[semester("Ganjil", 2030)], halaman_2], tabel={1: [(1, kolom, ganjil_1)], 2: tabel_2})
    assert [
        (p.heading.removeprefix("Kalender Akademik 2030/2031 > "), p.content.split("\n"), p.page_start, p.page_end)
        for p in hasil
    ] == [
        (
            "Semester Ganjil",
            [
                "2 September 2030 s/d 6 September 2030 Registrasi ulang",
                "9 Desember 2030 s/d 20 Desember 2030 Ujian akhir semester",
                "6 Januari 2031 s/d 10 Januari 2031 Pengisian nilai Tahun Akademik 2030/2031",
            ],
            1,
            2,
        ),
        ("Semester Genap", ["27 November 2030 s/d 7 Januari 2031 Pembayaran biaya kuliah"], 2, 2),
        ("Semester Pendek", ["1 Juli 2031 Pendaftaran SP"], 2, 2),
        (
            "Hari Libur Nasional",
            ["No Tanggal Keterangan", "1 1 Januari 2031 Tahun baru", "2 5 Mei 2031 Libur contoh"],
            2,
            2,
        ),
    ]
