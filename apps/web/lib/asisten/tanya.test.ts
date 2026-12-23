import { describe, expect, it, vi } from "vitest";
import type { KodeGalatAsisten } from "@/lib/asisten/klien";
import type { ResponsTanya } from "@/lib/asisten/kontrak";
import { jalankanTanya, type DepsTanya } from "./tanya";

const SAYA = "u1";
const SESI = { userId: SAYA, role: "SIVITAS" } as const;
const LAMA = "0198a3a0-0000-7000-8000-000000000001";
const BARU = "0198a3a0-0000-7000-8000-000000000002";
const PERCOBAAN = "0198a3a0-0000-7000-8000-000000000003";

const sitasi: ResponsTanya["sitasi"][number] = {
  jenis: "potongan",
  regulasi: "Peraturan Akademik",
  version_id: LAMA,
  versi: "2",
  heading: "Pasal 12",
  chunk_id: LAMA,
  page_start: 7,
  page_end: 8,
  kutipan: "kutipan rahasia",
};
const respons: ResponsTanya = {
  status: "JAWABAN",
  jawaban: "Maksimal 24 SKS.",
  pilihan: [],
  tanggal_pilihan: [],
  tanggal_acuan: "2026-12-19",
  sitasi: [sitasi],
  alasan: null,
  regulasi_belum_tersedia: ["Kalender"],
  meta: { model: "m", panggilan_model: 1, durasi_ms: 10 },
};

// Percakapan tiruan: pemilik dan status hapus, seperti where di lib/data/percakapan.ts.
const PERCAKAPAN = { pemilik: SAYA, dihapus: false };

function buatDeps(percakapan = PERCAKAPAN) {
  const urutan: string[] = [];
  const catat = <T>(nama: string, nilai: T) => {
    urutan.push(nama);
    return nilai;
  };
  // 17.30 UTC = sudah 20 Desember di Jakarta.
  let waktu = Date.parse("2026-12-19T17:30:00Z");
  const deps = {
    cariPercakapanMilik: vi.fn<DepsTanya["cariPercakapanMilik"]>(async (userId) =>
      catat("cek", userId === percakapan.pemilik && !percakapan.dihapus ? { id: LAMA, title: "t" } : null),
    ),
    catatPercobaan: vi.fn<DepsTanya["catatPercobaan"]>(async () =>
      catat("catat", { diizinkan: true, percobaanId: PERCOBAAN }),
    ),
    riwayatTerakhir: vi.fn<DepsTanya["riwayatTerakhir"]>(async () => catat("riwayat", [])),
    tanyaAsisten: vi.fn<DepsTanya["tanyaAsisten"]>(async () => catat("klien", { ok: true, respons })),
    simpanGiliran: vi.fn<DepsTanya["simpanGiliran"]>(async () => catat("simpan", true)),
    catatKejadian: vi.fn<DepsTanya["catatKejadian"]>(),
    randomUUID: vi.fn(() => BARU),
    jam: () => new Date((waktu += 500)),
  } satisfies DepsTanya;
  return { deps, urutan };
}

const tanyaLama = { pertanyaan: "Batas SKS?", percakapanId: LAMA };

describe("jalankanTanya", () => {
  it("urutan: cek kepemilikan, catat, riwayat, klien, simpan", async () => {
    const { deps, urutan } = buatDeps();
    await jalankanTanya(SESI, tanyaLama, deps);
    expect(urutan).toEqual(["cek", "catat", "riwayat", "klien", "simpan"]);
  });

  it.each([
    ["milik orang lain", { pemilik: "u2", dihapus: false }],
    ["sudah dihapus", { pemilik: SAYA, dihapus: true }],
  ])("percakapan %s: tidak_ditemukan tanpa mencatat atau memanggil layanan", async (_nama, percakapan) => {
    const { deps, urutan } = buatDeps(percakapan);
    expect(await jalankanTanya(SESI, tanyaLama, deps)).toMatchObject({ ok: false, kode: "tidak_ditemukan" });
    expect(urutan).toEqual(["cek"]);
    expect(deps.catatPercobaan).not.toHaveBeenCalled();
    expect(deps.tanyaAsisten).not.toHaveBeenCalled();
  });

  it.each([
    [1, "1 detik"],
    [59, "59 detik"],
    [61, "2 menit"],
    [3600, "1 jam"],
    [86_000, "23 jam 54 menit"],
  ])("batas terlampaui (%i dtk): klien tidak dipanggil, pesan memuat %s", async (sisaDetik, teks) => {
    const { deps } = buatDeps();
    deps.catatPercobaan.mockResolvedValue({ diizinkan: false, sisaDetik, batas: "pribadi" });
    expect(await jalankanTanya(SESI, tanyaLama, deps)).toEqual({
      ok: false,
      kode: "batas_laju",
      pesan: `Batas pertanyaan tercapai. Coba lagi dalam ${teks}.`,
    });
    expect(deps.tanyaAsisten).not.toHaveBeenCalled();
    expect(deps.simpanGiliran).not.toHaveBeenCalled();
  });

  it("peran sesi diteruskan ke pencatatan", async () => {
    const { deps } = buatDeps();
    await jalankanTanya(SESI, tanyaLama, deps);
    expect(deps.catatPercobaan).toHaveBeenCalledWith(SAYA, "SIVITAS");
  });

  it("kuota bersama habis: pesan menyebut semua pengguna", async () => {
    const { deps } = buatDeps();
    deps.catatPercobaan.mockResolvedValue({ diizinkan: false, sisaDetik: 3600, batas: "bersama" });
    expect(await jalankanTanya(SESI, tanyaLama, deps)).toEqual({
      ok: false,
      kode: "batas_laju",
      pesan: "Kuota harian asisten untuk semua pengguna sudah habis. Coba lagi dalam 1 jam.",
    });
    expect(deps.tanyaAsisten).not.toHaveBeenCalled();
  });

  it.each<KodeGalatAsisten>([
    "kuota_habis",
    "layanan_sibuk",
    "asisten_tidak_tersedia",
    "waktu_habis",
    "permintaan_tidak_valid",
    "tidak_sah",
    "jaringan",
    "respons_tidak_valid",
  ])("galat klien %s: tidak menyimpan, log tanpa isi, pesan seragam", async (kode) => {
    const { deps } = buatDeps();
    deps.tanyaAsisten.mockResolvedValue({ ok: false, kode });
    expect(await jalankanTanya(SESI, tanyaLama, deps)).toEqual({
      ok: false,
      kode: "asisten_tidak_tersedia",
      pesan: "Asisten sedang tidak tersedia. Coba lagi nanti.",
    });
    expect(deps.simpanGiliran).not.toHaveBeenCalled();
    expect(deps.catatKejadian.mock.calls).toEqual([["asisten_gagal", { permintaanId: PERCOBAAN, kode }]]);
  });

  it("sukses: menyimpan giliran lengkap, hasil ke klien tanpa kutipan, chunk_id, dan halaman", async () => {
    const { deps } = buatDeps();
    const hasil = await jalankanTanya(SESI, tanyaLama, deps);

    expect(deps.simpanGiliran).toHaveBeenCalledWith({
      userId: SAYA,
      percakapanId: LAMA,
      percakapanBaru: false,
      pertanyaan: "Batas SKS?",
      jawaban: { responseType: "JAWABAN", content: "Maksimal 24 SKS.", citations: [sitasi], responseMs: 500 },
    });
    expect(hasil).toEqual({
      ok: true,
      status: "JAWABAN",
      jawaban: "Maksimal 24 SKS.",
      pilihan: [],
      tanggal_pilihan: [],
      tanggal_acuan: "2026-12-19",
      regulasi_belum_tersedia: ["Kalender"],
      alasan: null,
      sitasi: [{ regulasi: "Peraturan Akademik", versi: "2", heading: "Pasal 12" }],
      percakapanId: LAMA,
      percakapanBaru: false,
    });
    expect(deps.catatKejadian).not.toHaveBeenCalled();
  });

  it("riwayat dipetakan, dipotong 1000 code point, pesan kosong dibuang", async () => {
    const { deps } = buatDeps();
    deps.riwayatTerakhir.mockResolvedValue([
      { role: "PENGGUNA", content: "  halo  ", responseType: null },
      { role: "ASISTEN", content: "   ", responseType: "JAWABAN" },
      { role: "ASISTEN", content: "😀".repeat(1200), responseType: "JAWABAN" },
    ]);
    await jalankanTanya(SESI, tanyaLama, deps);
    expect(deps.riwayatTerakhir).toHaveBeenCalledWith(SAYA, LAMA);
    expect(deps.tanyaAsisten.mock.calls[0][0].riwayat).toEqual([
      { peran: "pengguna", isi: "halo" },
      { peran: "asisten", isi: "😀".repeat(1000) },
    ]);
  });

  it("giliran yang ditolak tidak dikirim sebagai riwayat, termasuk pertanyaannya", async () => {
    const { deps } = buatDeps();
    deps.riwayatTerakhir.mockResolvedValue([
      { role: "PENGGUNA", content: "halo", responseType: null },
      { role: "ASISTEN", content: "Penolakan 1", responseType: "TOLAK" },
      { role: "PENGGUNA", content: "cuti", responseType: null },
      { role: "ASISTEN", content: "Mana yang dimaksud?", responseType: "TANYA_BALIK" },
      { role: "PENGGUNA", content: "kamu siapa", responseType: null },
      { role: "ASISTEN", content: "Penolakan 2", responseType: "TOLAK" },
    ]);
    await jalankanTanya(SESI, tanyaLama, deps);
    expect(deps.tanyaAsisten.mock.calls[0][0].riwayat).toEqual([
      { peran: "pengguna", isi: "cuti" },
      { peran: "asisten", isi: "Mana yang dimaksud?" },
    ]);
  });

  it("percakapan baru: UUID buatan web, tanpa cek dan riwayat, tanggal Jakarta, id percobaan", async () => {
    const { deps, urutan } = buatDeps();
    const hasil = await jalankanTanya(SESI, { pertanyaan: "Batas SKS?" }, deps);
    expect(urutan).toEqual(["catat", "klien", "simpan"]);
    expect(deps.tanyaAsisten.mock.calls[0][0]).toMatchObject({
      permintaan_id: PERCOBAAN,
      percakapan_id: BARU,
      tanggal_hari_ini: "2026-12-20",
      riwayat: [],
    });
    expect(deps.simpanGiliran.mock.calls[0][0]).toMatchObject({ percakapanId: BARU, percakapanBaru: true });
    expect(hasil).toMatchObject({ ok: true, percakapanId: BARU, percakapanBaru: true });
  });

  it("tanggalDipilih dan pilihanDipilih diteruskan tanpa mengubah pertanyaan", async () => {
    const { deps } = buatDeps();
    await jalankanTanya(SESI, { ...tanyaLama, tanggalDipilih: "2026-01-05", pilihanDipilih: "S1" }, deps);
    expect(deps.tanyaAsisten.mock.calls[0][0]).toMatchObject({
      pertanyaan: "Batas SKS?",
      tanggal_dipilih: "2026-01-05",
      pilihan_dipilih: "S1",
    });
  });

  it("simpanGiliran false: tidak_ditemukan", async () => {
    const { deps } = buatDeps();
    deps.simpanGiliran.mockResolvedValue(false);
    expect(await jalankanTanya(SESI, tanyaLama, deps)).toMatchObject({ ok: false, kode: "tidak_ditemukan" });
  });
});
