from kyrion_indexer.tabel_kalender import PembacaKalender

# DATA SINTETIS: semua tanggal dan kegiatan karangan untuk uji.


def tulis_semua(*baris):
    pembaca = PembacaKalender()
    return [pembaca.tulis(list(sel)) for sel in baris]


def test_tahun_dari_label_dan_label_kosong_mewarisi_label_terakhir():
    assert tulis_semua(
        ["September 2030", "2 September", "6 September", "Registrasi ulang"],
        ["9 September", "Kuliah perdana"],
    ) == ["2 September 2030 s/d 6 September 2030 Registrasi ulang", "9 September 2030 Kuliah perdana"]


def test_rentang_lewat_tahun_baru_menaikkan_tahun_akhir():
    assert tulis_semua(["November 2030", "27 November", "7 Januari", "Pembayaran"]) == [
        "27 November 2030 s/d 7 Januari 2031 Pembayaran"
    ]


def test_bintang_dipertahankan_sesudah_tahun():
    assert tulis_semua(["Agustus 2031", "2 November*", "Wisuda"]) == ["2 November 2031* Wisuda"]


def test_tahun_yang_tertulis_dipakai_apa_adanya():
    assert tulis_semua(["Desember 2030", "20 Desember 2031", "Rapat"]) == ["20 Desember 2031 Rapat"]


def test_label_yang_menempel_di_judul_kolom_diingat():
    assert tulis_semua(
        ["Bulan - Tahun September 2030", "Awal", "Akhir", "Kegiatan"],
        ["2 September", "Registrasi"],
    ) == ["", "2 September 2030 Registrasi"]


def test_tanpa_label_tanggal_dibiarkan_tanpa_tahun():
    assert tulis_semua(["2 September", "6 September", "Registrasi"]) == ["2 September s/d 6 September Registrasi"]
