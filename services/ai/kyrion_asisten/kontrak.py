"""Skema permintaan, keluaran model, respons, dan galat POST /v1/tanya (docs/arsitektur.md bagian 2).

Semua field Optional diberi `= None`: set_model_response google-adk 2.16.0 membuang nilai None (#8047).
"""

from __future__ import annotations

import datetime as dt
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_serializer, model_validator

Peran = Literal["pengguna", "asisten"]
# Nilai enum ResponseType (apps/web/prisma/schema.prisma).
Status = Literal["JAWABAN", "TANYA_BALIK", "TOLAK"]
JenisRujukan = Literal["potongan", "versi"]
AlasanTolak = Literal[
    "di_luar_cakupan",
    "tidak_ada_konteks",
    "versi_tidak_tersedia",
    "tidak_terverifikasi",
    "batas_langkah",
    "diblokir_model",
    "tanggal_tidak_sah",
]
KodeGalat = Literal[
    "permintaan_tidak_valid",
    "tidak_terautentikasi",
    "kuota_habis",
    "layanan_sibuk",
    "asisten_tidak_tersedia",
    "waktu_habis",
]

TeksMasukan = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
TeksPilihan = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
TeksPilihanDipilih = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
NomorHalaman = Annotated[int, Field(ge=1)]
Hitungan = Annotated[int, Field(ge=0)]


class _Masukan(BaseModel):
    """Masukan dari luar: field tak dikenal ditolak (N-04)."""

    model_config = ConfigDict(extra="forbid")


class PesanRiwayat(_Masukan):
    peran: Peran
    isi: TeksMasukan


class PermintaanTanya(_Masukan):
    permintaan_id: UUID
    percakapan_id: UUID
    tanggal_hari_ini: dt.date
    pertanyaan: TeksMasukan
    tanggal_dipilih: dt.date | None = None  # dari tombol tanya balik; mengesampingkan tanggal di teks
    pilihan_dipilih: TeksPilihanDipilih | None = None  # tombol tanya balik model; tidak dibaca penentu tanggal
    riwayat: list[PesanRiwayat] = Field(default_factory=list, max_length=6)


class RujukanModel(BaseModel):
    """Diisi model. Kelengkapan per jenis diperiksa validator sitasi, bukan skema."""

    jenis: JenisRujukan
    version_id: UUID
    chunk_id: UUID | None = None
    kutipan: str | None = None

    # google-adk 2.16.0 (set_model_response) mem-json.dumps hasil model_dump mode python: UUID harus sudah str.
    @field_serializer("version_id", "chunk_id")
    def _uuid_sebagai_str(self, nilai: UUID | None) -> str | None:
        return None if nilai is None else str(nilai)


class KeluaranModel(BaseModel):
    """output_schema agen. Tanpa aturan lintas-field agar set_model_response tidak gagal di tengah giliran."""

    status: Status
    jawaban: str
    pilihan: list[str] = Field(default_factory=list)
    alasan: AlasanTolak | None = None
    rujukan: list[RujukanModel] = Field(default_factory=list)


class Sitasi(BaseModel):
    """Rujukan yang sudah diperkaya server dari basis data."""

    jenis: JenisRujukan
    regulasi: str
    version_id: UUID
    versi: str
    heading: str | None = None
    chunk_id: UUID | None = None
    page_start: NomorHalaman | None = None
    page_end: NomorHalaman | None = None
    kutipan: str | None = None

    @model_validator(mode="after")
    def _halaman_urut(self) -> Self:
        if self.page_start is not None and self.page_end is not None and self.page_end < self.page_start:
            raise ValueError("page_end lebih kecil dari page_start")
        return self


class Meta(BaseModel):
    model: str
    panggilan_model: Hitungan
    durasi_ms: Hitungan


class ResponsTanya(BaseModel):
    status: Status
    jawaban: str
    pilihan: list[TeksPilihan]
    tanggal_pilihan: list[dt.date] = Field(default_factory=list)  # sejajar dengan pilihan
    tanggal_acuan: dt.date | None = None
    sitasi: list[Sitasi]
    alasan: AlasanTolak | None = None
    regulasi_belum_tersedia: list[str] = Field(default_factory=list)
    meta: Meta

    @model_validator(mode="after")
    def _sesuai_status(self) -> Self:
        """Fail-closed: isi yang tidak cocok dengan status ditolak."""
        match self.status:
            case "JAWABAN":
                sah = bool(self.sitasi) and not self.pilihan and self.alasan is None
            case "TANYA_BALIK":
                sah = 2 <= len(self.pilihan) <= 4 and not self.sitasi and self.alasan is None
            case "TOLAK":
                sah = self.alasan is not None and not self.sitasi and not self.pilihan
        if not sah:
            raise ValueError(f"pilihan, sitasi, atau alasan tidak sesuai untuk status {self.status}")
        if self.tanggal_pilihan and (self.status != "TANYA_BALIK" or len(self.tanggal_pilihan) != len(self.pilihan)):
            raise ValueError("tanggal_pilihan hanya untuk TANYA_BALIK dan harus sepanjang pilihan")
        return self


class Galat(BaseModel):
    kode: KodeGalat
    pesan: str
