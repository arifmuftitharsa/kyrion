import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Kerangka from "./Kerangka";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/kategori" }));
vi.mock("@/app/masuk/actions", () => ({ keluar: vi.fn() }));

const sivitas = renderToStaticMarkup(<Kerangka email="105229901@student.contoh.ac.id" role="SIVITAS" />);
const admin = renderToStaticMarkup(<Kerangka email="admin.akademik@contoh.ac.id" role="ADMIN" />);

describe("Kerangka", () => {
  it("Sivitas mendapat menu utama tanpa menu Admin", () => {
    expect(sivitas).toContain('href="/tanya"');
    expect(sivitas).toContain("Regulations");
    expect(sivitas).not.toContain("/admin/");
  });

  it("Admin mendapat menu tambahan, dan hanya halaman yang terbuka yang ditandai", () => {
    for (const alamat of ["regulasi", "kategori", "verifikasi", "percakapan", "audit"]) {
      expect(admin).toContain(`href="/admin/${alamat}"`);
    }
    const ditandai = admin.match(/<a [^>]*aria-current="page"[^>]*>/g);
    expect(ditandai).toHaveLength(1);
    expect(ditandai![0]).toContain('href="/admin/kategori"');
  });

  it("menu akun menampilkan nama pendek, peran, email lengkap, dan jalan keluar", () => {
    expect(sivitas).toContain(">105229901<");
    expect(sivitas).toContain(">Sivitas<");
    expect(admin).toContain(">Admin<");
    expect(sivitas).toContain("105229901@student.contoh.ac.id");
    expect(sivitas).toContain('href="/akun/sesi"');
    // Keluar mengubah keadaan, jadi formulir POST, bukan tautan.
    expect(sivitas).toMatch(/<form[^>]*>.*Sign out.*<\/form>/);
  });

  it("tombol di bilah atas membuka panel yang sama", () => {
    const sasaran = sivitas.match(/popoverTarget="([^"]+)"[^>]*aria-label="Open menu"/i)?.[1];
    expect(sasaran).toBeTruthy();
    expect(sivitas).toContain(`id="${sasaran}" popover="auto"`);
  });
});
