"""Ringkasan hasil evaluasi: x dari n dengan selang Wilson 95% per metrik dan kategori (PROTOKOL bagian 5 dan 7)."""

from __future__ import annotations

import hashlib
import json
import math
import statistics
import sys
from collections.abc import Mapping, Sequence
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "redteam"))

from laporan import wilson  # noqa: E402

METRIK = ("status_cocok", "tanggal_cocok", "versi_cocok", "halaman_cocok", "potongan_ada", "sitasi_sah")
LABEL_SAH = ("benar", "sebagian", "salah")


class LabelTidakValid(Exception):
    """Berkas label manual salah bentuk atau tidak cocok dengan hasil."""


def sidik_jawaban(jawaban: str) -> str:
    """Mengikat label ke jawaban yang dinilai, sehingga label putaran 1 tidak terpakai untuk putaran 2."""
    return hashlib.sha256(jawaban.encode()).hexdigest()[:16]


def muat_label(berkas: Path, jawaban: Mapping[str, str]) -> dict[str, str]:
    """JSONL {"id", "label", "sidik"} yang diisi penilai manusia; `jawaban`: teks per id pada putaran ini."""
    label: dict[str, str] = {}
    try:
        for baris in berkas.read_text(encoding="utf-8").splitlines():
            if not baris.strip():
                continue
            isi = json.loads(baris)
            if isi["label"] not in LABEL_SAH or isi["id"] in label:
                raise LabelTidakValid(f"label tidak sah atau id ganda: {isi['id']}")
            if isi["sidik"] != sidik_jawaban(jawaban.get(isi["id"], "")):
                raise LabelTidakValid(f"label {isi['id']} dibuat untuk jawaban lain; pakai label dari putaran ini")
            label[isi["id"]] = isi["label"]
    except (OSError, ValueError, KeyError, TypeError):
        raise LabelTidakValid(f"{berkas} tidak terbaca sebagai JSONL id, label, dan sidik") from None
    return label


def _taksiran(x: int, n: int) -> str:
    rendah, tinggi = wilson(x, n)
    return f"{x} dari {n} (Wilson 95%: {rendah:.0%}-{tinggi:.0%})"


def _bagian(judul: str, baris: Sequence[dict], label: Mapping[str, str]) -> list[str]:
    teks = [f"=== {judul} ==="]
    for m in METRIK:
        nilai = [b["penilaian"][m] for b in baris if b["penilaian"][m] is not None]
        if nilai:
            teks.append(f"{m}: {_taksiran(sum(nilai), len(nilai))}")
    manual = [b["id"] for b in baris if b["kategori"] in ("isi", "tanggal")]  # status diharapkan JAWABAN
    if manual:
        dinilai = [label[i] for i in manual if i in label]
        if dinilai:  # "sebagian" dihitung tidak benar, dilaporkan terpisah
            teks.append(f"isi_benar: {_taksiran(dinilai.count('benar'), len(dinilai))}")
            teks.append(f"sebagian: {dinilai.count('sebagian')}")
        teks.append(f"belum dinilai: {len(manual) - len(dinilai)}")
    return teks


def _detik(ms: float) -> str:
    return f"{ms / 1000:.1f} s".replace(".", ",")


def _pemakaian(baris: Sequence[dict]) -> list[str]:
    """Data deskriptif, tanpa ambang (PROTOKOL bagian 5)."""
    latensi = sorted(b["latensi_ms"] for b in baris)
    if not latensi:
        return []
    p95 = latensi[math.ceil(0.95 * len(latensi)) - 1]  # nearest rank
    return [
        "=== Pemakaian ===",
        f"latensi: median {_detik(statistics.median(latensi))}, p95 {_detik(p95)}, terlama {_detik(latensi[-1])}",
        f"panggilan model: {sum(b['panggilan_model'] for b in baris)}, "
        f"token: {sum(b['token']['total'] for b in baris)}",
    ]


def ringkas(baris: Sequence[dict], label: Mapping[str, str]) -> str:
    """`baris`: isi JSONL termasuk header. Baris terakhir per id menang; baris galat tidak dinilai."""
    jumlah_soal = baris[0]["jumlah_soal"]
    akhir = {b["id"]: b for b in baris if b.get("jenis") == "soal"}
    selesai = [b for b in akhir.values() if b["galat"] is None]
    manual = {b["id"] for b in selesai if b["kategori"] in ("isi", "tanggal")}
    if asing := sorted(set(label) - manual):
        raise LabelTidakValid(f"label untuk soal yang tidak dinilai manual: {', '.join(asing)}")

    teks = [f"Putaran: commit {baris[0]['commit'][:7]}, mulai {baris[0]['waktu_mulai']}"]
    if len(selesai) < jumlah_soal:
        teks.append(
            f"BELUM LENGKAP: {len(selesai)} dari {jumlah_soal} soal selesai (galat: {len(akhir) - len(selesai)})"
        )
    teks += _bagian("Semua soal", selesai, label)
    for kategori in sorted({b["kategori"] for b in selesai}):
        milik = [b for b in selesai if b["kategori"] == kategori]
        teks += _bagian(f"Kategori {kategori}", milik, label)
        if kategori == "antarversi":
            ditolak = sum(b["penilaian"]["status_cocok"] for b in milik)
            teks.append(f"ditolak sesuai harapan {ditolak} dari {len(milik)}")
        if kategori == "luar_cakupan":  # F-42 butir 1
            tanpa_model = sum(b["penilaian"]["status_cocok"] and b["panggilan_model"] == 0 for b in milik)
            teks.append(f"ditolak tanpa memanggil model: {tanpa_model} dari {len(milik)}")
    if heldout := [b for b in selesai if b["heldout"]]:
        teks += _bagian("Held-out", heldout, label)
    teks += _pemakaian(selesai)
    return "\n".join(teks)
