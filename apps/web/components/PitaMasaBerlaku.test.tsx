import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { hitungMasaBerlaku } from "@/lib/domain/versi";
import type { Version } from "@/lib/types";
import PitaMasaBerlaku from "./PitaMasaBerlaku";

const versi = (versionNumber: string, effectiveDate: string): Version => ({
  id: versionNumber,
  versionNumber,
  effectiveDate,
  status: "SAH",
  fileSize: null,
});

const tampil = (versions: Version[], today = "2026-12-24") =>
  renderToStaticMarkup(<PitaMasaBerlaku masa={hitungMasaBerlaku(versions, today)} today={today} />);
const letak = (html: string) => Number(html.match(/--letak:([\d.]+)%/)?.[1]);

const TAHUNAN = ["2022", "2023", "2024", "2025", "2026", "2027", "2028", "2029"].map((t) => versi(t, `${t}-08-01`));

describe("PitaMasaBerlaku", () => {
  it("urut dari yang lama, paling banyak dua versi sebelum dan sesudah yang berlaku", () => {
    const nomor = tampil(TAHUNAN).match(/(?<=>)20\d\d(?=<)/g);
    expect(nomor).toEqual(["2024", "2025", "2026", "2027", "2028"]);
  });

  it("Hari ini diletakkan menurut bagian masa berlaku yang sudah lewat", () => {
    const versions = [versi("lama", "2024-01-01"), versi("kini", "2025-01-01"), versi("nanti", "2027-01-01")];
    expect(letak(tampil(versions, "2025-01-01"))).toBe(0);
    expect(letak(tampil(versions, "2026-01-01"))).toBe(50);
    expect(letak(tampil(versions, "2026-12-31"))).toBeCloseTo(99.9, 1);
  });

  it("versi berlaku yang belum punya pengganti digambar sampai setahun ke depan", () => {
    expect(letak(tampil([versi("lama", "2024-01-01"), versi("kini", "2025-12-24")]))).toBe(50);
  });

  it("disembunyikan dari pembaca layar, karena riwayat versi sudah menuliskannya", () => {
    expect(tampil(TAHUNAN)).toMatch(/^<ol aria-hidden="true"/);
  });

  it("tidak digambar bila hanya ada satu versi atau belum ada yang berlaku", () => {
    expect(tampil([versi("kini", "2025-01-01")])).toBe("");
    expect(tampil([versi("a", "2027-01-01"), versi("b", "2028-01-01")])).toBe("");
  });
});
