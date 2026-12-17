import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catatKejadian, samarkanEmail, type DataKejadian } from "./keamanan";

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

const keluaran = () => warn.mock.calls[0][0] as string;

describe("samarkanEmail", () => {
  it("menyembunyikan bagian lokal dan mempertahankan domain", () => {
    expect(samarkanEmail("budi.lab@student.universitaspertamina.ac.id")).toBe(
      "b***@student.universitaspertamina.ac.id",
    );
  });

  it("tanpa '@' menjadi '***'", () => {
    expect(samarkanEmail("bukan-email")).toBe("***");
  });
});

describe("catatKejadian", () => {
  it("menulis tepat satu baris JSON valid dengan waktu dan jenis", () => {
    catatKejadian("login_gagal", { alasan: "kode_salah" });

    expect(warn).toHaveBeenCalledTimes(1);
    const baris = keluaran();
    expect(baris).not.toContain("\n");
    const obj = JSON.parse(baris);
    expect(obj.jenis).toBe("login_gagal");
    expect(new Date(obj.waktu).toISOString()).toBe(obj.waktu);
  });

  it("membuang kunci di luar allowlist", () => {
    const data = {
      alasan: "kode_salah",
      email: "budi.lab@student.universitaspertamina.ac.id",
      otp: "482913",
      token: "tok-rahasia-xyz",
      cookie: "sesi=cookie-rahasia-abc",
    } as unknown as DataKejadian["login_gagal"];

    catatKejadian("login_gagal", data);

    const baris = keluaran();
    for (const nilai of ["budi.lab@", "482913", "tok-rahasia-xyz", "cookie-rahasia-abc"]) {
      expect(baris).not.toContain(nilai);
    }
    expect(Object.keys(JSON.parse(baris)).sort()).toEqual(["alasan", "jenis", "waktu"]);
  });

  it("login_gagal: mencetak emailSamar, alasan, jalur", () => {
    catatKejadian("login_gagal", { emailSamar: "b***@x.id", alasan: "kode_salah", jalur: "/api/auth/sign-in" });

    expect(JSON.parse(keluaran())).toMatchObject({
      jenis: "login_gagal",
      emailSamar: "b***@x.id",
      alasan: "kode_salah",
      jalur: "/api/auth/sign-in",
    });
  });

  it("akses_ditolak: mencetak rute, metode, peran, userId", () => {
    catatKejadian("akses_ditolak", { rute: "/admin", metode: "GET", peran: "SIVITAS", userId: "u-1" });

    expect(JSON.parse(keluaran())).toMatchObject({
      jenis: "akses_ditolak",
      rute: "/admin",
      metode: "GET",
      peran: "SIVITAS",
      userId: "u-1",
    });
  });

  it("asisten_gagal: hanya permintaanId dan kode, isi percakapan dan token dibuang", () => {
    const data = {
      permintaanId: "p-1",
      kode: "jaringan",
      pertanyaan: "isi pertanyaan",
      jawaban: "isi jawaban",
      userId: "u-1",
      token: "tok-rahasia-xyz",
    } as unknown as DataKejadian["asisten_gagal"];

    catatKejadian("asisten_gagal", data);

    const { waktu, ...isi } = JSON.parse(keluaran());
    expect(waktu).toBeTruthy();
    expect(isi).toEqual({ jenis: "asisten_gagal", permintaanId: "p-1", kode: "jaringan" });
  });
});
