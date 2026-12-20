import { describe, expect, it } from "vitest";
import { pilihMenu } from "./menu";

const labels = (peran: Parameters<typeof pilihMenu>[0]) => pilihMenu(peran).tautan.map((t) => t.label);

describe("pilihMenu", () => {
  it("tamu: hanya Masuk, tanpa Keluar", () => {
    expect(labels(null)).toEqual(["Masuk"]);
    expect(pilihMenu(null).bisaKeluar).toBe(false);
  });

  it("Sivitas: Daftar Regulasi, Tanya, dan Sesi, dengan Keluar", () => {
    expect(labels("SIVITAS")).toEqual(["Daftar Regulasi", "Tanya", "Sesi"]);
    expect(pilihMenu("SIVITAS").bisaKeluar).toBe(true);
  });

  it("Admin: Daftar Regulasi, Tanya, Kelola Regulasi, Periksa Berkas, Percakapan, Log audit, Sesi; dengan Keluar", () => {
    expect(labels("ADMIN")).toEqual(["Daftar Regulasi", "Tanya", "Kelola Regulasi", "Periksa Berkas", "Percakapan", "Log audit", "Sesi"]);
    expect(pilihMenu("ADMIN").tautan.find((t) => t.label === "Log audit")?.href).toBe("/admin/audit");
    expect(pilihMenu("ADMIN").tautan.find((t) => t.label === "Percakapan")?.href).toBe("/admin/percakapan");
    expect(pilihMenu("ADMIN").tautan.at(-1)?.href).toBe("/akun/sesi");
    expect(pilihMenu("ADMIN").bisaKeluar).toBe(true);
  });
});
