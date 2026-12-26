import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

let folder: string;
let penyimpanan: typeof import("./penyimpanan");

// ROOT dihitung saat modul diimpor, jadi env diisi lebih dulu.
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "kyrion-simpan-"));
  vi.stubEnv("KYRION_STORAGE_DIR", folder);
  penyimpanan = await import("./penyimpanan");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(folder, { recursive: true, force: true });
});

describe("penyimpanan berkas", () => {
  it("menulis dengan nama buatan server, membacanya kembali, lalu menghapusnya", async () => {
    const isi = new TextEncoder().encode("%PDF-uji");
    const key = await penyimpanan.simpanBerkas(isi);
    expect(key).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(new Uint8Array(await penyimpanan.bacaBerkas(key))).toEqual(isi);
    await penyimpanan.hapusBerkas(key);
    await expect(penyimpanan.bacaBerkas(key)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it.each(["../rahasia.pdf", "/etc/passwd", "nama-dari-pengguna.pdf", ""])("menolak kunci %j", async (key) => {
    await expect(penyimpanan.bacaBerkas(key)).rejects.toThrow();
  });

  it("menghapus berkas yang sudah tidak ada bukan galat", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await penyimpanan.hapusBerkas(`${randomUUID()}.pdf`);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("gagal menghapus: tidak melempar, dan log tidak memuat lokasi berkas", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const key = `${randomUUID()}.pdf`;
    await mkdir(path.join(folder, key)); // unlink atas folder selalu gagal
    await penyimpanan.hapusBerkas(key);
    expect(log).toHaveBeenCalledExactlyOnceWith(
      `hapusBerkas gagal (berkas yatim): ${key}:`,
      expect.stringMatching(/^Error E[A-Z]+$/),
    );
    log.mockRestore();
  });
});
