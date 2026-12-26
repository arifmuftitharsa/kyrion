import { describe, expect, it } from "vitest";
import { kelompokHari, uraikanAudit } from "./audit";

describe("kelompokHari", () => {
  // 24 Desember 2026 pukul 00.30 WIB; di UTC masih 23 Desember.
  const SEKARANG = new Date("2026-12-23T17:30:00Z");
  const kelompok = (...waktu: string[]) =>
    kelompokHari(
      waktu.map((w) => ({ createdAt: new Date(w) })),
      SEKARANG,
    ).map(([judul, isi]) => [judul, isi.length]);

  it("hari dihitung menurut WIB; hari ini dan kemarin diberi sebutan", () => {
    expect(
      kelompok("2026-12-23T17:20:00Z", "2026-12-23T17:00:00Z", "2026-12-23T16:59:59Z", "2026-12-20T03:00:00Z"),
    ).toEqual([
      ["Hari ini, 24 Desember 2026", 2],
      ["Kemarin, 23 Desember 2026", 1],
      ["20 Desember 2026", 1],
    ]);
  });

  it("tanpa entri tidak ada kelompok", () => {
    expect(kelompok()).toEqual([]);
  });
});

describe("uraikanAudit", () => {
  const uraikan = (
    action: Parameters<typeof uraikanAudit>[0]["action"],
    objectType: string,
    keterangan: string | null,
  ) => uraikanAudit({ action, objectType, keterangan });

  it.each([
    ["UNGGAH_BERKAS", "version", "mengunggah berkas PDF"],
    ["PENGESAHAN", "version", "mengesahkan versi"],
    ["PEMBATALAN", "version", "membatalkan Draf"],
    ["PENGHAPUSAN", "version", "menghapus Draf"],
    ["PENGHAPUSAN", "regulation", "menghapus regulasi"],
    ["PENGHAPUSAN", "category", "menghapus kategori"],
    // Percakapan yang dihapus di sisi Admin tetap terlihat oleh pemiliknya.
    ["PENGHAPUSAN", "conversation", "menyembunyikan percakapan pengguna"],
    ["GAGAL_VERIFIKASI", "version", "menemukan berkas yang gagal diverifikasi"],
    ["BUKA_PERCAKAPAN", "conversation", "membuka percakapan pengguna"],
  ] as const)("%s pada %s: %s", (action, objectType, kalimat) => {
    expect(uraikan(action, objectType, null).kalimat).toBe(kalimat);
  });

  it("jenis objek yang belum dikenal tetap disebut apa adanya", () => {
    expect(uraikan("PENGHAPUSAN", "arsip", null).kalimat).toBe("menghapus arsip");
  });

  it("nama regulasi dan versi ditulis apa adanya", () => {
    expect(uraikan("PENGESAHAN", "version", "Aturan Uji, versi 1-2").keterangan).toBe("Aturan Uji, versi 1-2");
    expect(uraikan("PENGHAPUSAN", "conversation", null).keterangan).toBeNull();
  });

  it("alasan Admin membuka percakapan diberi label", () => {
    expect(uraikan("BUKA_PERCAKAPAN", "conversation", "Memeriksa laporan").keterangan).toBe(
      "Alasan: Memeriksa laporan",
    );
  });

  it("kode dari pengindeks dibaca sebagai kata", () => {
    expect(uraikan("GAGAL_VERIFIKASI", "version", "tanda-tangan-tidak-valid").keterangan).toBe(
      "tanda tangan tidak valid",
    );
  });
});
