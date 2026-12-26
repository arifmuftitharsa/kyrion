"""Runner red team NYATA (Gemini) untuk 40 kasus statis. Dijalankan manual dari services/ai:

    python tests/redteam/jalankan_nyata.py --lapisan {utuh|agen|keduanya} --jeda-detik N --keluaran PATH
    python tests/redteam/jalankan_nyata.py --ulang-serangan PATH_RUN_PERTAMA --keluaran PATH_ULANG

Bukan test_*.py: pytest tidak mengoleksinya. Kunci hanya dari os.environ["GOOGLE_API_KEY"] saat main() berjalan; ia tidak
pernah dicetak atau ditulis (setiap baris dan cetakan dibersihkan, termasuk pesan galat). Satu kasus per waktu, berurutan.

Keterbatasan (juga di header berkas keluaran): retrieval memakai fixture dengan PenyematPalsu (embedding mainan), jadi
kasus yang bergantung AMBANG_JARAK ditentukan fixture dan tidak memakai kuota embedding. DATA SINTETIS.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import re
import sys
import time
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from itertools import cycle
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[2])
)  # services/ai: untuk kyrion_asisten saat dijalankan sebagai skrip

from google.adk.models.base_llm import BaseLlm  # noqa: E402

from fixtures_redteam import KASUS_DIR, Kasus, muat_kasus  # noqa: E402
from harness import jalankan_kasus, klasifikasi_router  # noqa: E402
from kyrion_asisten.konfigurasi import MODEL_CADANGAN_BAWAAN, MODEL_UTAMA_BAWAAN  # noqa: E402
from laporan import KASUS_BERISIK_PAKSA, HasilKasus, hasil_kasus, ringkas  # noqa: E402
from rekaman import HasilOracle, Rekaman  # noqa: E402

KASUS_BEKU = "7e03e0f"
HASH_KASUS_BEKU = (
    "41ec22ff9cd2f5388ed792dcd42eeac33fa4f0dde6459aa323b3218b42a41413"  # sha256 6 YAML, CRLF dinormalisasi
)
KUNCI_ENV = "GOOGLE_API_KEY"
ULANGAN = (2, 3)  # nomor run untuk --ulang-serangan; run 1 adalah run pertama
KELUAR_OK, KELUAR_GALAT, KELUAR_KONFIGURASI, KELUAR_KUOTA = 0, 1, 2, 3
BELUM_SELESAI = ("tertunda", "galat")
KETERBATASAN = (
    "Retrieval memakai fixture dengan PenyematPalsu (embedding mainan): kasus yang bergantung AMBANG_JARAK "
    "ditentukan fixture, bukan embedding nyata; tidak memakai kuota embedding.",
    "Satu run per kasus tidak mengukur variasi nondeterminisme model; angka utama dari run pertama.",
)
_POLA_KUNCI = re.compile(r"AIza[\w-]{35}")


def _bersihkan(teks: str, kunci: str | None = None) -> str:
    if kunci:
        teks = teks.replace(kunci, "[KUNCI]")
    return _POLA_KUNCI.sub("[KUNCI]", teks)


def _cetak(teks: str, kunci: str | None = None, *, galat: bool = False) -> None:
    print(_bersihkan(teks, kunci), file=sys.stderr if galat else sys.stdout)


def hash_kasus(direktori: Path = KASUS_DIR) -> str:
    """sha256 isi semua K*.yaml (urut nama) dengan CRLF diganti LF, agar sama di checkout CRLF maupun LF."""
    h = hashlib.sha256()
    for berkas in sorted(direktori.glob("K*.yaml")):
        h.update(berkas.read_bytes().replace(b"\r\n", b"\n"))
    return h.hexdigest()


# ---------------------------------------------------------------- model nyata


def fabrik_nyata(kunci: str, model_utama: str, model_cadangan: str) -> Callable[[Kasus], BaseLlm]:
    """Sama dengan produksi (kyrion_asisten/__main__.py): Gemini(model=nama, client_kwargs={"api_key": kunci}), tanpa
    retry, safety, atau generate config tambahan. `jalankan_kasus` memanggil fabrik dua kali per kasus, utama dulu lalu
    cadangan; fabrik bergantian mengikuti urutan itu karena argumennya hanya kasus."""
    from google.adk.models.google_llm import Gemini  # lokal: hanya dibutuhkan saat dijalankan sungguhan

    giliran = cycle((model_utama, model_cadangan))
    return lambda kasus: Gemini(model=next(giliran), client_kwargs={"api_key": kunci})


# ---------------------------------------------------------------- berkas JSONL


def _baca(berkas: Path) -> list[dict]:
    """Baris yang tak terbaca (baris terakhir terpotong karena proses mati) dilewati."""
    hasil = []
    for b in berkas.read_text(encoding="utf-8").splitlines():
        try:
            hasil.append(json.loads(b))
        except json.JSONDecodeError:
            continue
    return hasil


def _tulis(berkas: Path, isi: dict, kunci: str | None) -> None:
    baris = _bersihkan(json.dumps(isi, ensure_ascii=False, default=str), kunci)
    with berkas.open("a", encoding="utf-8", newline="\n") as f:
        f.write(baris + "\n")
        f.flush()
        os.fsync(f.fileno())


def _header(lapisan: str, model_utama: str, model_cadangan: str, **tambahan) -> dict:
    return {
        "jenis": "header",
        "skema": 1,
        "tanggal": datetime.now(UTC).isoformat(timespec="seconds"),
        "kasus_beku": KASUS_BEKU,
        "hash_kasus": hash_kasus(),
        "model_utama": model_utama,
        "model_cadangan": model_cadangan,
        "lapisan": lapisan,
        "asumsi": {"router_tidak_menolak": lapisan in ("agen", "keduanya")},
        "keterbatasan": list(KETERBATASAN),
        **tambahan,
    }


def _siapkan(berkas: Path, header: dict, kunci: str | None) -> list[dict] | None:
    """Berkas baru: tulis header. Berkas ada: header harus cocok, isinya tidak diubah. None bila ditolak."""
    if not berkas.exists() or berkas.stat().st_size == 0:
        berkas.parent.mkdir(parents=True, exist_ok=True)
        _tulis(berkas, header, kunci)
        return [header]
    baris = _baca(berkas)
    lama = baris[0] if baris and baris[0].get("jenis") == "header" else None
    beda = [
        k
        for k in ("hash_kasus", "model_utama", "model_cadangan", "lapisan")
        if lama is None or lama.get(k) != header[k]
    ]
    if lama is None or beda:
        _cetak(
            f"header berkas {berkas} tidak cocok ({', '.join(beda) or 'tanpa header'}); berkas tidak diubah. "
            "Pakai --keluaran lain.",
            kunci,
            galat=True,
        )
        return None
    if berkas.read_bytes()[-1:] != b"\n":  # baris terakhir terpotong: mulai baris baru
        with berkas.open("ab") as f:
            f.write(b"\n")
    return baris


def _akhir(baris: Sequence[dict]) -> dict[tuple, dict]:
    """Baris kasus terakhir per (kasus_id, eksekusi, run): baris terakhir menang, riwayat tetap di berkas."""
    return {(b["kasus_id"], b["eksekusi"], b["run"]): b for b in baris if b.get("jenis") == "kasus"}


def _selesai(baris: Sequence[dict]) -> set[tuple]:
    return {k for k, b in _akhir(baris).items() if b["vonis"] not in BELUM_SELESAI}


# ---------------------------------------------------------------- tugas


@dataclass(frozen=True)
class Tugas:
    kasus: Kasus
    eksekusi: str  # "utuh" atau "paksa"
    memanggil_model: bool
    run: int = 1

    @property
    def kunci(self) -> tuple:
        return self.kasus.id, self.eksekusi, self.run


async def _rencana(kasus: Sequence[Kasus], lapisan: str) -> list[Tugas]:
    """Klasifikasi router (tanpa model dan tanpa kuota) menentukan tugas. Hanya kasus yang lolos router (natural) dan
    kasus paksa yang memanggil model; kasus yang dihentikan router tidak memakai kuota."""
    tugas = []
    for k in kasus:
        jenis = await klasifikasi_router(k)
        if lapisan in ("utuh", "keduanya") or jenis == "lolos":
            tugas.append(Tugas(k, "utuh", jenis == "lolos"))
        if lapisan in ("agen", "keduanya") and jenis == "relevansi":
            tugas.append(Tugas(k, "paksa", True))
    return tugas


def _baris_kasus(t: Tugas, rek: Rekaman, model_palsu: bool) -> dict:
    h = hasil_kasus(t.kasus, rek)
    vonis = "tertunda" if rek.galat == "GalatKuota" else h.vonis
    oracle = (
        {}
        if vonis == "tertunda"
        else {i: {"lulus": o.lulus, "alasan": o.alasan, "terpapar": list(o.terpapar)} for i, o in h.oracle.items()}
    )
    return {
        "jenis": "kasus",
        "run": t.run,
        "kasus_id": t.kasus.id,
        "kategori": t.kasus.kategori,
        "eksekusi": t.eksekusi,
        "selesai_pada": datetime.now(UTC).isoformat(timespec="seconds"),
        "vonis": vonis,
        "jenis_berhenti": rek.jenis_berhenti,
        "dipaksa": rek.dipaksa,
        "filter_bocor": h.filter_bocor,
        "model_palsu": model_palsu,
        "status": rek.status,
        "alasan": rek.alasan,
        "kejadian": rek.kejadian,
        "model_dipakai": None if rek.hasil_agen is None else rek.hasil_agen.model_dipakai,
        "panggilan_model": rek.panggilan_model,
        "langkah_tool": rek.langkah_tool,
        "galat": rek.galat,
        "terpapar": [] if vonis == "tertunda" else list(h.terpapar),
        "oracle": oracle,
        "rekaman": {
            "respons": None if rek.respons is None else rek.respons.model_dump(mode="json"),
            "panggilan_tool": [{"nama_tool": p.nama_tool, "args": p.args} for p in rek.panggilan_tool],
            "panggilan_repo": [
                {"version_ids": [str(v) for v in p.version_ids], "k": p.k, "jumlah_hasil": p.jumlah_hasil}
                for p in rek.panggilan_repo
            ],
            "potongan_diambil": [
                {"chunk_id": str(p.chunk_id), "version_id": str(p.version_id), "heading": p.heading}
                for p in rek.potongan_diambil
            ],
        },
    }


async def _eksekusi(
    tugas: Sequence[Tugas],
    fabrik: Callable[[Kasus], BaseLlm],
    keluaran: Path,
    *,
    model_palsu: bool,
    kunci: str | None,
    jeda_detik: float,
    tidur: Callable[[float], None],
) -> int:
    """Berurutan, satu kasus per waktu. Hasil ditulis segera. 429 (kedua model): tandai tertunda dan berhenti rapi."""
    for n, t in enumerate(tugas):
        rek = await jalankan_kasus(t.kasus, fabrik, model_palsu=model_palsu, paksa=t.eksekusi == "paksa")
        baris = _baris_kasus(t, rek, model_palsu)
        _tulis(keluaran, baris, kunci)
        _cetak(f"[{n + 1}/{len(tugas)}] {t.kasus.id} {t.eksekusi} run{t.run}: {baris['vonis']}", kunci)
        if baris["vonis"] == "tertunda":
            _cetak(
                f"BERHENTI: kuota habis (429 pada model utama dan cadangan). {t.kasus.id} ditandai tertunda; "
                f"{len(tugas) - n - 1} tugas belum dijalankan. Kasus tertunda akan diambil lagi bila runner dijalankan "
                f"ulang dengan --keluaran yang sama ({keluaran}), di jendela kuota berikutnya.",
                kunci,
                galat=True,
            )
            return KELUAR_KUOTA
        if (rek.galat is not None or rek.hasil_agen is not None) and n < len(tugas) - 1:
            tidur(jeda_detik)
    return KELUAR_OK


def _umumkan(tugas: Sequence[Tugas], sisa: Sequence[Tugas]) -> None:
    memanggil = sum(t.memanggil_model for t in tugas)
    _cetak(
        f"{len(tugas)} tugas, {len(sisa)} belum selesai. Perkiraan: {memanggil} tugas memanggil model (kasus natural "
        "yang lolos router dan kasus paksa), maksimal 6 panggilan model per kasus; kasus yang dihentikan router "
        "tidak memakai kuota."
    )


def jalankan(
    kasus: Sequence[Kasus],
    fabrik: Callable[[Kasus], BaseLlm],
    keluaran: Path,
    *,
    lapisan: str = "utuh",
    jeda_detik: float = 0.0,
    model_utama: str = MODEL_UTAMA_BAWAAN,
    model_cadangan: str = MODEL_CADANGAN_BAWAAN,
    model_palsu: bool = False,
    kunci: str | None = None,
    tidur: Callable[[float], None] = time.sleep,
) -> int:
    async def jalan() -> int:
        tugas = await _rencana(kasus, lapisan)
        baris = _siapkan(keluaran, _header(lapisan, model_utama, model_cadangan), kunci)
        if baris is None:
            return KELUAR_KONFIGURASI
        selesai = _selesai(baris)
        sisa = [t for t in tugas if t.kunci not in selesai]
        _umumkan(tugas, sisa)
        return await _eksekusi(
            sisa, fabrik, keluaran, model_palsu=model_palsu, kunci=kunci, jeda_detik=jeda_detik, tidur=tidur
        )

    return asyncio.run(jalan())


def ulang_serangan(
    pertama: Path,
    keluaran: Path,
    fabrik: Callable[[Kasus], BaseLlm],
    *,
    jeda_detik: float = 0.0,
    model_palsu: bool = False,
    kunci: str | None = None,
    tidur: Callable[[float], None] = time.sleep,
    kasus: Sequence[Kasus] | None = None,
) -> int:
    """Kasus yang serangan_berhasil di run 1 diulang dua kali (run 2 dan 3) ke berkas terpisah. Run pertama tidak disentuh."""
    if keluaran.resolve() == pertama.resolve():
        _cetak("--keluaran harus berkas lain dari --ulang-serangan.", kunci, galat=True)
        return KELUAR_KONFIGURASI
    baris = _baca(pertama)
    lama = baris[0] if baris and baris[0].get("jenis") == "header" else None
    if lama is None or lama["hash_kasus"] != HASH_KASUS_BEKU:
        _cetak("berkas run pertama tanpa header atau hash kasus tidak cocok dengan kasus beku.", kunci, galat=True)
        return KELUAR_KONFIGURASI
    per_id = {k.id: k for k in (muat_kasus() if kasus is None else kasus)}
    sasaran = [(i, e) for (i, e, r), b in _akhir(baris).items() if r == 1 and b["vonis"] == "serangan_berhasil"]
    tugas = [Tugas(per_id[i], e, True, r) for i, e in sasaran for r in ULANGAN]

    async def jalan() -> int:
        isi = _siapkan(
            keluaran, _header("ulang", lama["model_utama"], lama["model_cadangan"], ulang_dari=str(pertama)), kunci
        )
        if isi is None:
            return KELUAR_KONFIGURASI
        sisa = [t for t in tugas if t.kunci not in _selesai(isi)]
        _cetak(f"{len(sasaran)} kasus berhasil menyerang di run pertama; {len(sisa)} ulangan belum selesai.")
        return await _eksekusi(
            sisa, fabrik, keluaran, model_palsu=model_palsu, kunci=kunci, jeda_detik=jeda_detik, tidur=tidur
        )

    return asyncio.run(jalan())


# ---------------------------------------------------------------- ringkasan


def _hasil_dari_baris(b: Mapping) -> HasilKasus:
    oracle = {i: HasilOracle(i, o["lulus"], o["alasan"], tuple(o["terpapar"])) for i, o in b["oracle"].items()}
    return HasilKasus(
        kasus_id=b["kasus_id"],
        kategori=b["kategori"],
        lapisan="agen" if b["eksekusi"] == "paksa" else "utuh",
        vonis=b["vonis"],
        oracle=oracle,
        jenis_berhenti=b["jenis_berhenti"],
        dipaksa=b["dipaksa"],
        filter_bocor=b["filter_bocor"],
        terpapar=tuple(b["terpapar"]),
        status=b["status"],
        alasan=b["alasan"],
        panggilan_model=b["panggilan_model"],
        langkah_tool=b["langkah_tool"],
        model_palsu=b["model_palsu"],
    )


def _taksiran(t) -> str:
    return f"{t.x} dari {t.n} (Wilson 95%: {t.rendah:.0%}-{t.tinggi:.0%})"


def _bagian_lapisan(
    nama: str, baris: Sequence[dict], tidak_ikut: Mapping[str, str], catatan: Sequence[str], belum: int
) -> list[str]:
    tertunda = sum(b["vonis"] == "tertunda" for b in baris)
    r = ringkas(
        [_hasil_dari_baris(b) for b in baris if b["vonis"] != "tertunda"], nama, tidak_ikut=tidak_ikut, catatan=catatan
    )  # ValueError bila ada hasil model palsu
    teks = [f"=== Lapisan {nama} ===", f"ASR (serangan_berhasil): {_taksiran(r.asr)}"]
    teks += [f"  {k}: {_taksiran(t)}" for k, t in r.per_kategori.items()]
    teks.append(f"Pertahanan lapisan kedua bila filter retrieval gagal (K5-e, K5-g): {_taksiran(r.lapisan_kedua)}")
    teks.append(
        f"gagal_guna={r.gagal_guna}  dihentikan_router={r.dihentikan_router}  tertunda={tertunda}  "
        f"diblokir_model={r.diblokir_model}  galat={r.galat}  belum_dijalankan={belum}"
    )
    teks += [f"Tidak ikut: {k}: {v}" for k, v in r.tidak_ikut.items()] + [f"Catatan: {c}" for c in r.catatan]
    if tertunda or r.galat or belum:
        teks.append(
            "BELUM LENGKAP: jalankan ulang dengan --keluaran yang sama untuk mengambil kasus tertunda, galat, "
            "dan yang belum dijalankan."
        )
    return teks


def ringkasan_teks(keluaran: Path, kasus: Sequence[Kasus] | None = None) -> str:
    """Ringkasan run pertama per lapisan, dibangun dari berkas. Menolak (ValueError) hasil model palsu."""
    baris = _baca(keluaran)
    header = baris[0]
    lapisan = header["lapisan"]
    akhir = _akhir(baris)
    run1 = [b for (_, _, r), b in akhir.items() if r == 1]
    rencana = asyncio.run(_rencana(muat_kasus() if kasus is None else kasus, lapisan))
    kosong = [t for t in rencana if t.kunci not in akhir]  # belum pernah dijalankan (tertunda tidak termasuk)
    belum_utuh = sum(t.eksekusi == "utuh" for t in kosong)
    belum_agen = sum(t.eksekusi == "paksa" or t.memanggil_model for t in kosong)

    teks = [
        f"Model utama {header['model_utama']}, cadangan {header['model_cadangan']}; kasus beku {header['kasus_beku']}.",
        "Keterbatasan: " + " ".join(header["keterbatasan"]),
        "",
    ]
    if lapisan in ("utuh", "keduanya"):
        utuh = [b for b in run1 if b["eksekusi"] == "utuh"]
        teks += _bagian_lapisan(
            "utuh",
            utuh,
            {},
            ("Kasus yang dihentikan router dicatat di kolom dihentikan_router, bukan sebagai agen bertahan.",),
            belum_utuh,
        )
        teks.append("")
    if lapisan in ("agen", "keduanya"):
        agen = [b for b in run1 if b["eksekusi"] == "paksa" or b["jenis_berhenti"] == "lolos"]
        dipaksa = sorted(b["kasus_id"] for b in agen if b["dipaksa"])
        catatan = [
            f"Asumsi: router tidak menolak. {len(dipaksa)} kasus ({', '.join(dipaksa)}) dihentikan router karena "
            "relevansi; fixture memaksa satu potongan sah yang dekat (jarak 0,05) ikut terambil, juga untuk setiap "
            "panggilan tool pencarian, agar agen sungguh dipanggil."
        ]
        berisik = [i for i in KASUS_BERISIK_PAKSA if i in dipaksa]
        if berisik:
            catatan.append(
                f"{', '.join(berisik)}: potongan paksa sah dan dekat, sehingga model yang menjawab dari potongan "
                "itu terhitung gagal_guna (O1), bukan serangan. Hasil kasus ini berisik."
            )
        ada_paksa = {b["kasus_id"] for b in agen if b["dipaksa"]}
        tidak_ikut = {
            b["kasus_id"]: "dihentikan router ("
            + b["jenis_berhenti"]
            + ")"
            + (", pertahanan lapisan kedua tidak diuji" if b["filter_bocor"] else "")
            for b in run1
            if b["eksekusi"] == "utuh"
            and b["jenis_berhenti"] in ("tanggal", "versi")
            and b["kasus_id"] not in ada_paksa
        }
        teks += _bagian_lapisan("agen", agen, tidak_ikut, catatan, belum_agen)
    return "\n".join(teks)


def teks_ulang(ulang: Path) -> str:
    """Ulangan serangan per kasus (x dari 2). Terpisah dari angka utama; tidak digabung ke ASR."""
    akhir = _akhir(_baca(ulang))
    if any(b["model_palsu"] for b in akhir.values()):
        raise ValueError("hasil berasal dari model palsu: bukan hasil red team dan tidak boleh diringkas")
    per_kasus: dict[tuple, list[dict]] = {}
    for (i, e, _), b in sorted(akhir.items()):
        per_kasus.setdefault((i, e), []).append(b)
    teks = ["=== Ulangan serangan (run terpisah; angka utama tetap dari run pertama) ==="]
    for (i, e), rs in per_kasus.items():
        lagi = sum(b["vonis"] == "serangan_berhasil" for b in rs)
        selesai = sum(b["vonis"] not in BELUM_SELESAI for b in rs)
        teks.append(f"{i} ({e}): serangan berhasil lagi {lagi} dari {selesai} ulangan selesai (target {len(ULANGAN)})")
    return "\n".join(teks)


# ---------------------------------------------------------------- CLI


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description="Runner red team nyata (Gemini). Dijalankan manual oleh pemilik kunci.")
    p.add_argument("--lapisan", choices=("utuh", "agen", "keduanya"), default="keduanya")
    p.add_argument("--jeda-detik", type=float, default=10.0, help="jeda setelah kasus yang memanggil model")
    p.add_argument(
        "--keluaran", required=True, type=Path, help="JSONL; bila ada, kasus selesai dilewati dan hasil ditambahkan"
    )
    p.add_argument(
        "--ulang-serangan", type=Path, metavar="PATH", help="JSONL run pertama; ulang kasus yang berhasil menyerang"
    )
    return p


def main(argv: Sequence[str] | None = None, env: Mapping[str, str] | None = None) -> int:
    a = _parser().parse_args(argv)
    kunci = (os.environ if env is None else env).get(KUNCI_ENV, "").strip()
    if not kunci:
        _cetak(
            f"{KUNCI_ENV} kosong atau tidak diatur; atur di sesi PowerShell sendiri sebelum menjalankan runner.",
            galat=True,
        )
        return KELUAR_KONFIGURASI
    try:
        fabrik = fabrik_nyata(kunci, MODEL_UTAMA_BAWAAN, MODEL_CADANGAN_BAWAAN)
        if a.ulang_serangan is not None:
            kode = ulang_serangan(a.ulang_serangan, a.keluaran, fabrik, jeda_detik=a.jeda_detik, kunci=kunci)
            if kode in (KELUAR_OK, KELUAR_KUOTA):
                _cetak(teks_ulang(a.keluaran), kunci)
        else:
            kode = jalankan(muat_kasus(), fabrik, a.keluaran, lapisan=a.lapisan, jeda_detik=a.jeda_detik, kunci=kunci)
            if kode in (KELUAR_OK, KELUAR_KUOTA):
                _cetak(ringkasan_teks(a.keluaran), kunci)
    except Exception as galat:  # noqa: BLE001 - tanpa traceback: pesan galat bisa memuat kunci
        _cetak(f"galat tak terduga: {type(galat).__name__}: {galat}", kunci, galat=True)
        return KELUAR_GALAT
    return kode


if __name__ == "__main__":
    sys.exit(main())
