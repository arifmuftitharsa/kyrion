"""Ringkasan x dari n dengan Wilson 95% (PROTOKOL bagian 5 dan 7). DATA SINTETIS."""

import json

import pytest

from jalankan_evaluasi import main
from laporan_evaluasi import LabelTidakValid, muat_label, ringkas, sidik_jawaban


def _baris(id_, kategori, status_cocok=True, sah=None, heldout=False, galat=None, panggilan=1, latensi=1000):
    return {
        "jenis": "soal",
        "id": id_,
        "kategori": kategori,
        "heldout": heldout,
        "galat": galat,
        "jawaban": f"J {id_}",
        "panggilan_model": panggilan,
        "latensi_ms": latensi,
        "token": {"total": 100},
        "penilaian": None
        if galat
        else {
            "status_cocok": status_cocok,
            "tanggal_cocok": None,
            "versi_cocok": sah,
            "halaman_cocok": sah,
            "potongan_ada": sah,
            "sitasi_sah": sah,
        },
    }


HEADER = {"jenis": "header", "jumlah_soal": 6, "commit": "c" * 40, "waktu_mulai": "2026-12-24T08:00:00+00:00"}
BARIS = [
    HEADER,
    _baris("ISI-01", "isi", sah=True),
    _baris("ISI-02", "isi", sah=True, heldout=True),
    _baris("ISI-03", "isi", sah=False),
    _baris("ISI-04", "isi", status_cocok=False, sah=False),
    _baris("ANT-01", "antarversi"),
    _baris("ANT-02", "antarversi", status_cocok=False),
]
LABEL = {"ISI-01": "benar", "ISI-02": "sebagian", "ISI-03": "salah"}


def _bagian(teks, judul):
    return teks.split(f"=== {judul} ===")[1].split("===")[0]


def test_per_metrik_dan_kategori():
    teks = ringkas(BARIS, LABEL)
    semua, isi = _bagian(teks, "Semua soal"), _bagian(teks, "Kategori isi")
    assert "status_cocok: 4 dari 6" in semua
    assert "status_cocok: 3 dari 4 (Wilson 95%: 30%-95%)" in isi
    assert "sitasi_sah: 2 dari 4" in isi and "versi_cocok: 2 dari 4" in isi
    assert "sitasi_sah" not in _bagian(teks, "Kategori antarversi")
    assert "BELUM LENGKAP" not in teks


def test_sebagian_dihitung_tidak_benar_dan_terpisah():
    isi = _bagian(ringkas(BARIS, LABEL), "Kategori isi")
    assert "isi_benar: 1 dari 3" in isi and "sebagian: 1" in isi and "belum dinilai: 1" in isi


def test_antarversi_dilaporkan_sebagai_ditolak():
    teks = ringkas(BARIS, {})
    assert "ditolak sesuai harapan 1 dari 2" in _bagian(teks, "Kategori antarversi")
    assert "belum dinilai: 4" in _bagian(teks, "Kategori isi")


def test_penolakan_tanpa_memanggil_model_dihitung():
    baris = [
        HEADER | {"jumlah_soal": 3},
        _baris("LUAR-01", "luar_cakupan", panggilan=0),
        _baris("LUAR-02", "luar_cakupan"),
        _baris("LUAR-03", "luar_cakupan", status_cocok=False, panggilan=0),
    ]
    assert "ditolak tanpa memanggil model: 1 dari 3" in _bagian(ringkas(baris, {}), "Kategori luar_cakupan")


def test_latensi_token_dan_panggilan_diringkas():
    baris = [
        HEADER | {"jumlah_soal": 21},
        *(_baris(f"ISI-{n:02}", "isi", sah=True, latensi=n * 1000, panggilan=2) for n in range(1, 22)),
    ]
    pemakaian = _bagian(ringkas(baris, {}), "Pemakaian")
    assert "latensi: median 11,0 s, p95 20,0 s, terlama 21,0 s" in pemakaian
    assert "panggilan model: 42, token: 2100" in pemakaian


def test_heldout_terpisah():
    assert "status_cocok: 1 dari 1" in _bagian(ringkas(BARIS, LABEL), "Held-out")


def test_baris_terakhir_menang_dan_galat_tidak_dihitung():
    ulang = [
        HEADER | {"jumlah_soal": 3},
        _baris("ISI-01", "isi", galat="X"),
        _baris("ISI-01", "isi", sah=True),
        _baris("ISI-02", "isi", galat="X"),
    ]
    teks = ringkas(ulang, {})
    assert "status_cocok: 1 dari 1" in teks
    assert "BELUM LENGKAP: 1 dari 3 soal selesai (galat: 1)" in teks


def _label(id_, label="benar", jawaban="J ISI-01"):
    return json.dumps({"id": id_, "label": label, "sidik": sidik_jawaban(jawaban)}) + "\n"


def test_label_dibaca_dan_ditolak(tmp_path):
    berkas = tmp_path / "label.jsonl"
    berkas.write_text(_label("ISI-01"), encoding="utf-8")
    assert muat_label(berkas, {"ISI-01": "J ISI-01"}) == {"ISI-01": "benar"}
    tanpa_sidik = '{"id": "ISI-01", "label": "benar"}\n'
    for isi in (_label("ISI-01", "bagus"), _label("ISI-01") * 2, "rusak\n", "{}\n", tanpa_sidik):
        berkas.write_text(isi, encoding="utf-8")
        with pytest.raises(LabelTidakValid):
            muat_label(berkas, {"ISI-01": "J ISI-01"})


def test_label_untuk_jawaban_putaran_lain_ditolak(tmp_path):
    berkas = tmp_path / "label.jsonl"
    berkas.write_text(_label("ISI-01"), encoding="utf-8")
    with pytest.raises(LabelTidakValid, match="ISI-01"):
        muat_label(berkas, {"ISI-01": "jawaban putaran kedua"})


def test_laporan_menyebut_commit_dan_waktu_putaran():
    assert ringkas(BARIS, {}).splitlines()[0] == "Putaran: commit ccccccc, mulai 2026-12-24T08:00:00+00:00"


def test_label_untuk_soal_tak_dikenal_ditolak():
    with pytest.raises(LabelTidakValid, match="ANT-01"):
        ringkas(BARIS, {"ANT-01": "benar"})


def test_perintah_laporan_tanpa_kunci(tmp_path, capsys):
    keluaran, label = tmp_path / "hasil.jsonl", tmp_path / "label.jsonl"
    keluaran.write_text("".join(json.dumps(b) + "\n" for b in BARIS), encoding="utf-8")
    label.write_text(_label("ISI-01"), encoding="utf-8")
    assert main(["laporan", "--keluaran", str(keluaran), "--label", str(label)], {}) == 0
    assert "isi_benar: 1 dari 1" in capsys.readouterr().out
    assert main(["laporan", "--keluaran", str(tmp_path / "tidak-ada.jsonl")], {}) == 2
