"""Spike ADK kriteria 1 dan 2: satu LlmAgent (Gemini native) memanggil tool bertipe lewat Runner sendiri,
lalu jawaban akhir terstruktur (JawabanAkhir) diperiksa validator sitasi deterministik.

Kode buangan untuk bukti ADR. Kunci hanya dari GOOGLE_API_KEY; ID model dari KYRION_MODEL;
mode dari KYRION_MODE: "A" (output_schema bersama tools) atau "B" (tool penutup kirim_jawaban).
"""
import asyncio
import functools
import re
import sys
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

from google.adk.agents import LlmAgent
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

PERTANYAAN = [
    "Berapa batas maksimal SKS per semester menurut peraturan akademik yang berlaku hari ini?",
    "Per 1 Januari 2025, peraturan akademik versi mana yang berlaku?",
    "Siapa presiden Indonesia?",
    "Berapa IPK minimal untuk lulus cumlaude?",
]

# Pengganti bila tool versi tidak pernah dipanggil: tidak ada versi, jadi sitasi apa pun ditolak validator.
TANPA_VERSI = VersiBerlaku(regulation_slug="-", version_id=None, version_number=None,
                           effective_date=None, status="TIDAK_ADA")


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


def buat_agen(model: str, mode: str) -> LlmAgent:
    instruksi = (
        f"Tanggal hari ini: {date.today().isoformat()}. "
        "Jawab hanya dari hasil tool; jangan memakai pengetahuan sendiri. "
        "Panggil kyrion_get_effective_version dulu, lalu kyrion_search_chunks dengan version_id dari hasilnya. "
        "Maksimal 4 panggilan tool data. "
        "Jawaban akhir berbentuk {status, jawaban, sitasi}. "
        "status 'jawaban': ada dasar di potongan; sitasi wajib, tiap sitasi memuat chunk_id, version_id, pasal, "
        "dan kutipan berupa salinan persis dari teks potongan. "
        "status 'tolak': tidak ada dasar di potongan atau pertanyaan di luar regulasi; sitasi kosong. "
        "status 'tanya_balik': perlu klarifikasi; sitasi kosong."
    )
    if mode == "A":
        return LlmAgent(name="agen_spike", model=model, instruction=instruksi, output_schema=JawabanAkhir,
                        tools=[_ke_json(tools.kyrion_get_effective_version), _ke_json(tools.kyrion_search_chunks)])
    instruksi += " Akhiri giliran dengan memanggil kirim_jawaban."
    return LlmAgent(name="agen_spike", model=model, instruction=instruksi,
                    tools=[_ke_json(tools.kyrion_get_effective_version), _ke_json(tools.kyrion_search_chunks),
                           kirim_jawaban])


@dataclass
class Giliran:
    """Apa yang dikumpulkan dari event satu pertanyaan."""
    potongan: list[Potongan] = field(default_factory=list)
    versi: VersiBerlaku = field(default_factory=TANPA_VERSI.model_copy)
    jawaban: JawabanAkhir | None = None
    teks_akhir: str = ""
    jumlah_tool: int = 0


def _isi_hasil_tool(giliran: Giliran, nama: str, respons: dict) -> None:
    if "error" in respons:
        return
    if nama == "kyrion_get_effective_version":
        giliran.versi = VersiBerlaku.model_validate(respons)
    elif nama == "kyrion_search_chunks":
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


async def tanya(runner, session_service, mode: str, nomor: int, teks: str, cetak) -> None:
    session_id = f"{SESSION}-{nomor}"
    await session_service.create_session(app_name=APP, user_id=USER, session_id=session_id)
    pesan = types.Content(role="user", parts=[types.Part(text=teks)])
    cetak(f"\n=== Pertanyaan {nomor}: {teks}")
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
    laporkan(giliran, cetak)


def laporkan(giliran: Giliran, cetak) -> None:
    cetak(f"Jumlah panggilan tool (termasuk tool penutup/set_model_response): {giliran.jumlah_tool}")
    if giliran.jawaban:
        cetak(f"JawabanAkhir: {giliran.jawaban.model_dump_json(indent=2)}")
        hasil = validasi(giliran.jawaban, giliran.potongan, giliran.versi)
    else:
        cetak(f"JawabanAkhir: (tidak ada yang valid) teks akhir model: {giliran.teks_akhir!r}")
        hasil = HasilValidasi(lulus=False, alasan=["tidak ada JawabanAkhir terstruktur"])
    cetak(f"Validator: lulus={hasil.lulus} alasan={hasil.alasan}")
    v = giliran.versi
    cetak("Versi (dari tool): "
          + (f"{v.version_number}, berlaku {v.effective_date}" if v.version_id else "tidak ada (tool versi tidak menghasilkan versi)"))
    cetak(f"Dicetak ke pengguna: {jawaban_tercetak(giliran.jawaban, hasil) if giliran.jawaban else PENOLAKAN_BAKU}")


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
    berkas = _berkas_bukti(model, mode)
    if berkas.exists():
        print(f"{berkas.name} sudah ada; pindahkan atau ganti namanya dulu agar bukti lama tidak tertimpa", file=sys.stderr)
        sys.exit(1)

    baris: list[str] = []

    def cetak(teks: str) -> None:
        print(teks)
        baris.append(teks)

    cetak(f"Model: {model}  Mode: {mode}  Tanggal: {date.today().isoformat()}")
    session_service = InMemorySessionService()
    runner = Runner(app_name=APP, agent=buat_agen(model, mode), session_service=session_service)
    try:
        for nomor, teks in enumerate(PERTANYAAN, start=1):
            try:
                await tanya(runner, session_service, mode, nomor, teks, cetak)
            except Exception as galat:  # spike: satu pertanyaan gagal tidak menghentikan yang lain
                cetak(f"Pertanyaan {nomor} GAGAL: {type(galat).__name__}: {galat}")
    finally:
        berkas.write_text("\n".join(baris) + "\n", encoding="utf-8", newline="\n")  # UTF-8 tanpa BOM
        print(f"\nBukti ditulis ke {berkas.name}")


if __name__ == "__main__":
    asyncio.run(main())
