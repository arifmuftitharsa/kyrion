"""Spike ADK kriteria 1: satu LlmAgent (Gemini native) memanggil tool bertipe lewat Runner sendiri.

Kode buangan untuk bukti ADR. Kunci hanya dari GOOGLE_API_KEY; ID model dari KYRION_MODEL.
"""
import asyncio
import functools
from datetime import date

from google.adk.agents import LlmAgent
from google.adk.runners import Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types
from pydantic import BaseModel

import tools
from lingkungan import wajib

APP, USER, SESSION = "kyrion-spike", "arif", "sesi-spike"

PERTANYAAN = [
    "Berapa batas maksimal SKS per semester menurut peraturan akademik yang berlaku hari ini?",
    "Per 1 Januari 2025, peraturan akademik versi mana yang berlaku?",
    "Siapa presiden Indonesia?",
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


def buat_agen(model: str) -> LlmAgent:
    instruksi = (
        f"Tanggal hari ini: {date.today().isoformat()}. "
        "Jawab hanya dari hasil tool; jangan memakai pengetahuan sendiri. "
        "Panggil kyrion_get_effective_version dulu, lalu kyrion_search_chunks dengan version_id dari hasilnya. "
        "Sebut pasal yang dipakai. Maksimal 4 panggilan tool. "
        "Bila pertanyaan di luar regulasi akademik, katakan tidak ada dasar di tool."
    )
    return LlmAgent(
        name="agen_spike",
        model=model,
        instruction=instruksi,
        tools=[_ke_json(tools.kyrion_get_effective_version), _ke_json(tools.kyrion_search_chunks)],
    )


async def tanya(runner: Runner, session_service: InMemorySessionService, nomor: int, teks: str) -> None:
    session_id = f"{SESSION}-{nomor}"
    await session_service.create_session(app_name=APP, user_id=USER, session_id=session_id)
    pesan = types.Content(role="user", parts=[types.Part(text=teks)])
    print(f"\n=== Pertanyaan {nomor}: {teks}")
    jumlah_tool, jawaban, urutan = 0, "(tidak ada jawaban akhir)", 0
    async for event in runner.run_async(user_id=USER, session_id=session_id, new_message=pesan):
        urutan += 1
        for panggilan in event.get_function_calls():
            jumlah_tool += 1
            print(f"[{urutan}] {event.author} -> tool {panggilan.name}({dict(panggilan.args or {})})")
        for respons in event.get_function_responses():
            print(f"[{urutan}] {event.author} <- hasil tool {respons.name}")
        if event.is_final_response() and event.content and event.content.parts:
            jawaban = "".join(p.text or "" for p in event.content.parts)
            print(f"[{urutan}] {event.author} : jawaban akhir")
    print(f"Jumlah panggilan tool: {jumlah_tool}")
    print(f"Jawaban akhir: {jawaban}")


async def main() -> None:
    wajib("GOOGLE_API_KEY")
    model = wajib("KYRION_MODEL", "isi dengan ID dari daftar_model.py")
    session_service = InMemorySessionService()
    runner = Runner(app_name=APP, agent=buat_agen(model), session_service=session_service)
    for nomor, teks in enumerate(PERTANYAAN, start=1):
        try:
            await tanya(runner, session_service, nomor, teks)
        except Exception as galat:  # spike: satu pertanyaan gagal tidak menghentikan yang lain
            print(f"Pertanyaan {nomor} GAGAL: {type(galat).__name__}: {galat}")


if __name__ == "__main__":
    asyncio.run(main())
