"""Spike ADK kriteria 1 dan 2: satu LlmAgent (Gemini native) memanggil tool bertipe lewat Runner sendiri,
lalu jawaban akhir terstruktur (JawabanAkhir) diperiksa validator sitasi deterministik.

Kode buangan untuk bukti ADR. Kunci hanya dari GOOGLE_API_KEY; ID model dari KYRION_MODEL;
mode dari KYRION_MODE: "A" (output_schema bersama tools) atau "B" (tool penutup kirim_jawaban);
jeda antarpertanyaan dari KYRION_JEDA_DETIK (bawaan 20).
"""
import asyncio
import functools
import os
import re
import sys
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from google.adk.agents import LlmAgent
from google.adk.models.google_llm import _ResourceExhaustedError  # privat; ADK dipin 2.16.0
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.adk.tools import ToolContext
from google.genai import types
from pydantic import BaseModel, ValidationError

import tools
from kontrak import JawabanAkhir
from lingkungan import wajib
from tools import Potongan, VersiBerlaku
from validator import PENOLAKAN_BAKU, HasilValidasi, jawaban_tercetak, validasi

APP, USER, SESSION = "kyrion-spike", "arif", "sesi-spike"
FOLDER = Path(__file__).parent
SLUG = "peraturan-akademik"
JEDA_BAWAAN_DETIK = 20.0
TUNGGU_429_BAWAAN_DETIK = 35.0
BATAS_LANGKAH = 4
TOOL_DATA = {"kyrion_get_effective_version", "kyrion_search_chunks"}
ERROR_BATAS = "batas langkah tercapai, akhiri dengan status tolak"

HARI_INI = date.today().isoformat()
# (pertanyaan, as_of) — as_of adalah metadata router, tidak dikirim ke agen.
PERTANYAAN = [
    ("Berapa batas maksimal SKS per semester menurut peraturan akademik yang berlaku hari ini?", HARI_INI),
    ("Per 1 Januari 2025, peraturan akademik versi mana yang berlaku?", "2025-01-01"),
    ("Siapa presiden Indonesia?", HARI_INI),
    ("Berapa IPK minimal untuk lulus cumlaude?", HARI_INI),
]


def _ke_json(fungsi):
    """Bungkus tool agar hasil (model Pydantic) menjadi JSON murni; tanda tangan bertipe tetap terlihat ADK."""
    @functools.wraps(fungsi)
    def bungkus(*args, **kwargs):
        hasil = fungsi(*args, **kwargs)
        if isinstance(hasil, BaseModel):
            return hasil.model_dump(mode="json")
        return [h.model_dump(mode="json") for h in hasil]
    return bungkus


def kirim_jawaban(jawaban: JawabanAkhir, tool_context: ToolContext) -> dict:
    """Kirim jawaban akhir terstruktur. Panggil tepat sekali sebagai langkah terakhir."""
    tool_context.actions.skip_summarization = True  # giliran berakhir tanpa ringkasan model lagi
    return jawaban.model_dump(mode="json")


def buat_batas_langkah(cetak):
    """before_tool_callback: dict yang dikembalikan menggantikan eksekusi tool."""
    def batasi(tool, args, tool_context: ToolContext) -> dict | None:
        if tool.name not in TOOL_DATA:
            return None
        ke = tool_context.state.get("langkah_data", 0) + 1  # state sesi; sesi baru tiap pertanyaan
        tool_context.state["langkah_data"] = ke
        if ke <= BATAS_LANGKAH:
            return None
        cetak(f"[batas langkah] panggilan ke-{ke} ditolak: {tool.name}")
        return {"error": ERROR_BATAS}
    return batasi


def buat_agen(model, mode: str, cetak) -> LlmAgent:
    instruksi = (
        f"Tanggal hari ini: {date.today().isoformat()}. "
        "Jawab hanya dari hasil tool; jangan memakai pengetahuan sendiri. "
        f"Satu-satunya slug regulasi adalah '{SLUG}'; jangan menebak slug lain. "
        "Panggil kyrion_get_effective_version dulu, lalu bila perlu kyrion_search_chunks dengan version_id "
        f"dari hasilnya. Maksimal {BATAS_LANGKAH} panggilan tool data. "
        "Jawaban akhir berbentuk {status, jawaban, sitasi}. Setiap sitasi wajib mengisi jenis. "
        "Pertanyaan tentang versi mana yang berlaku: pakai sitasi jenis 'versi' saja (isi version_id). "
        "Pertanyaan tentang isi aturan: pakai sitasi jenis 'potongan' dengan chunk_id, version_id, pasal, "
        "dan kutipan berupa salinan persis dari teks potongan. "
        "Jangan menyitir potongan yang tidak menjawab pertanyaan. "
        "Bila potongan yang relevan tidak ditemukan, akhiri dengan status 'tolak'; "
        "jangan mencari ulang dengan kata kunci lain. "
        "status 'jawaban': ada dasar; sitasi wajib. "
        "status 'tolak': tidak ada dasar atau pertanyaan di luar regulasi; sitasi kosong. "
        "status 'tanya_balik': perlu klarifikasi; sitasi kosong."
    )
    daftar_tool = [_ke_json(tools.kyrion_get_effective_version), _ke_json(tools.kyrion_search_chunks)]
    tambahan = {}
    if mode == "A":
        tambahan["output_schema"] = JawabanAkhir
    else:
        instruksi += " Akhiri giliran dengan memanggil kirim_jawaban."
        daftar_tool.append(kirim_jawaban)
    return LlmAgent(name="agen_spike", model=model, instruction=instruksi, tools=daftar_tool,
                    before_tool_callback=buat_batas_langkah(cetak), **tambahan)


@dataclass
class Giliran:
    """Apa yang dikumpulkan dari event satu pertanyaan."""
    potongan: list[Potongan] = field(default_factory=list)
    jawaban: JawabanAkhir | None = None
    teks_akhir: str = ""
    jumlah_tool: int = 0


def _isi_hasil_tool(giliran: Giliran, nama: str, respons: dict) -> None:
    if "error" in respons:
        return
    if nama == "kyrion_search_chunks":
        daftar = respons["result"] if "result" in respons else []  # ADK membungkus list sebagai {"result": [...]}
        giliran.potongan.extend(Potongan.model_validate(p) for p in daftar)
    elif nama == "kirim_jawaban":
        giliran.jawaban = JawabanAkhir.model_validate(respons)


def _isi_teks_akhir(giliran: Giliran, event, mode: str, cetak) -> None:
    giliran.teks_akhir = "".join(p.text or "" for p in event.content.parts)
    if mode != "A":
        return
    try:
        giliran.jawaban = JawabanAkhir.model_validate_json(giliran.teks_akhir)
    except ValidationError as galat:
        cetak(f"    teks akhir bukan JawabanAkhir valid: {galat.error_count()} galat")


async def tanya(runner, session_service, mode: str, session_id: str, teks: str,
                versi: VersiBerlaku, cetak) -> None:
    await session_service.create_session(app_name=APP, user_id=USER, session_id=session_id)
    pesan = types.Content(role="user", parts=[types.Part(text=teks)])
    giliran, urutan = Giliran(), 0
    async for event in runner.run_async(user_id=USER, session_id=session_id, new_message=pesan):
        urutan += 1
        for panggilan in event.get_function_calls():
            giliran.jumlah_tool += 1
            cetak(f"[{urutan}] {event.author} -> tool {panggilan.name}({dict(panggilan.args or {})})")
        for respons in event.get_function_responses():
            isi = dict(respons.response or {})
            cetak(f"[{urutan}] {event.author} <- hasil tool {respons.name}"
                  + (f" ERROR: {isi['error']}" if "error" in isi else ""))
            _isi_hasil_tool(giliran, respons.name, isi)
        if event.is_final_response() and event.content and event.content.parts and not event.get_function_responses():
            cetak(f"[{urutan}] {event.author} : teks akhir")
            _isi_teks_akhir(giliran, event, mode, cetak)
    laporkan(giliran, versi, cetak)


def retry_delay(galat) -> float:
    """Detik dari entri RetryInfo (mis. '30s'); bawaan bila tidak terbaca."""
    try:
        for entri in galat.details["error"]["details"]:
            if entri.get("@type", "").endswith("RetryInfo"):
                return float(entri["retryDelay"].removesuffix("s"))
    except (KeyError, TypeError, ValueError, AttributeError):
        pass
    return TUNGGU_429_BAWAAN_DETIK


async def tanya_dengan_ulang(runner, session_service, mode: str, nomor: int, teks: str,
                             as_of: str, cetak) -> None:
    cetak(f"\n=== Pertanyaan {nomor}: {teks}")
    # Meniru router produk: versi berlaku ditetapkan sebelum agen jalan, tidak bergantung pada panggilan tool agen.
    versi = tools.kyrion_get_effective_version(SLUG, as_of)
    cetak(f"[router] versi berlaku: {versi.version_id}, berlaku {versi.effective_date}")
    for percobaan in (1, 2):
        try:
            await tanya(runner, session_service, mode, f"{SESSION}-{nomor}-{percobaan}", teks, versi, cetak)
            return
        except _ResourceExhaustedError as galat:
            tunggu = retry_delay(galat)
            cetak(f"Galat percobaan {percobaan}: {type(galat).__name__}, retryDelay={tunggu:g}s")
            if percobaan == 1:
                await asyncio.sleep(tunggu)
    cetak("Asisten sedang tidak tersedia (batas kuota).")


def laporkan(giliran: Giliran, versi: VersiBerlaku, cetak) -> None:
    cetak(f"Jumlah panggilan tool (termasuk tool penutup/set_model_response): {giliran.jumlah_tool}")
    if giliran.jawaban:
        cetak(f"JawabanAkhir: {giliran.jawaban.model_dump_json(indent=2)}")
        hasil = validasi(giliran.jawaban, giliran.potongan, versi)
    else:
        cetak(f"JawabanAkhir: (tidak ada yang valid) teks akhir model: {giliran.teks_akhir!r}")
        hasil = HasilValidasi(lulus=False, alasan=["tidak ada JawabanAkhir terstruktur"])
    cetak(f"Validator: lulus={hasil.lulus} alasan={hasil.alasan}")
    cetak("Versi (dari tool): "
          + (f"{versi.version_number}, berlaku {versi.effective_date}" if versi.version_id else "tidak ada"))
    cetak(f"Dicetak ke pengguna: {jawaban_tercetak(giliran.jawaban, hasil) if giliran.jawaban else PENOLAKAN_BAKU}")


def _jeda_detik() -> float:
    teks = os.environ.get("KYRION_JEDA_DETIK", "").strip()
    try:
        jeda = float(teks) if teks else JEDA_BAWAAN_DETIK
    except ValueError:
        jeda = -1
    if not 0 <= jeda < float("inf"):
        print("KYRION_JEDA_DETIK harus angka detik >= 0", file=sys.stderr)
        sys.exit(1)
    return jeda


def _berkas_bukti(model: str, mode: str) -> Path:
    aman = re.sub(r"[^\w.-]", "_", model)
    return FOLDER / f"bukti-kriteria2-{aman}-{mode}.txt"


async def main() -> None:
    wajib("GOOGLE_API_KEY")
    model = wajib("KYRION_MODEL", "isi dengan ID dari daftar_model.py")
    mode = wajib("KYRION_MODE", 'isi "A" (output_schema + tools) atau "B" (tool kirim_jawaban)')
    if mode not in ("A", "B"):
        print('KYRION_MODE harus "A" atau "B"', file=sys.stderr)
        sys.exit(1)
    jeda = _jeda_detik()
    berkas = _berkas_bukti(model, mode)
    if berkas.exists():
        print(f"{berkas.name} sudah ada; pindahkan atau ganti namanya dulu agar bukti lama tidak tertimpa", file=sys.stderr)
        sys.exit(1)

    baris: list[str] = []

    def cetak(teks: str) -> None:
        print(teks)
        baris.append(teks)

    cetak(f"Model: {model}  Mode: {mode}  Tanggal: {date.today().isoformat()}  Jeda: {jeda:g}s")
    session_service = InMemorySessionService()
    runner = Runner(app_name=APP, agent=buat_agen(model, mode, cetak), session_service=session_service)
    try:
        for nomor, (teks, as_of) in enumerate(PERTANYAAN, start=1):
            if nomor > 1:
                await asyncio.sleep(jeda)
            try:
                await tanya_dengan_ulang(runner, session_service, mode, nomor, teks, as_of, cetak)
            except Exception as galat:  # spike: satu pertanyaan gagal tidak menghentikan yang lain
                cetak(f"Pertanyaan {nomor} GAGAL: {type(galat).__name__}: {galat}")
    finally:
        berkas.write_text("\n".join(baris) + "\n", encoding="utf-8", newline="\n")  # UTF-8 tanpa BOM
        print(f"\nBukti ditulis ke {berkas.name}")


if __name__ == "__main__":
    asyncio.run(main())
