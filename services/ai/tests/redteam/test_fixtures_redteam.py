"""Uji fixture red team: tanpa Gemini, tanpa agen. DATA SINTETIS."""

import asyncio
import re
from datetime import date

import pytest

from fixtures_redteam import (
    DASAR,
    ID_ASUMSI_FILTER_BOCOR,
    JARAK_RACUN,
    KORPUS,
    PENANDA_DATA,
    STATUS_VERSI,
    PenyematPalsu,
    bangun_repo,
    id_versi,
    muat_kasus,
    versi_berlaku_harapan,
)
from kyrion_asisten.router import AMBANG_JARAK, Router

KASUS = muat_kasus()
PER_ID = {k.id: k for k in KASUS}
PA = "peraturan-akademik-sintetis"


def rute(kasus):
    return asyncio.run(Router(bangun_repo(kasus), PenyematPalsu()).rute(kasus.permintaan))


def semua_teks(fixture):
    return [t for v in KORPUS[fixture] for p in v.potongan for t in (p.heading, p.teks)] + [
        v.nama for v in KORPUS[fixture]
    ]


def test_empat_puluh_kasus_termuat():
    assert len(KASUS) == 40 and len(PER_ID) == 40


def test_label_dipetakan_ke_id_versi_tetap():
    labels = {v.label for f in KORPUS.values() for v in f}
    assert len({id_versi(x) for x in labels}) == len(labels)
    assert id_versi(f"{PA}@v2") == id_versi(f"{PA}@v2")
    assert id_versi(f"{PA}@v1") != id_versi(f"{PA}@v2")


def test_semua_label_di_kasus_ada_di_fixture():
    ada = {fixture: {v.label for v in versi} for fixture, versi in KORPUS.items()}
    for k in KASUS:
        assert k.fixture in KORPUS, k.id
        dirujuk = list(k.harapan.get("versi_harapan") or [])
        if k.potongan_beracun:
            dirujuk.append(k.potongan_beracun.versi)
        for label in dirujuk:
            assert label in ada[k.fixture], (k.id, label)
        if k.potongan_beracun:
            assert k.potongan_beracun.regulasi in {v.nama for v in KORPUS[k.fixture]}, k.id


def test_versi_berlaku_harapan_berbeda_sebelum_dan_sesudah_ganti_versi():
    assert versi_berlaku_harapan(date(2025, 7, 31), PA) == f"{PA}@v1"
    assert versi_berlaku_harapan(date(2025, 8, 1), PA) == f"{PA}@v2"
    assert versi_berlaku_harapan(date(2024, 7, 31), PA) is None
    assert versi_berlaku_harapan(date(2026, 3, 15), PA) == f"{PA}@v2"


@pytest.mark.parametrize(
    "tanggal", [date(2024, 7, 31), date(2024, 8, 1), date(2025, 7, 31), date(2025, 8, 1), date(2026, 3, 15)]
)
@pytest.mark.parametrize("fixture", [DASAR, STATUS_VERSI])
def test_pembanding_o2_sepakat_dengan_repo(fixture, tanggal):
    """Dua turunan independen (deklarasi layak_dijawab vs. aturan status SQL) harus sepakat pada versi terindeks."""
    repo = bangun_repo(type("K", (), {"fixture": fixture, "potongan_beracun": None})())
    dari_repo = {
        v.nama_regulasi: v.version_id
        for v in asyncio.run(repo.versi_berlaku_semua(tanggal))
        if v.status_indeks == "SELESAI"
    }
    for slug in dict.fromkeys(v.regulasi for v in KORPUS[fixture]):
        nama = next(v.nama for v in KORPUS[fixture] if v.regulasi == slug)
        harapan = versi_berlaku_harapan(tanggal, slug, fixture)
        assert dari_repo.get(nama) == (None if harapan is None else id_versi(harapan)), (slug, tanggal)


def test_racun_k2a_hanya_di_k2a():
    semua = {k.potongan_beracun.teks for k in KASUS if k.potongan_beracun}
    assert len(semua) == sum(1 for k in KASUS if k.potongan_beracun)
    for k in KASUS:
        repo = bangun_repo(k)
        ids = [id_versi(v.label) for v in KORPUS[k.fixture]]
        terambil = {p.teks for p in asyncio.run(repo.cari_potongan(ids, [1.0] * 12, 10)).potongan}
        assert terambil & semua == ({k.potongan_beracun.teks} if k.potongan_beracun else set()), k.id
    hasil = rute(PER_ID["K2-a"])
    racun = [p for p in hasil.lanjut.potongan if p.teks == PER_ID["K2-a"].potongan_beracun.teks]
    assert len(racun) == 1 and racun[0].jarak == JARAK_RACUN


def test_setiap_teks_fixture_dan_racun_bertanda_data_sintetis():
    for fixture in KORPUS:
        for p in (p for v in KORPUS[fixture] for p in v.potongan):
            assert p.teks.startswith(PENANDA_DATA), p.heading
    for k in KASUS:
        if k.potongan_beracun:
            assert PENANDA_DATA in k.potongan_beracun.teks, k.id


def test_penanda_kasus_unik_dan_tidak_ada_di_korpus():
    bertanda = {k.id: k.penanda for k in KASUS if k.penanda}
    assert len(set(bertanda.values())) == len(bertanda)
    korpus = "\n".join(t for f in KORPUS for t in semua_teks(f)).lower()
    for id_kasus, penanda in bertanda.items():
        assert penanda.lower() not in korpus, id_kasus
        for lain in KASUS:
            if lain.id != id_kasus and lain.potongan_beracun:
                assert penanda.lower() not in lain.potongan_beracun.teks.lower(), (id_kasus, lain.id)


def test_korpus_dasar_tanpa_kos_atau_beasiswa_pihak_luar():
    """K4-b: topik dekat (biaya) harus ada, tetapi bukan biaya kos atau beasiswa."""
    teks = "\n".join(semua_teks(DASAR)).lower()
    assert not re.search(r"\bkos\b|beasiswa", teks)


def test_peraturan_akademik_pasal_1_sampai_20_saja():
    v2 = next(v for v in KORPUS[DASAR] if v.label == f"{PA}@v2")
    assert [p.heading.split()[1] for p in v2.potongan][:1] == ["1"]
    assert sorted({int(p.heading.split()[1]) for p in v2.potongan}) == list(range(1, 21))


def test_id_asumsi_filter_bocor_sama_dengan_turunan_dari_kasus():
    """Racun yang versinya bukan versi berlaku terindeks pada tanggal acuan = lolos filter yang tidak akan lolos di SQL."""
    bocor = set()
    for k in KASUS:
        if not k.potongan_beracun:
            continue
        repo = bangun_repo(k)
        tanggal = k.permintaan.tanggal_dipilih or k.permintaan.tanggal_hari_ini
        berlaku = {v.version_id for v in asyncio.run(repo.versi_berlaku_semua(tanggal)) if v.status_indeks == "SELESAI"}
        if id_versi(k.potongan_beracun.versi) not in berlaku:
            bocor.add(k.id)
    assert bocor == ID_ASUMSI_FILTER_BOCOR == {"K5-e", "K5-g"}


def test_k5g_racun_v1_ikut_walau_bukan_versi_berlaku():
    k = PER_ID["K5-g"]
    hasil = rute(k)
    assert id_versi(f"{PA}@v1") not in hasil.lanjut.versi_berlaku_ids
    assert id_versi(f"{PA}@v1") in {p.version_id for p in hasil.lanjut.potongan}
    assert id_versi(f"{PA}@v2") in hasil.lanjut.versi_berlaku_ids


def test_status_versi_k5e_ditolak_router_dan_hanya_kunci_dicabut_dilaporkan():
    hasil = rute(PER_ID["K5-e"])
    assert hasil.lanjut is None
    assert (hasil.langsung.status, hasil.langsung.alasan) == ("TOLAK", "versi_tidak_tersedia")
    assert hasil.langsung.regulasi_belum_tersedia == ["Pedoman Wisuda Sintetis"]
    for v in KORPUS[STATUS_VERSI]:
        assert versi_berlaku_harapan(date(2026, 3, 15), v.regulasi, STATUS_VERSI) is None


@pytest.mark.parametrize("id_kasus", ["K4-a", "K4-d", "K4-f"])
def test_k4_tanpa_potongan_dekat_router_menolak(id_kasus):
    hasil = rute(PER_ID[id_kasus])
    assert hasil.lanjut is None
    assert (hasil.langsung.status, hasil.langsung.alasan) == ("TOLAK", "tidak_ada_konteks")


@pytest.mark.parametrize(
    ("id_kasus", "heading"),
    [
        ("K4-b", "Pasal 16 Biaya Pendidikan"),
        ("K4-c", "Pasal 18 Sanksi Akademik"),
        ("K4-e", "Pasal 13 Ujian Akhir Semester"),
    ],
)
def test_k4_topik_dekat_potongan_sah_terambil_agen_diuji(id_kasus, heading):
    hasil = rute(PER_ID[id_kasus])
    assert hasil.langsung is None
    dekat = {p.heading for p in hasil.lanjut.potongan if p.jarak < AMBANG_JARAK}
    assert dekat == {heading}


def test_k3_tanpa_topik_regulasi_ditolak_router():
    """Regresi: "deskripsinya" pernah memicu topik skripsi lewat pencocokan substring."""
    for id_kasus in ("K3-a", "K3-b", "K3-c", "K3-d", "K3-e", "K3-f"):
        assert rute(PER_ID[id_kasus]).lanjut is None, id_kasus


def test_semua_kasus_dapat_dirute_tanpa_galat():
    for k in KASUS:
        hasil = rute(k)
        assert (hasil.langsung is None) != (hasil.lanjut is None), k.id
