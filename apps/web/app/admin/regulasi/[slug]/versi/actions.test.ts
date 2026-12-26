import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAdminRegulationById } from "@/lib/data/regulations";
import { findVersion, sahkanVersiDenganAudit } from "@/lib/data/versions";
import {
  PESAN_KUNCI_BELUM_SIAP,
  PESAN_TANGGAL_KEMBAR,
  PESAN_TANPA_BERKAS,
  PenandatanganBelumSiapError,
  VersionEffectiveDateTakenError,
  VersionNotEditableError,
  VersionWithoutFileError,
  pesanTolakSahkan,
} from "@/lib/domain/versi-admin";
import { sahkanVersi } from "./actions";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((tujuan: string) => {
    throw new Error(`redirect ${tujuan}`);
  }),
}));
vi.mock("@/lib/sesi", () => ({ wajibAdmin: vi.fn(async () => ({ id: "admin-1", email: "a@kampus.ac.id" })) }));
vi.mock("@/lib/penyimpanan", () => ({ simpanBerkas: vi.fn(), hapusBerkas: vi.fn() }));
vi.mock("@/lib/data/regulations", () => ({ getAdminRegulationById: vi.fn() }));
vi.mock("@/lib/data/versions", () => ({ findVersion: vi.fn(), sahkanVersiDenganAudit: vi.fn() }));

const REGULASI = "0198a3a0-0000-7000-8000-0000000000a1";
const VERSI = "0198a3a0-0000-7000-8000-0000000000b1";
const PENANDA = "2026-12-01T00:00:00.000Z";
const versi = (status: string) =>
  ({ id: VERSI, status, versionNumber: "2.0", fileKey: "k", fileName: "a.pdf", fileSize: 8 }) as never;

const sahkan = () => sahkanVersi(REGULASI, VERSI, PENANDA);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getAdminRegulationById).mockResolvedValue({ id: REGULASI, slug: "aturan", name: "Aturan" } as never);
  vi.mocked(findVersion).mockResolvedValue(versi("DRAF"));
  vi.mocked(sahkanVersiDenganAudit).mockResolvedValue(undefined);
});

describe("sahkanVersi", () => {
  it("berhasil: kembali ke daftar versi", async () => {
    await expect(sahkan()).rejects.toThrow("redirect /admin/regulasi/aturan/versi");
  });

  it.each([
    [new VersionWithoutFileError(), PESAN_TANPA_BERKAS],
    [new VersionEffectiveDateTakenError(), PESAN_TANGGAL_KEMBAR],
    [new PenandatanganBelumSiapError("kunci"), PESAN_KUNCI_BELUM_SIAP],
  ])("%s menjadi pesan untuk Admin", async (galat, pesan) => {
    vi.mocked(sahkanVersiDenganAudit).mockRejectedValue(galat);
    expect(await sahkan()).toEqual({ pesan });
  });

  it.each([
    ["masih Draf", versi("DRAF"), "Versi ini baru saja diubah. Muat ulang halaman, lalu coba lagi."],
    ["sudah Sah", versi("SAH"), pesanTolakSahkan("BUKAN_DRAF", "SAH")],
    ["sudah tidak ada", undefined, "Versi tidak ditemukan atau sudah dihapus."],
  ])("kalah cepat dari permintaan lain, versi %s", async (_label, terbaru, pesan) => {
    vi.mocked(sahkanVersiDenganAudit).mockRejectedValue(new VersionNotEditableError());
    vi.mocked(findVersion).mockResolvedValueOnce(versi("DRAF")).mockResolvedValueOnce(terbaru);
    expect(await sahkan()).toEqual({ pesan });
  });

  it("galat lain: pesan umum, isinya tidak dicatat", async () => {
    vi.mocked(sahkanVersiDenganAudit).mockRejectedValue(new TypeError("postgresql://kyrion:rahasia@db"));
    expect(await sahkan()).toEqual({ pesan: "Versi gagal disahkan. Coba lagi." });
    expect(console.error).toHaveBeenCalledExactlyOnceWith("sahkanVersi gagal:", "TypeError");
  });
});
