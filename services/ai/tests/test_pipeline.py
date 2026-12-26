"""Uji alur pekerjaan indeks dengan koneksi dan klien tiruan (tanpa DB, tanpa Gemini, tanpa GOOGLE_API_KEY).

Verifikasi memakai kriptografi sungguhan dari vektor TS (tests/vektor); embedding selalu tiruan.
Satu uji integrasi DB di akhir (dilewati tanpa env) memakai pola test_antrean.py.
"""

import asyncio
import io
import json
import logging
from contextlib import asynccontextmanager
from datetime import date

import pytest

from kyrion_indexer import antrean, pipeline
from kyrion_indexer.antrean import PekerjaanTidakBerjalan
from kyrion_indexer.embedding import DIMENSI, EmbeddingGagal, KunciDitolak
from kyrion_indexer.log import NAMA_LOGGER, buat_logger
from kyrion_indexer.pipeline import (
    BacaBerkasStorage,
    BerkasBermasalah,
    Dependensi,
    KonfigurasiRusak,
    StorageTidakTersedia,
    proses_antrean,
)
from kyrion_indexer.verifikasi import HasilVerifikasi, KeyringTidakValid, KunciIndukTidakValid, MAX_INPUT_BYTES
from pdf_sintetis import buat_pdf
from test_antrean import dengan_basis
from test_vektor_lintas_bahasa import VEKTOR, kasus_verifikasi

# DATA SINTETIS. RAHASIA hanya ada di pesan galat tiruan untuk membuktikan tidak bocor ke log.
RAHASIA = "postgresql://kyrion_indexer:SANDI-SINTETIS-BOCOR@host/db AIzaSy-KUNCI-SINTETIS"
JOB = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2c"
VERSI = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2b"
PDF = buat_pdf([["Pasal 1", "A", "1. Satu."], ["Pasal 2", "B", "1. Dua."], ["Pasal 3", "C", "1. Tiga."]], tanda=False)


def vektor(i=0):
    v = [0.0] * DIMENSI
    v[i % DIMENSI] = 1.0
    return v


def kasus(nama):
    return kasus_verifikasi(next(k for k in VEKTOR["verifikasi"] if k["nama"] == nama))


def baris_versi(kandidat, file_key="0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d.pdf"):
    return dict(
        id=kandidat.id,
        regulation_id=kandidat.regulation_id,
        version_number=kandidat.version_number,
        effective_date=date.fromisoformat(kandidat.effective_date),
        status=kandidat.status,
        file_key=file_key,
        file_name=kandidat.file_name,
        file_size=kandidat.file_size,
        file_sha256=kandidat.file_sha256,
        integrity_tag=kandidat.integrity_tag,
        signature=kandidat.signature,
        signing_key_id=kandidat.signing_key_id,
        approved_by_id=kandidat.approved_by_id,
        approved_at=kandidat.approved_at,
    )


class Koneksi:
    """Koneksi tiruan: mencatat urutan SQL dan batas transaksi; transaksi yang kena galat tercatat 'rollback'."""

    NAMA = {
        antrean.SQL_AMBIL: "ambil",
        antrean.SQL_PULIHKAN: "pulihkan",
        antrean.SQL_GAGAL: "gagal",
        antrean.SQL_KEMBALI: "kembali",
        antrean.SQL_SELESAI: "selesai",
        antrean.SQL_HAPUS_POTONGAN: "hapus",
        antrean.SQL_SISIPKAN_POTONGAN: "sisip",
        pipeline.SQL_VERSI: "versi",
        pipeline.SQL_KUNCI: "kunci",
        pipeline.SQL_AUDIT_GAGAL_VERIFIKASI: "audit",
    }

    def __init__(self, pekerjaan=(), versi=None, kunci=(), hasil=None, galat=None):
        self.pekerjaan = list(pekerjaan)  # tuple attempts per pekerjaan yang akan diklaim berurutan
        self.versi, self.kunci = versi, list(kunci)
        self.hasil, self.galat = hasil or {}, galat or {}
        self.events: list[tuple] = []
        self.kedalaman, self.tx_id, self.tx_hasil = 0, 0, {}

    def tulis(self):
        """Kejadian yang mengubah antrean/audit/potongan (tanpa klaim, pemulihan, dan pembacaan)."""
        return [
            e for e in self.events if e[0] == "x" and e[1] in ("gagal", "audit", "kembali", "hapus", "sisip", "selesai")
        ]

    def sql(self, *nama):
        return [e for e in self.events if e[0] in nama or (e[0] == "x" and e[1] in nama)]

    @asynccontextmanager
    async def transaction(self):
        """Transaksi bersarang = savepoint: hasil akhir ditentukan transaksi terluar (self.tx_hasil[id])."""
        self.kedalaman += 1
        if self.kedalaman == 1:
            self.tx_id += 1
        saya = self.tx_id
        try:
            yield
        except BaseException:
            self.kedalaman -= 1
            if self.kedalaman == 0:
                self.tx_hasil[saya] = "rollback"
            raise
        self.kedalaman -= 1
        if self.kedalaman == 0:
            self.tx_hasil[saya] = "commit"

    def _catat(self, sql, args):
        nama = self.NAMA[sql]
        self.events.append(("x", nama, args, self.tx_id if self.kedalaman else None))
        if nama in self.galat:
            raise self.galat[nama]
        return nama

    async def fetchrow(self, sql, *a):
        nama = self._catat(sql, a)
        if nama == "ambil":
            return {"id": JOB, "version_id": VERSI, "attempts": self.pekerjaan.pop(0)} if self.pekerjaan else None
        return self.versi

    async def fetch(self, sql, *a):
        nama = self._catat(sql, a)
        return self.kunci if nama == "kunci" else []

    async def execute(self, sql, *a):
        return self.hasil.get(self._catat(sql, a), "UPDATE 1")

    async def executemany(self, sql, baris):
        self._catat(sql, tuple(baris))


class Embed:
    def __init__(self, galat=None):
        self.panggilan, self.galat = [], galat

    def __call__(self, potongan):
        self.panggilan.append(list(potongan))
        if self.galat:
            raise self.galat
        return [vektor(i) for i, _ in enumerate(potongan)]


@pytest.fixture
def log():
    aliran = io.StringIO()
    logger = buat_logger(aliran)
    yield aliran, logger
    logging.getLogger(NAMA_LOGGER).handlers.clear()


def dep_dari(log, *, berkas=PDF, embed=None, verifikasi=None, kasus_=None, **lain):
    """Dependensi tiruan. `kasus_` memberi kunci induk, keyring dan berkas sungguhan dari vektor TS."""
    if kasus_ is not None:
        verif = {}
        berkas, kunci_induk, keyring = kasus_["berkas"], kasus_["kunci_induk"], kasus_["keyring"]
    else:
        verif = {"verifikasi": verifikasi or (lambda **kw: HasilVerifikasi(True))}
        kunci_induk, keyring = bytes(32), None
    return Dependensi(
        baca_berkas=lambda key: berkas,
        muat_kunci_induk=lambda: kunci_induk,
        muat_keyring=lambda: keyring,
        embed=embed or Embed(),
        logger=log[1],
        **verif,
        **lain,
    )


def jalankan(coro):
    return asyncio.run(coro)


def baris_kunci(kasus_):
    return [
        dict(
            id=k.id,
            public_key=k.public_key,
            status=k.status,
            created_at=k.created_at,
            rotated_at=k.rotated_at,
            revoked_at=k.revoked_at,
        )
        for k in kasus_["kunci_db"]
    ]


def koneksi_untuk(kasus_, attempts=1, **kw):
    return Koneksi(pekerjaan=[attempts], versi=baris_versi(kasus_["kandidat"]), kunci=baris_kunci(kasus_), **kw)


def isi_log(log):
    return [json.loads(b) for b in log[0].getvalue().splitlines()]


# ---- alur utama ----


def test_antrean_kosong_pulihkan_dulu_lalu_ambil_dan_selesai():
    k = Koneksi()
    hasil = jalankan(proses_antrean(k, dep_dari((None, logging.getLogger("x")))))
    assert (hasil.diproses, hasil.ditunda) == (0, False)
    assert [e[1] for e in k.sql("x")] == ["pulihkan", "ambil"]


def test_sukses_urutan_verifikasi_sebelum_ekstraksi_embedding_lalu_selesaikan_atomik(log, monkeypatch):
    urutan = []
    embed = Embed()
    asli_ekstrak = pipeline.ekstrak
    monkeypatch.setattr(pipeline, "ekstrak", lambda b, s=None: (urutan.append("ekstrak"), asli_ekstrak(b, s))[1])
    k = koneksi_untuk(kasus("positif: sah"))
    dep = dep_dari(
        log,
        embed=lambda p: (urutan.append("embed"), embed(p))[1],
        verifikasi=lambda **kw: (urutan.append("verifikasi"), HasilVerifikasi(True))[1],
    )
    hasil = jalankan(proses_antrean(k, dep))
    assert hasil.diproses == 1 and urutan == ["verifikasi", "ekstrak", "embed"]
    assert [e[1] for e in k.sql("x")] == ["pulihkan", "ambil", "versi", "kunci", "hapus", "sisip", "selesai", "ambil"]
    tulis = [e for e in k.tulis()]
    assert [e[1] for e in tulis] == ["hapus", "sisip", "selesai"]
    assert len({e[3] for e in tulis}) == 1 and None not in {e[3] for e in tulis}  # satu transaksi penulisan
    assert k.tx_hasil[tulis[0][3]] == "commit"
    assert len(embed.panggilan[0]) == 3
    peristiwa = {b["peristiwa"]: b for b in isi_log(log)}
    assert peristiwa["pekerjaan_selesai"]["jumlah"] == 3 and peristiwa["pekerjaan_mulai"]["percobaan"] == 1


def test_percobaan_melebihi_batas_langsung_gagal_percobaan_habis_tanpa_verifikasi(log):
    k = Koneksi(pekerjaan=[antrean.MAX_ATTEMPTS + 1])
    dep = dep_dari(log, verifikasi=lambda **kw: pytest.fail("tidak boleh diverifikasi"))
    jalankan(proses_antrean(k, dep))
    assert [e[1] for e in k.sql("x")] == ["pulihkan", "ambil", "gagal", "ambil"]
    assert k.tulis()[-1][2][1] == "percobaan-habis"


def test_percobaan_tepat_di_batas_masih_diproses(log):
    k = koneksi_untuk(kasus("positif: sah"), attempts=antrean.MAX_ATTEMPTS)
    jalankan(proses_antrean(k, dep_dari(log)))
    assert "selesai" in [e[1] for e in k.sql("x")]


# ---- gagal verifikasi: atomik dengan audit ----

GAGAL_VERIF = [k["nama"] for k in VEKTOR["verifikasi"] if not k["harapan"]["lolos"]]


@pytest.mark.parametrize("nama", GAGAL_VERIF)
def test_gagal_verifikasi_sungguhan_satu_transaksi_gagal_plus_audit_tanpa_ekstraksi(log, nama):
    k_ = next(x for x in VEKTOR["verifikasi"] if x["nama"] == nama)
    alasan = k_["harapan"]["alasan"]
    embed = Embed()
    k = koneksi_untuk(kasus(nama))
    jalankan(proses_antrean(k, dep_dari(log, kasus_=kasus(nama), embed=embed)))
    gagal, audit = k.tulis()[-2], k.tulis()[-1]
    assert (gagal[1], audit[1]) == ("gagal", "audit")
    assert gagal[3] == audit[3] and gagal[3] is not None  # tandai_gagal dan audit: SATU transaksi terluar
    assert k.tx_hasil[gagal[3]] == "commit"
    assert gagal[2][1] == alasan and audit[2] == (VERSI, alasan)
    assert embed.panggilan == [] and "hapus" not in [e[1] for e in k.sql("x")]
    assert "ekstraksi" not in json.dumps(isi_log(log))


def test_sql_audit_aksi_sistem_tanpa_pelaku_dan_tanpa_teks_dokumen():
    s = pipeline.SQL_AUDIT_GAGAL_VERIFIKASI
    assert "VALUES (NULL, 'GAGAL_VERIFIKASI', 'version', $1, $2)" in s and s.count("$") == 2


def test_audit_gagal_ditulis_berarti_rollback_status_gagal_tidak_tersisa(log):
    k = koneksi_untuk(kasus("berkas diubah satu bita"), galat={"audit": RuntimeError(RAHASIA)})
    with pytest.raises(RuntimeError):
        jalankan(proses_antrean(k, dep_dari(log, kasus_=kasus("berkas diubah satu bita"))))
    gagal, audit, kembali = k.tulis()
    assert (gagal[1], audit[1], kembali[1]) == ("gagal", "audit", "kembali")
    assert gagal[3] == audit[3] and k.tx_hasil[gagal[3]] == "rollback"  # status GAGAL ikut dibatalkan
    assert kembali[3] != gagal[3]  # pekerjaan dikembalikan lewat transaksi sendiri sebagai galat tak dikenal


@pytest.mark.parametrize("key,kode", [(None, "tanpa-berkas")])
def test_tanpa_file_key_gagal_verifikasi(log, key, kode):
    k = Koneksi(pekerjaan=[1], versi=baris_versi(kasus("positif: sah")["kandidat"], file_key=None))
    jalankan(proses_antrean(k, dep_dari(log)))
    assert k.tulis()[-1][2] == (VERSI, kode)


@pytest.mark.parametrize("kode", ["berkas-tidak-ada", "berkas-terlalu-besar", "berkas-tidak-valid"])
def test_berkas_bermasalah_gagal_verifikasi_dengan_audit(log, kode):
    def baca(_):
        raise BerkasBermasalah(kode)

    k = koneksi_untuk(kasus("positif: sah"))
    jalankan(
        proses_antrean(
            k,
            Dependensi(
                baca_berkas=baca,
                muat_kunci_induk=lambda: bytes(32),
                muat_keyring=lambda: None,
                embed=Embed(),
                logger=log[1],
            ),
        )
    )
    assert k.tulis()[-1][1:3] == ("audit", (VERSI, kode))


# ---- galat per pekerjaan ----


def test_ekstraksi_gagal_tandai_gagal_dengan_kode_tanpa_audit(log):
    k = koneksi_untuk(kasus("positif: sah"))
    # verifikasi sungguhan lolos, tetapi berkas vektor bukan PDF.
    jalankan(proses_antrean(k, dep_dari(log, kasus_=kasus("positif: sah"))))
    assert k.tulis()[-1][1] == "gagal" and k.tulis()[-1][2][1] == "ekstraksi-gagal"
    assert "audit" not in [e[1] for e in k.sql("x")]


def test_pdf_tanpa_teks_gagal_ekstraksi_kosong(log):
    k = koneksi_untuk(kasus("positif: sah"))
    jalankan(proses_antrean(k, dep_dari(log, berkas=buat_pdf([[]], footer=False, tanda=False))))
    assert k.tulis()[-1][2][1] == "ekstraksi-kosong"


def test_embedding_permanen_tandai_gagal_dengan_kode_saja(log):
    k = koneksi_untuk(kasus("positif: sah"))
    jalankan(proses_antrean(k, dep_dari(log, embed=Embed(EmbeddingGagal("embedding-tidak-valid", sementara=False)))))
    assert k.tulis()[-1][1:3] == ("gagal", (JOB, "embedding-tidak-valid"))
    assert "hapus" not in [e[1] for e in k.sql("x")]


def test_embedding_sementara_kembali_tanpa_kurangi_percobaan_dan_siklus_berhenti(log):
    k = Koneksi(pekerjaan=[1, 1], versi=baris_versi(kasus("positif: sah")["kandidat"]))
    hasil = jalankan(
        proses_antrean(k, dep_dari(log, embed=Embed(EmbeddingGagal("embedding-berulang-gagal", sementara=True))))
    )
    assert (hasil.diproses, hasil.ditunda) == (1, True)
    assert k.tulis()[-1][1:3] == ("kembali", (JOB, 0))  # 0 = tidak mengurangi percobaan
    assert [e[1] for e in k.sql("x")].count("ambil") == 1  # pekerjaan lain/sama tidak diklaim ulang di siklus ini
    assert any(b["peristiwa"] == "pekerjaan_ditunda" for b in isi_log(log))


def test_kunci_ditolak_kembalikan_dengan_kurangi_percobaan_lalu_hentikan_proses(log):
    k = Koneksi(pekerjaan=[2, 1], versi=baris_versi(kasus("positif: sah")["kandidat"]))
    with pytest.raises(KunciDitolak):
        jalankan(proses_antrean(k, dep_dari(log, embed=Embed(KunciDitolak()))))
    assert k.tulis()[-1][1:3] == ("kembali", (JOB, 1))
    assert [e[1] for e in k.sql("x")].count("ambil") == 1  # tidak ada pekerjaan lain yang diproses


@pytest.mark.parametrize(
    "galat,kode",
    [(KeyringTidakValid("x"), "keyring-tidak-valid"), (KunciIndukTidakValid("x"), "kunci-induk-tidak-valid")],
)
def test_keyring_atau_kunci_induk_rusak_hentikan_proses_dan_kembalikan_pekerjaan(log, galat, kode):
    def rusak():
        raise galat

    k = koneksi_untuk(kasus("positif: sah"))
    dep = Dependensi(
        baca_berkas=lambda _: PDF,
        muat_kunci_induk=rusak if kode.startswith("kunci") else (lambda: bytes(32)),
        muat_keyring=rusak if kode.startswith("keyring") else (lambda: None),
        embed=Embed(),
        logger=log[1],
    )
    with pytest.raises(KonfigurasiRusak) as g:
        jalankan(proses_antrean(k, dep))
    assert g.value.kode == kode and k.tulis()[-1][1:3] == ("kembali", (JOB, 1))
    assert "gagal" not in [e[1] for e in k.sql("x")] and "audit" not in [
        e[1] for e in k.sql("x")
    ]  # fail-closed, bukan GAGAL


def test_galat_tak_dikenal_tidak_ditelan_kembali_tanpa_kurangi_dan_log_tanpa_rahasia(log):
    k = koneksi_untuk(kasus("positif: sah"))
    with pytest.raises(RuntimeError):
        jalankan(proses_antrean(k, dep_dari(log, embed=Embed(RuntimeError(RAHASIA)))))
    assert k.tulis()[-1][1:3] == ("kembali", (JOB, 0))
    keluaran = log[0].getvalue()
    assert "SANDI-SINTETIS" not in keluaran and "AIzaSy" not in keluaran and "postgresql://" not in keluaran
    galat = next(b for b in isi_log(log) if b["peristiwa"] == "galat_tak_dikenal")
    assert galat["galat"] == "RuntimeError" and galat["job_id"] == JOB


def test_versi_tidak_ditemukan_adalah_galat_tak_dikenal(log):
    k = Koneksi(pekerjaan=[1], versi=None)
    with pytest.raises(LookupError):
        jalankan(proses_antrean(k, dep_dari(log)))
    assert k.tulis()[-1][1:3] == ("kembali", (JOB, 0))


def test_galat_saat_mengembalikan_tidak_menutupi_galat_asli(log):
    k = koneksi_untuk(kasus("positif: sah"), galat={"kembali": ConnectionError(RAHASIA)})
    with pytest.raises(RuntimeError):
        jalankan(proses_antrean(k, dep_dari(log, embed=Embed(RuntimeError("asli")))))
    assert "SANDI-SINTETIS" not in log[0].getvalue()


def test_pekerjaan_diambil_pihak_lain_dicatat_dan_siklus_lanjut(log):
    k = Koneksi(pekerjaan=[1, 1], versi=baris_versi(kasus("positif: sah")["kandidat"]), hasil={"selesai": "UPDATE 0"})
    hasil = jalankan(proses_antrean(k, dep_dari(log)))
    assert hasil.diproses == 2 and any(b["peristiwa"] == "pekerjaan_hilang" for b in isi_log(log))


def test_maks_membatasi_jumlah_pekerjaan(log):
    k = Koneksi(pekerjaan=[1, 1, 1], versi=baris_versi(kasus("positif: sah")["kandidat"]))
    assert jalankan(proses_antrean(k, dep_dari(log), maks=2)).diproses == 2


def test_pulihkan_basi_dicatat_bila_ada(log, monkeypatch):
    async def pulih(conn):
        return 2, 1

    monkeypatch.setattr(pipeline.antrean, "pulihkan_basi", pulih)
    jalankan(proses_antrean(Koneksi(), dep_dari(log)))
    assert [(b["peristiwa"], b["jumlah"]) for b in isi_log(log)] == [
        ("antrean_dipulihkan", 2),
        ("antrean_basi_gagal", 1),
    ]


def test_halaman_bergambar_minim_teks_dicatat_nomor_halamannya_saja(log):
    pdf = buat_pdf(
        [["Pasal 1", "A", "1. Satu."], ["Pasal 2", "B", "1. Dua."], ["Pasal 3", "C", "1. Tiga."], ["x"]],
        tanda=False,
        gambar_pada=[4],
    )
    jalankan(proses_antrean(koneksi_untuk(kasus("positif: sah")), dep_dari(log, berkas=pdf)))
    assert [b["halaman"] for b in isi_log(log) if b["peristiwa"] == "halaman_minim_teks"] == [4]


# ---- pembaca berkas penyimpanan ----

KUNCI = "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d.pdf"


def test_baca_berkas_storage_membaca_berkas_yang_sah(tmp_path):
    (tmp_path / KUNCI).write_bytes(b"%PDF isi")
    assert BacaBerkasStorage(tmp_path)(KUNCI) == b"%PDF isi"


@pytest.mark.parametrize(
    "kunci",
    [
        "../x.pdf",
        "a/b.pdf",
        "x.pdf",
        KUNCI.upper(),
        KUNCI + "x",
        "",
        "..\\x.pdf",
        "0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a2d.pdf/../../x",
    ],
)
def test_baca_berkas_storage_menolak_kunci_tidak_sah_atau_traversal(tmp_path, kunci):
    with pytest.raises(BerkasBermasalah) as g:
        BacaBerkasStorage(tmp_path)(kunci)
    assert g.value.kode == "berkas-tidak-valid"


def test_baca_berkas_storage_hilang_dan_terlalu_besar(tmp_path):
    with pytest.raises(BerkasBermasalah) as g:
        BacaBerkasStorage(tmp_path)(KUNCI)
    assert g.value.kode == "berkas-tidak-ada"
    (tmp_path / KUNCI).write_bytes(bytes(MAX_INPUT_BYTES + 1))
    with pytest.raises(BerkasBermasalah) as g:
        BacaBerkasStorage(tmp_path)(KUNCI)
    assert g.value.kode == "berkas-terlalu-besar"
    (tmp_path / KUNCI).write_bytes(bytes(MAX_INPUT_BYTES))  # tepat di batas: sah
    assert len(BacaBerkasStorage(tmp_path)(KUNCI)) == MAX_INPUT_BYTES


def test_baca_berkas_storage_symlink_keluar_root_ditolak(tmp_path):
    luar = tmp_path / "luar"
    luar.mkdir()
    (luar / "rahasia.pdf").write_bytes(b"x")
    root = tmp_path / "root"
    root.mkdir()
    try:
        (root / KUNCI).symlink_to(luar / "rahasia.pdf")
    except (OSError, NotImplementedError):
        pytest.skip("symlink tidak diizinkan di lingkungan ini")
    with pytest.raises(BerkasBermasalah):
        BacaBerkasStorage(root)(KUNCI)


# ---- root storage bermasalah (lingkungan) vs berkas versi bermasalah (per versi) ----


def test_max_attempts_hanya_satu_sumber():
    from kyrion_indexer import konfigurasi

    assert not hasattr(konfigurasi, "MAX_ATTEMPTS")
    assert pipeline.MAX_ATTEMPTS is antrean.MAX_ATTEMPTS and antrean.MAX_ATTEMPTS == 3


def test_baca_berkas_root_tidak_ada_atau_bukan_direktori_adalah_storage_tidak_tersedia(tmp_path):
    (tmp_path / "bukan-folder").write_bytes(b"x")
    for root in (tmp_path / "hilang", tmp_path / "bukan-folder"):
        with pytest.raises(StorageTidakTersedia):
            BacaBerkasStorage(root)(KUNCI)


def test_baca_berkas_root_sehat_tetapi_kunci_tidak_valid_tetap_berkas_bermasalah(tmp_path):
    with pytest.raises(BerkasBermasalah) as g:
        BacaBerkasStorage(tmp_path)("bukan-kunci")
    assert g.value.kode == "berkas-tidak-valid"
    with pytest.raises(StorageTidakTersedia):  # root rusak didahulukan: galat lingkungan tidak tertutup galat per versi
        BacaBerkasStorage(tmp_path / "hilang")("bukan-kunci")


@pytest.mark.parametrize("galat", [PermissionError("x"), OSError(5, "I/O"), TimeoutError("mount")])
def test_baca_berkas_galat_io_saat_membuka_adalah_storage_tidak_tersedia(tmp_path, monkeypatch, galat):
    (tmp_path / KUNCI).write_bytes(b"x")

    def buka(self, *a, **kw):
        raise galat

    monkeypatch.setattr(type(tmp_path), "open", buka)
    with pytest.raises(StorageTidakTersedia):
        BacaBerkasStorage(tmp_path)(KUNCI)


def test_baca_berkas_nama_berkas_ternyata_folder_adalah_berkas_tidak_valid(tmp_path):
    (tmp_path / KUNCI).mkdir()
    with pytest.raises(BerkasBermasalah) as g:
        BacaBerkasStorage(tmp_path)(KUNCI)
    assert g.value.kode == "berkas-tidak-valid"


@pytest.mark.parametrize("root", ["hilang", "bukan-folder"])
def test_root_storage_bermasalah_hentikan_proses_tanpa_gagal_dan_tanpa_audit(log, tmp_path, root):
    (tmp_path / "bukan-folder").write_bytes(b"x")
    embed = Embed()
    k = koneksi_untuk(kasus("positif: sah"))
    dep = Dependensi(
        baca_berkas=BacaBerkasStorage(tmp_path / root),
        muat_kunci_induk=lambda: bytes(32),
        muat_keyring=lambda: None,
        embed=embed,
        logger=log[1],
    )
    with pytest.raises(KonfigurasiRusak) as g:
        jalankan(proses_antrean(k, dep))
    assert g.value.kode == "storage-tidak-tersedia"
    assert [e[1:3] for e in k.tulis()] == [("kembali", (JOB, 1))]  # hanya dikembalikan, jatah dikembalikan
    nama = [e[1] for e in k.sql("x")]
    assert "gagal" not in nama and "audit" not in nama and embed.panggilan == []
    assert [e[1] for e in k.sql("x")].count("ambil") == 1  # pekerjaan lain tidak diklaim
    assert any(b["peristiwa"] == "proses_berhenti" and b["kode"] == "storage-tidak-tersedia" for b in isi_log(log))


def test_cli_root_storage_rusak_keluar_2(monkeypatch, tmp_path):
    import kyrion_indexer.__main__ as cli

    async def jalankan_palsu(konfigurasi, args, logger):
        raise KonfigurasiRusak("storage-tidak-tersedia")

    monkeypatch.setattr(cli, "jalankan", jalankan_palsu)
    for nama, isi in (("keyring.json", "{}"), ("induk.key", "00" * 32)):
        (tmp_path / nama).write_text(isi, encoding="utf-8")
    env = {
        "KYRION_INDEXER_DB_URL": "postgresql://u:p@h/d",
        "GOOGLE_API_KEY": "k",
        "KYRION_STORAGE_DIR": str(tmp_path),
        "KYRION_KEYRING_FILE": str(tmp_path / "keyring.json"),
        "KYRION_MASTER_KEY_FILE": str(tmp_path / "induk.key"),
    }
    assert cli.main(["sekali"], env=env) == 2
    logging.getLogger(NAMA_LOGGER).handlers.clear()


@pytest.mark.parametrize(
    ("kode", "siapkan"),
    [
        ("berkas-tidak-ada", lambda root: None),
        ("berkas-terlalu-besar", lambda root: (root / KUNCI).write_bytes(bytes(MAX_INPUT_BYTES + 1))),
    ],
)
def test_root_sehat_berkas_versi_bermasalah_tetap_gagal_verifikasi_dengan_audit(log, tmp_path, kode, siapkan):
    siapkan(tmp_path)
    k = koneksi_untuk(kasus("positif: sah"))
    k.versi = baris_versi(kasus("positif: sah")["kandidat"], file_key=KUNCI)
    dep = Dependensi(
        baca_berkas=BacaBerkasStorage(tmp_path),
        muat_kunci_induk=lambda: bytes(32),
        muat_keyring=lambda: None,
        embed=Embed(),
        logger=log[1],
    )
    jalankan(proses_antrean(k, dep))
    gagal, audit = k.tulis()
    assert (gagal[1], audit[1]) == ("gagal", "audit") and gagal[2][1] == kode and audit[2] == (VERSI, kode)
    assert gagal[3] == audit[3] and k.tx_hasil[gagal[3]] == "commit"


def test_root_sehat_kunci_berkas_tidak_valid_di_db_tetap_gagal_verifikasi_dengan_audit(log, tmp_path):
    k = Koneksi(
        pekerjaan=[1],
        versi=baris_versi(kasus("positif: sah")["kandidat"], file_key="../../etc/passwd"),
        kunci=baris_kunci(kasus("positif: sah")),
    )
    dep = Dependensi(
        baca_berkas=BacaBerkasStorage(tmp_path),
        muat_kunci_induk=lambda: bytes(32),
        muat_keyring=lambda: None,
        embed=Embed(),
        logger=log[1],
    )
    jalankan(proses_antrean(k, dep))
    assert k.tulis()[-1][1:3] == ("audit", (VERSI, "berkas-tidak-valid"))


# ---- integrasi DB ----


@dengan_basis
async def test_integrasi_gagal_verifikasi_menulis_gagal_dan_audit_atomik(basis, indexer):
    j, v = await basis.pekerjaan()  # versi DRAF tanpa berkas -> 'tanpa-berkas'
    dep = Dependensi(
        baca_berkas=lambda _: pytest.fail("tidak dibaca"),
        muat_kunci_induk=lambda: bytes(32),
        muat_keyring=lambda: None,
        embed=Embed(),
        logger=logging.getLogger(NAMA_LOGGER),
    )
    try:
        await proses_antrean(indexer, dep, maks=1)
        b = await basis.baris(j)
        assert (b["status"], b["failure_reason"]) == ("GAGAL", "tanpa-berkas") and b["finished_at"] is not None
        audit = await basis.admin.fetch(
            "SELECT actor_id, action::text AS action, object_type, keterangan FROM audit_logs WHERE object_id = $1", v
        )
        assert [tuple(r.values()) for r in audit] == [(None, "GAGAL_VERIFIKASI", "version", "tanpa-berkas")]
    finally:
        await basis.admin.execute("DELETE FROM audit_logs WHERE object_id = $1", v)
