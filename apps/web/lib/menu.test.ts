import { describe, expect, it } from "vitest";
import { MENU_ADMIN, MENU_UTAMA, menuAktif } from "./menu";

const isi = (menu: typeof MENU_UTAMA) => menu.map((m) => `${m.label} ${m.href}`);

describe("isi menu", () => {
  it("menu utama dipakai semua peran", () => {
    expect(isi(MENU_UTAMA)).toEqual(["New chat /tanya", "Regulations /"]);
  });

  it("menu Admin", () => {
    expect(isi(MENU_ADMIN)).toEqual([
      "Manage regulations /admin/regulasi",
      "Categories /admin/kategori",
      "Verify file /admin/verifikasi",
      "User chats /admin/percakapan",
      "Audit log /admin/audit",
    ]);
  });
});

describe("menuAktif", () => {
  it("halaman turunan menyalakan menu induknya", () => {
    expect(menuAktif("/admin/regulasi", "/admin/regulasi")).toBe(true);
    expect(menuAktif("/admin/regulasi", "/admin/regulasi/pedoman/versi/baru")).toBe(true);
    expect(menuAktif("/admin/regulasi", "/admin/kategori")).toBe(false);
  });

  it("awalan yang kebetulan sama bukan turunan", () => {
    expect(menuAktif("/admin/audit", "/admin/auditor")).toBe(false);
  });

  it("Regulations menyala di daftar dan di halaman regulasi, bukan di semua halaman", () => {
    expect(menuAktif("/", "/")).toBe(true);
    expect(menuAktif("/", "/regulasi/pedoman-akademik")).toBe(true);
    expect(menuAktif("/", "/tanya")).toBe(false);
    expect(menuAktif("/", "/admin/regulasi")).toBe(false);
  });

  it("New chat hanya menyala di percakapan baru, bukan saat membaca percakapan lama", () => {
    expect(menuAktif("/tanya", "/tanya")).toBe(true);
    expect(menuAktif("/tanya", "/tanya/0198a3a0-0000-7000-8000-000000000001")).toBe(false);
  });
});
