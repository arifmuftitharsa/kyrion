"""Klien embedding gemini-embedding-2 (768 dimensi) dengan pelambat, percobaan ulang, dan validasi hasil.

Fakta dari dokumentasi resmi yang dijaga di sini:
- Model ini tidak punya task_type; tugas dinyatakan lewat teks (`teks_dokumen`, `teks_kueri`).
- Beberapa input langsung dalam `contents` digabung jadi SATU embedding, jadi tiap teks dibungkus
  `types.Content` sendiri dan jumlah vektor wajib sama dengan jumlah potongan.
- Dimensi < 3072 direnormalisasi model; norma yang jauh dari 1 berarti respons tidak bisa dipercaya.

Pesan galat dan log tidak pernah memuat pesan mentah dari API (bisa memuat apa saja) maupun kunci API.
"""

from __future__ import annotations

import contextlib
import importlib
import logging
import math
import random
import re
import time
from collections.abc import Callable, Sequence
from typing import Any

from google.genai import errors, types

from .log import NAMA_LOGGER, catat, ringkas_galat
from .penggalan import Potongan

# Galat transport yang dikenal. google-genai (_api_client.py) memakai httpx atau fork-nya httpx2 (salah satu
# terpasang; httpx2 di lock ini) dan mengulang TimeoutException/ConnectError miliknya; di sini dipakai induknya,
# TransportError (timeout, koneksi, baca/tulis terputus). TimeoutError/ConnectionError bawaan untuk soket.
_TRANSPORT: tuple[type[BaseException], ...] = (TimeoutError, ConnectionError)
for _nama in ("httpx", "httpx2"):
    with contextlib.suppress(ImportError, AttributeError):
        _TRANSPORT += (importlib.import_module(_nama).TransportError,)

MODEL = "gemini-embedding-2"
DIMENSI = 768
TOLERANSI_NORMA = 0.01
MAKS_PERCOBAAN = 4  # panggilan per batch: 1 awal + 3 ulang (jeda 5, 10, 20 detik tanpa retryDelay)
JEDA_AWAL = 5.0
MAKS_JEDA = 60.0  # retryDelay di atas ini (kuota harian habis) tidak ditunggu: pekerjaan dikembalikan ke antrean
BATAS_WAKTU_KUERI_DETIK = 10.0  # pengguna sedang menunggu, jadi jauh lebih pendek dari panggilan indexer

_DETIK = re.compile(r"([0-9]+(?:\.[0-9]+)?)s")


class KunciDitolak(Exception):
    """API menolak kunci (401/403). Bukan kesalahan pekerjaan: pemanggil mengembalikan pekerjaan ke antrean
    dan menghentikan proses. Tidak diulang di sini."""

    kode = "embedding-kunci-ditolak"

    def __init__(self) -> None:
        super().__init__(self.kode)


class EmbeddingGagal(Exception):
    """`kode` untuk failure_reason; `sementara` True = pekerjaan boleh diulang oleh antrean (attempts < 3)."""

    def __init__(self, kode: str, *, sementara: bool) -> None:
        super().__init__(kode)
        self.kode = kode
        self.sementara = sementara


class KuotaEmbeddingHabis(EmbeddingGagal):
    def __init__(self) -> None:
        super().__init__("embedding-kuota-habis", sementara=True)


def teks_dokumen(heading: str | None, content: str) -> str:
    return f"title: {heading or 'none'} | text: {content}"


def teks_kueri(isi: str) -> str:
    """Format kueri untuk agen; harus dipasangkan dengan `teks_dokumen` (model asimetris)."""
    return f"task: search result | query: {isi}"


def _retry_delay(galat: errors.APIError) -> float | None:
    """retryDelay dari google.rpc.RetryInfo ("34s") bila ada; None bila tidak ada atau tidak terbaca."""
    detail = galat.details.get("error", {}).get("details", []) if isinstance(galat.details, dict) else []
    for d in detail if isinstance(detail, list) else []:
        nilai = d.get("retryDelay") if isinstance(d, dict) else None
        if isinstance(nilai, str) and (m := _DETIK.fullmatch(nilai)):
            return float(m.group(1))
    return None


class ModelTidakDitemukan(KunciDitolak):
    """Model tidak ada (404): salah konfigurasi, diperlakukan sama dengan kunci ditolak."""

    kode = "salin-model-tidak-ditemukan"


class PengulangPanggilan:
    """Pelambat rpm dan percobaan ulang untuk satu jenis panggilan model; dipakai embedding dan penyalinan gambar.
    `awalan` menamai kode galat dan peristiwa log. Galat: KunciDitolak, ModelTidakDitemukan (bila `tolak_404`),
    atau EmbeddingGagal (`sementara` True = pekerjaan boleh diulang antrean)."""

    def __init__(
        self,
        *,
        rpm: int,
        awalan: str,
        tidur: Callable[[float], None] = time.sleep,
        jam: Callable[[], float] = time.monotonic,
        acak: Callable[[], float] = random.random,
        tolak_404: bool = False,
    ) -> None:
        if rpm < 1:
            raise ValueError("rpm harus >= 1")
        self._selang, self._awalan, self._tolak_404 = 60.0 / rpm, awalan, tolak_404
        self._tidur, self._jam, self._acak = tidur, jam, acak
        self._panggilan_terakhir: float | None = None
        self._logger = logging.getLogger(NAMA_LOGGER)

    def panggil(self, fungsi: Callable[[], Any]) -> Any:
        for percobaan in range(1, MAKS_PERCOBAAN + 1):
            self._lambatkan()
            try:
                return fungsi()
            except errors.APIError as galat:
                jeda = self._jeda_setelah(galat, percobaan)
                if jeda is None:
                    raise self._galat_permanen(galat.code) from None
                medan: dict[str, Any] = {"kode": f"http-{galat.code}"}
            except _TRANSPORT as galat:  # galat lain (ValueError, bug) naik tanpa diulang
                jeda, medan = self._jeda_backoff(percobaan), ringkas_galat(galat)
            if percobaan == MAKS_PERCOBAAN or jeda > MAKS_JEDA:
                raise EmbeddingGagal(f"{self._awalan}-berulang-gagal", sementara=True) from None
            catat(self._logger, f"{self._awalan}_ulang", tingkat=logging.WARNING, percobaan=percobaan, **medan)
            self._tidur(jeda)
        raise AssertionError("tidak tercapai")  # pragma: no cover

    def _galat_permanen(self, kode: int | None) -> KunciDitolak | EmbeddingGagal:
        if kode in (401, 403):
            return KunciDitolak()
        if self._tolak_404 and kode == 404:
            return ModelTidakDitemukan()
        return EmbeddingGagal(f"{self._awalan}-tidak-valid", sementara=False)

    def _jeda_setelah(self, galat: errors.APIError, percobaan: int) -> float | None:
        """None = galat permanen (4xx selain 429); angka = detik menunggu sebelum mencoba lagi."""
        if galat.code == 429:
            tunggu = _retry_delay(galat)
            return tunggu if tunggu is not None else self._jeda_backoff(percobaan)
        if isinstance(galat.code, int) and galat.code >= 500:
            return self._jeda_backoff(percobaan)
        return None

    def _jeda_backoff(self, percobaan: int) -> float:
        return min(MAKS_JEDA, JEDA_AWAL * 2 ** (percobaan - 1)) * (1 + 0.2 * self._acak())

    def _lambatkan(self) -> None:
        sekarang = self._jam()
        if self._panggilan_terakhir is not None and sekarang - self._panggilan_terakhir < self._selang:
            self._tidur(self._selang - (sekarang - self._panggilan_terakhir))
        self._panggilan_terakhir = self._jam()


class KlienEmbedding:
    """`klien`: objek dengan `.models.embed_content(model=, contents=, config=)` (genai.Client atau tiruan uji)."""

    def __init__(
        self,
        klien: Any,
        *,
        rpm: int,
        batch: int,
        tidur: Callable[[float], None] = time.sleep,
        jam: Callable[[], float] = time.monotonic,
        acak: Callable[[], float] = random.random,
    ) -> None:
        if batch < 1:
            raise ValueError("rpm dan batch harus >= 1")
        self._klien, self._batch = klien, batch
        self._pengulang = PengulangPanggilan(rpm=rpm, awalan="embedding", tidur=tidur, jam=jam, acak=acak)

    def embed(self, potongan: Sequence[Potongan]) -> list[list[float]]:
        """Satu vektor 768 dimensi per potongan, urutan sama. Melempar EmbeddingGagal."""
        vektor: list[list[float]] = []
        for i in range(0, len(potongan), self._batch):
            vektor += self._satu_batch([teks_dokumen(p.heading, p.content) for p in potongan[i : i + self._batch]])
        return vektor

    def embed_kueri(self, kueri: str, *, batas_waktu_detik: float = BATAS_WAKTU_KUERI_DETIK) -> list[float]:
        """Vektor satu kueri; awalan kueri dipasang di sini saja. Satu panggilan: tanpa ulang dan tanpa jeda,
        karena ada pengguna yang menunggu. Melempar KuotaEmbeddingHabis, EmbeddingGagal, atau KunciDitolak."""
        config = types.EmbedContentConfig(
            output_dimensionality=DIMENSI,
            http_options=types.HttpOptions(timeout=int(batas_waktu_detik * 1000)),
        )
        contents = [types.Content(parts=[types.Part(text=teks_kueri(kueri))])]
        try:
            respons = self._klien.models.embed_content(model=MODEL, contents=contents, config=config)
        except errors.APIError as galat:
            if galat.code == 429:
                raise KuotaEmbeddingHabis from None
            if galat.code in (401, 403):
                raise KunciDitolak from None
            if isinstance(galat.code, int) and galat.code >= 500:
                raise EmbeddingGagal("embedding-berulang-gagal", sementara=True) from None
            raise EmbeddingGagal("embedding-tidak-valid", sementara=False) from None
        except _TRANSPORT:
            raise EmbeddingGagal("embedding-berulang-gagal", sementara=True) from None
        return self._periksa(respons, 1)[0]

    def _satu_batch(self, teks: list[str]) -> list[list[float]]:
        # Tiap teks dibungkus Content sendiri; daftar teks mentah akan digabung menjadi satu embedding.
        contents = [types.Content(parts=[types.Part(text=t)]) for t in teks]
        config = types.EmbedContentConfig(output_dimensionality=DIMENSI)
        respons = self._pengulang.panggil(
            lambda: self._klien.models.embed_content(model=MODEL, contents=contents, config=config)
        )
        return self._periksa(respons, len(teks))

    @staticmethod
    def _periksa(respons: Any, jumlah: int) -> list[list[float]]:
        embeddings = getattr(respons, "embeddings", None)
        if not isinstance(embeddings, list) or len(embeddings) != jumlah:
            raise EmbeddingGagal("embedding-tidak-valid", sementara=False)
        hasil: list[list[float]] = []
        for e in embeddings:
            nilai = getattr(e, "values", None)
            if (
                not isinstance(nilai, list)
                or len(nilai) != DIMENSI
                or not all(isinstance(x, float) and math.isfinite(x) for x in nilai)
            ):
                raise EmbeddingGagal("embedding-tidak-valid", sementara=False)
            if abs(math.sqrt(sum(x * x for x in nilai)) - 1.0) > TOLERANSI_NORMA:
                raise EmbeddingGagal("embedding-tidak-valid", sementara=False)
            hasil.append(nilai)
        return hasil
