"""Spike ADK kriteria 3: DatabaseSessionService di PostgreSQL (database terpisah kyrion_ai).

Tidak memanggil model. URL hanya dari KYRION_AI_DB_URL dan tidak pernah dicetak.
Menulis bukti-kriteria3-<dialek>.txt; semua sesi uji dihapus di akhir.
"""
import asyncio
import logging
import sys
import uuid
from datetime import date
from importlib.metadata import version
from pathlib import Path

from google.adk.errors._stale_session_error import StaleSessionError  # privat; ADK dipin 2.16.0
from google.adk.events import Event, EventActions
from google.adk.sessions import DatabaseSessionService
from google.genai import types
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine

from lingkungan import wajib

APP, USER, AGEN = "kyrion_spike", "uji-sesi", "agen_spike"
DATABASE_POSTGRESQL = "kyrion_ai"
TABEL_ADK = {"adk_internal_metadata", "app_states", "events", "sessions", "user_states"}
FOLDER = Path(__file__).parent


def pastikan(syarat: bool, alasan: str) -> None:
    if not syarat:
        raise AssertionError(alasan)


class Uji:
    """Konteks satu run: URL, keluaran tersaring, dan daftar sesi yang harus dihapus."""

    def __init__(self, url: str):
        self.url = url
        self.dialek = make_url(url).get_backend_name()
        sandi = make_url(url).password
        self._rahasia = [r for r in (url, str(sandi) if sandi else "") if r]
        self.baris: list[str] = []
        self.sesi_dibuat: list[str] = []
        self.hasil: dict[str, bool] = {}

    def cetak(self, teks: str) -> None:
        for rahasia in self._rahasia:
            teks = teks.replace(rahasia, "<disamarkan>")
        print(teks)
        self.baris.append(teks)

    def service(self) -> DatabaseSessionService:
        """Instance baru = engine baru; pakai dengan 'async with' agar engine dibuang."""
        return DatabaseSessionService(self.url)

    async def buat_sesi(self, service: DatabaseSessionService, state: dict | None = None):
        session_id = f"uji-{uuid.uuid4()}"
        self.sesi_dibuat.append(session_id)  # dicatat dulu agar tetap dibersihkan bila pembuatan gagal di tengah
        return await service.create_session(app_name=APP, user_id=USER, session_id=session_id, state=state)

    async def muat(self, service: DatabaseSessionService, session_id: str):
        sesi = await service.get_session(app_name=APP, user_id=USER, session_id=session_id)
        pastikan(sesi is not None, "sesi tidak ditemukan saat dibaca ulang")
        return sesi

    async def baca(self, sql: str) -> list[tuple]:
        """Query baca lewat engine SQLAlchemy terpisah yang dibuang setelahnya."""
        engine = create_async_engine(self.url)
        try:
            async with engine.connect() as koneksi:
                return [tuple(r) for r in (await koneksi.execute(text(sql))).fetchall()]
        finally:
            await engine.dispose()


def event_teks(isi: str) -> Event:
    return Event(author="user", invocation_id="inv-uji", content=types.UserContent(parts=[types.Part(text=isi)]))


def event_panggilan(nama: str, argumen: dict) -> Event:
    bagian = types.Part.from_function_call(name=nama, args=argumen)
    return Event(author=AGEN, invocation_id="inv-uji", content=types.ModelContent(parts=[bagian]))


def event_hasil(nama: str, respons: dict, state_delta: dict) -> Event:
    bagian = types.Part.from_function_response(name=nama, response=respons)
    return Event(author=AGEN, invocation_id="inv-uji", content=types.Content(role="user", parts=[bagian]),
                 actions=EventActions(state_delta=state_delta))


async def u0_koneksi(uji: Uji) -> str:
    if uji.dialek == "postgresql":
        (user, database, versi), = await uji.baca("SELECT current_user, current_database(), version()")
        pastikan(database == DATABASE_POSTGRESQL, f"database aktif '{database}'")
        return f"current_user={user}, current_database={database}, version={versi}"
    (versi,), = await uji.baca("SELECT sqlite_version()")
    return f"sqlite_version={versi}"


async def u1_round_trip(uji: Uji) -> str:
    nama, argumen = "kyrion_search_chunks", {"query": "batas SKS", "version_id": "v-2025", "k": 3}
    respons = {"result": [{"chunk_id": "c3", "teks": "DATA SINTETIS — 22 SKS"}]}
    events = [event_teks("Berapa batas SKS? — ünïcode"), event_panggilan(nama, argumen),
              event_hasil(nama, respons, {"langkah": 1})]
    async with uji.service() as penulis:
        sesi = await uji.buat_sesi(penulis, {"topik": "sks"})
        for ev in events:
            await penulis.append_event(sesi, ev)
    async with uji.service() as pembaca:
        ulang = await uji.muat(pembaca, sesi.id)
        daftar = await pembaca.list_sessions(app_name=APP, user_id=USER)
    pastikan(len(ulang.events) == 3, f"jumlah event {len(ulang.events)}, harus 3")
    pastikan([e.id for e in ulang.events] == [e.id for e in events], "urutan event berbeda")
    pastikan(ulang.events[0].content.parts[0].text == events[0].content.parts[0].text, "isi teks berbeda")
    panggilan, = ulang.events[1].get_function_calls()
    pastikan((panggilan.name, panggilan.args) == (nama, argumen), "nama/argumen tool berbeda")
    hasil, = ulang.events[2].get_function_responses()
    pastikan((hasil.name, hasil.response) == (nama, respons), "hasil tool berbeda")
    pastikan(ulang.state == {"topik": "sks", "langkah": 1}, f"state berbeda: {ulang.state}")
    pastikan(sesi.id in [s.id for s in daftar.sessions], "list_sessions tidak memuat sesi")
    return "3 event, urutan, teks, tool, argumen, hasil, state, dan list_sessions cocok dari instance baru"


async def u2_tabel(uji: Uji) -> str:
    if uji.dialek == "postgresql":
        sql = "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
        sumber = "information_schema (public)"
    else:
        sql = "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name"
        sumber = "sqlite_master"
    tabel = [r[0] for r in await uji.baca(sql)]
    versi = await uji.baca("SELECT value FROM adk_internal_metadata WHERE \"key\" = 'schema_version'")
    pastikan(TABEL_ADK <= set(tabel), f"tabel ADK kurang: {sorted(TABEL_ADK - set(tabel))}")
    pastikan(len(versi) == 1, "schema_version tidak ada")
    return f"tabel dari {sumber}: {tabel}; schema_version={versi[0][0]}"


async def u3_paralel(uji: Uji) -> str:
    async with uji.service() as service:
        async def satu(nomor: int) -> str:
            sesi = await uji.buat_sesi(service)
            for ke in range(5):
                await service.append_event(sesi, event_teks(f"sesi {nomor} event {ke}"))
            return sesi.id

        ids = await asyncio.gather(*(satu(n) for n in range(10)), return_exceptions=True)
        galat = [g for g in ids if isinstance(g, BaseException)]
        pastikan(not galat, f"{len(galat)} dari 10 sesi gagal; pertama: {galat[:1]!r}")
        for nomor, session_id in enumerate(ids):
            isi = [e.content.parts[0].text for e in (await uji.muat(service, session_id)).events]
            pastikan(isi == [f"sesi {nomor} event {ke}" for ke in range(5)], f"sesi {nomor} berisi {isi}")
    return "10 sesi x 5 event benar setelah dibaca ulang"


async def u4_sesi_basi(uji: Uji) -> str:
    async with uji.service() as service:
        asal = await uji.buat_sesi(service)
        salinan_a = await uji.muat(service, asal.id)
        salinan_b = await uji.muat(service, asal.id)
        await service.append_event(salinan_a, event_teks("lewat A"))
        try:
            await service.append_event(salinan_b, event_teks("lewat B (basi)"))
        except StaleSessionError:
            pass
        else:
            raise AssertionError("append lewat salinan basi berhasil, harusnya StaleSessionError")
        await service.append_event(await uji.muat(service, asal.id), event_teks("setelah muat ulang"))
        isi = [e.content.parts[0].text for e in (await uji.muat(service, asal.id)).events]
    pastikan(isi == ["lewat A", "setelah muat ulang"], f"isi akhir {isi}")
    return "A berhasil, B ditolak StaleSessionError, muat ulang lalu append berhasil"


async def u5_dua_worker(uji: Uji) -> str:
    async with uji.service() as worker_1, uji.service() as worker_2:
        asal = await uji.buat_sesi(worker_1)
        salinan_1 = await uji.muat(worker_1, asal.id)
        salinan_2 = await uji.muat(worker_2, asal.id)
        hasil = await asyncio.gather(
            worker_1.append_event(salinan_1, event_teks("worker 1")),
            worker_2.append_event(salinan_2, event_teks("worker 2")),
            return_exceptions=True,
        )
    async with uji.service() as pembaca:
        akhir = len((await uji.muat(pembaca, asal.id)).events)
    berhasil = sum(isinstance(h, Event) for h in hasil)
    basi = sum(isinstance(h, StaleSessionError) for h in hasil)
    lain = [f"{type(h).__name__}: {h}" for h in hasil
            if isinstance(h, BaseException) and not isinstance(h, StaleSessionError)]
    ringkas = f"berhasil={berhasil}, StaleSessionError={basi}, galat lain={lain}, event akhir={akhir}"
    pastikan(not lain and berhasil >= 1 and akhir == berhasil, ringkas)
    return ringkas


async def bersihkan(uji: Uji) -> str:
    async with uji.service() as service:
        for session_id in uji.sesi_dibuat:
            await service.delete_session(app_name=APP, user_id=USER, session_id=session_id)
        sisa = {s.id for s in (await service.list_sessions(app_name=APP, user_id=USER)).sessions}
    tertinggal = sisa & set(uji.sesi_dibuat)
    pastikan(not tertinggal, f"{len(tertinggal)} sesi uji masih ada")
    return f"{len(uji.sesi_dibuat)} sesi uji dihapus"


DAFTAR_UJI = [
    ("U0 koneksi", u0_koneksi),
    ("U1 round-trip", u1_round_trip),
    ("U2 tabel dan versi skema", u2_tabel),
    ("U3 paralel beda sesi", u3_paralel),
    ("U4 sesi basi, satu service", u4_sesi_basi),
    ("U5 dua worker", u5_dua_worker),
]


async def jalankan(uji: Uji, nama: str, fungsi) -> None:
    try:
        detail = await fungsi(uji)
        uji.hasil[nama] = True
        uji.cetak(f"{nama}: LULUS — {detail}")
    except Exception as galat:
        uji.hasil[nama] = False
        uji.cetak(f"{nama}: GAGAL — {type(galat).__name__}: {galat}")


def siapkan() -> tuple[Uji, Path]:
    url = wajib("KYRION_AI_DB_URL", "isi dengan URL async, mis. postgresql+asyncpg://...")
    try:
        uji = Uji(url)
        database = make_url(url).database
    except Exception:  # pesan asli memuat URL, jadi tidak diteruskan
        sys.exit("KYRION_AI_DB_URL tidak dapat dibaca sebagai URL database")
    if uji.dialek not in ("postgresql", "sqlite"):
        sys.exit("KYRION_AI_DB_URL harus postgresql+asyncpg atau sqlite+aiosqlite")
    # Cegah ADK membuat tabelnya di database aplikasi web (tabel 'sessions' bertabrakan dengan Prisma).
    if uji.dialek == "postgresql" and database != DATABASE_POSTGRESQL:
        sys.exit(f"KYRION_AI_DB_URL harus menunjuk database '{DATABASE_POSTGRESQL}'")
    berkas = FOLDER / f"bukti-kriteria3-{uji.dialek}.txt"
    if berkas.exists():
        sys.exit(f"{berkas.name} sudah ada; pindahkan atau ganti namanya dulu agar bukti lama tidak tertimpa")
    return uji, berkas


async def main() -> None:
    logging.disable(logging.CRITICAL)  # log pustaka tidak lewat penyaring URL
    uji, berkas = siapkan()
    uji.cetak(f"Kriteria 3  Dialek: {uji.dialek}  Tanggal: {date.today().isoformat()}  "
              f"google-adk {version('google-adk')}, SQLAlchemy {version('sqlalchemy')}")
    try:
        try:
            for nama, fungsi in DAFTAR_UJI:
                await jalankan(uji, nama, fungsi)
        finally:
            if uji.sesi_dibuat:
                await jalankan(uji, "Pembersihan", bersihkan)
    finally:
        lulus = sum(uji.hasil.values())
        gagal = [n for n, ok in uji.hasil.items() if not ok]
        uji.cetak(f"Ringkasan: {lulus} LULUS, {len(gagal)} GAGAL" + (f" ({', '.join(gagal)})" if gagal else ""))
        berkas.write_text("\n".join(uji.baris) + "\n", encoding="utf-8", newline="\n")
        print(f"Bukti ditulis ke {berkas.name}")
    if gagal:
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
