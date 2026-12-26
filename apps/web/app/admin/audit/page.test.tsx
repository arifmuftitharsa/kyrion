import { prerender } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findActiveUserById } from "@/lib/data/users";
import HalamanAudit from "./page";

// Penjaga (wajibAdmin) dan lib/data/audit dipakai asli; hanya sumber sesi, next/*, dan Prisma ditiru.
const h = vi.hoisted(() => ({ getSession: vi.fn(), findMany: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
}));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession: h.getSession } }) }));
vi.mock("@/lib/data/users", () => ({ findActiveUserById: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ getPrisma: () => ({ auditLog: { findMany: h.findMany } }) }));

function entri(n: number, ubah: object = {}) {
  return {
    id: `e${n}`,
    createdAt: new Date(Date.UTC(2026, 11, 20, 3, 0, n)),
    action: "BUKA_PERCAKAPAN",
    objectType: "conversation",
    objectId: `objek-${n}`,
    keterangan: `alasan-${n}`,
    actor: { email: "admin@contoh.invalid" },
    ...ubah,
  };
}

let tabel: ReturnType<typeof entri>[];

const sebagai = (role: "ADMIN" | "SIVITAS") =>
  vi.mocked(findActiveUserById).mockResolvedValue({ id: "u1", email: "a@contoh.invalid", role });
// prerender menunggu isi di balik Suspense; React menyisipkan komentar di antara potongan teks.
const render = async () => {
  const { prelude } = await prerender(await HalamanAudit());
  return (await new Response(prelude).text()).replaceAll("<!-- -->", "");
};

beforeEach(() => {
  vi.clearAllMocks();
  h.getSession.mockResolvedValue({ user: { id: "u1" }, session: { id: "s" } });
  sebagai("ADMIN");
  tabel = [entri(1), entri(2)];
  // Menerapkan urutan dan batas yang diminta, agar keduanya teruji lewat hasil render.
  h.findMany.mockImplementation(async ({ orderBy, take }) =>
    [...tabel]
      .sort((x, y) => (orderBy[0].createdAt === "desc" ? y.createdAt.getTime() - x.createdAt.getTime() : 0))
      .slice(0, take),
  );
});

describe("halaman /admin/audit", () => {
  it("anonim dialihkan dan Sivitas 404 tanpa membaca log", async () => {
    h.getSession.mockResolvedValueOnce(null);
    await expect(HalamanAudit()).rejects.toThrow("REDIRECT:/masuk");
    sebagai("SIVITAS");
    await expect(HalamanAudit()).rejects.toThrow("NOT_FOUND");
    expect(h.findMany).not.toHaveBeenCalled();
  });

  it("tiap entri: siapa melakukan apa dan alasannya, jam WIB, terbaru dulu", async () => {
    const html = await render();
    expect(html).toContain("20 Desember 2026");
    expect(html).toMatch(/<time dateTime="2026-12-20T03:00:02\.000Z"[^>]*>10\.00<\/time>/);
    expect(html).toMatch(/<strong[^>]*>admin<\/strong> membuka percakapan pengguna/);
    expect(html).toContain("Alasan: alasan-2");
    expect(html.indexOf("objek-2")).toBeLessThan(html.indexOf("objek-1"));
  });

  it("rinciannya memuat catatan asli: email pelaku, kode aksi, objek, dan waktu UTC", async () => {
    const html = await render();
    for (const isi of ["admin@contoh.invalid", "BUKA_PERCAKAPAN", "conversation", "objek-2"]) {
      expect(html).toMatch(new RegExp(`<dd[^>]*>${isi}</dd>`));
    }
  });

  // Jam WIB di baris dan jam UTC di rincian pernah disangka dua kejadian yang berbeda.
  it("waktu lengkap ditulis dalam WIB dan UTC, juga bila tanggalnya berbeda", async () => {
    tabel = [entri(1, { createdAt: new Date("2026-12-23T19:02:14Z") })];
    const html = await render();
    expect(html).toMatch(/Waktu WIB<\/dt><dd[^>]*>24 Des 2026, 02\.02\.14<\/dd>/);
    expect(html).toMatch(/Waktu UTC<\/dt><dd[^>]*>23 Des 2026, 19\.02\.14<\/dd>/);
  });

  it("paling banyak 200 entri terbaru", async () => {
    tabel = Array.from({ length: 201 }, (_, i) => entri(i));
    const html = await render();
    expect(html.match(/<li/g)).toHaveLength(200);
    expect(html).toContain(">objek-200<");
    expect(html).not.toContain(">objek-0<");
  });

  it("pelaku kosong (aksi sistem) dan keterangan kosong tidak membuat galat", async () => {
    tabel = [entri(1, { actor: null, keterangan: null, action: "GAGAL_VERIFIKASI" })];
    const html = await render();
    expect(html).toMatch(/<strong[^>]*>Sistem<\/strong> menemukan berkas yang gagal diverifikasi/);
    expect(html).not.toContain(">Pelaku<");
  });

  it("keterangan bertanda HTML tampil sebagai teks", async () => {
    tabel = [entri(1, { keterangan: "<img src=x onerror=alert(1)>" })];
    const html = await render();
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("keterangan sepanjang batasnya tampil utuh", async () => {
    const panjang = "alasan ".repeat(42);
    tabel = [entri(1, { keterangan: panjang })];
    expect(await render()).toContain(`Alasan: ${panjang}`);
  });

  it("tanpa tombol, form, atau input: baca saja", async () => {
    expect(await render()).not.toMatch(/<(button|form|input|textarea)/);
  });
});
