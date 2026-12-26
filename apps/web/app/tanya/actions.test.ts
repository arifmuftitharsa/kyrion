import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { tanyaAsisten } from "@/lib/asisten/klien";
import { cariPercakapanMilik, riwayatTerakhir, simpanGiliran } from "@/lib/data/percakapan";
import { catatPercobaan } from "@/lib/data/percobaan-tanya";
import { catatKejadian } from "@/lib/log/keamanan";
import { wajibMasuk } from "@/lib/sesi";
import { tanya } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/sesi", () => ({ wajibMasuk: vi.fn() }));
vi.mock("@/lib/asisten/klien", () => ({ tanyaAsisten: vi.fn() }));
vi.mock("@/lib/data/percakapan", () => ({
  cariPercakapanMilik: vi.fn(),
  riwayatTerakhir: vi.fn(),
  simpanGiliran: vi.fn(),
}));
vi.mock("@/lib/data/percobaan-tanya", () => ({ catatPercobaan: vi.fn() }));
vi.mock("@/lib/log/keamanan", () => ({ catatKejadian: vi.fn() }));

const ID = "0198a3a0-0000-7000-8000-000000000001";

const TOLAK = {
  status: "TOLAK" as const,
  jawaban: "teks",
  pilihan: [],
  tanggal_pilihan: [],
  tanggal_acuan: null,
  sitasi: [],
  alasan: "di_luar_cakupan" as const,
  regulasi_belum_tersedia: [],
  meta: { model: "m", panggilan_model: 0, durasi_ms: 1 },
};

/** Semua dependensi berhasil dan asisten menjawab dengan penolakan. */
function siapkanBerhasil() {
  vi.mocked(cariPercakapanMilik).mockResolvedValue({ id: ID, title: "t" });
  vi.mocked(catatPercobaan).mockResolvedValue({ diizinkan: true, percobaanId: ID });
  vi.mocked(riwayatTerakhir).mockResolvedValue([]);
  vi.mocked(tanyaAsisten).mockResolvedValue({ ok: true, respons: TOLAK });
  vi.mocked(simpanGiliran).mockResolvedValue(true);
}

function tidakAdaEfek() {
  expect(cariPercakapanMilik).not.toHaveBeenCalled();
  expect(catatPercobaan).not.toHaveBeenCalled();
  expect(tanyaAsisten).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(wajibMasuk).mockResolvedValue({ userId: "u1", sesiId: ID, email: "a@kampus.ac.id", role: "SIVITAS" });
});

describe("tanya", () => {
  it("anonim ditolak sebelum apa pun, juga bila masukannya sah", async () => {
    vi.mocked(wajibMasuk).mockRejectedValue(new Error("REDIRECT:/masuk"));
    await expect(tanya({ pertanyaan: "a" })).rejects.toThrow("REDIRECT:/masuk");
    tidakAdaEfek();
    expect(catatKejadian).not.toHaveBeenCalled();
  });

  it.each([
    ["catatPercobaan", catatPercobaan],
    ["riwayatTerakhir", riwayatTerakhir],
    ["simpanGiliran", simpanGiliran],
  ])("galat dari %s: hasil seragam, log tanpa pesan galatnya", async (_nama, dependensi) => {
    const catatan = vi.spyOn(console, "error").mockImplementation(() => {});
    siapkanBerhasil();
    vi.mocked(dependensi).mockRejectedValueOnce(new Error("postgres://rahasia isi pertanyaan"));

    expect(await tanya({ pertanyaan: "isi pertanyaan", percakapanId: ID })).toEqual({
      ok: false,
      kode: "asisten_tidak_tersedia",
      pesan: "Asisten sedang tidak tersedia. Coba lagi nanti.",
    });
    expect(dependensi).toHaveBeenCalled();
    expect(vi.mocked(catatKejadian).mock.calls).toEqual([["asisten_gagal", { kode: "galat_internal" }]]);
    expect(catatan.mock.calls).toEqual([["tanya gagal:", "Error"]]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([undefined, ID])(
    "giliran tersimpan (percakapan %s): riwayat di bilah sisi disegarkan",
    async (percakapanId) => {
      siapkanBerhasil();
      expect(await tanya({ pertanyaan: "a", percakapanId })).toMatchObject({ ok: true });
      expect(refresh).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ["bukan objek", "a"],
    ["field asing", { pertanyaan: "a", userId: "u2" }],
    ["peran dari klien", { pertanyaan: "a", role: "ADMIN" }],
    ["pertanyaan kosong", { pertanyaan: "  " }],
    ["pertanyaan 1001 code point", { pertanyaan: "😀".repeat(1001) }],
    ["percakapanId bukan UUID", { pertanyaan: "a", percakapanId: "1" }],
    ["tanggal tidak ada", { pertanyaan: "a", tanggalDipilih: "2026-02-30" }],
    ["pilihan 101 karakter", { pertanyaan: "a", pilihanDipilih: "a".repeat(101) }],
    ["null", { pertanyaan: "a", pilihanDipilih: null }],
  ])("menolak masukan %s", async (_nama, masukan) => {
    expect(await tanya(masukan)).toMatchObject({ ok: false, kode: "masukan_tidak_valid" });
    tidakAdaEfek();
  });

  it("masukan sah diteruskan dengan userId dari sesi; 1000 emoji diterima", async () => {
    vi.mocked(catatPercobaan).mockResolvedValue({ diizinkan: false, sisaDetik: 5, batas: "pribadi" });
    expect(await tanya({ pertanyaan: "😀".repeat(1000) })).toMatchObject({ kode: "batas_laju" });
    expect(catatPercobaan).toHaveBeenCalledWith("u1", "SIVITAS");
    expect(refresh).not.toHaveBeenCalled();
  });
});
