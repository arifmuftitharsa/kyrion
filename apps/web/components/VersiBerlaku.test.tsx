import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { hitungMasaBerlaku } from "@/lib/domain/versi";
import type { Version } from "@/lib/types";
import VersiBerlaku from "./VersiBerlaku";

const versi = (id: string, effectiveDate: string, fileSize: number | null = 100): Version => ({
  id,
  versionNumber: id,
  effectiveDate,
  status: "SAH",
  fileSize,
});
const tautanBerkas = (id: string) => `/x/${id}/berkas`;

const tampil = (versions: Version[], admin: boolean) =>
  renderToStaticMarkup(
    <VersiBerlaku
      masa={hitungMasaBerlaku(versions, "2026-12-24")}
      today="2026-12-24"
      tautanBerkas={admin ? tautanBerkas : undefined}
    />,
  );
const DUA = [versi("2025", "2025-08-01"), versi("2027", "2027-08-01")];

describe("VersiBerlaku", () => {
  it("menyebut versi yang berlaku, bukan yang mendatang", () => {
    expect(tampil(DUA, false)).toMatch(/<h2[^>]*>Versi 2025<\/h2>/);
    expect(tampil(DUA, false)).not.toMatch(/<h2[^>]*>Versi 2027<\/h2>/);
  });

  it("Admin mengunduh berkasnya; Sivitas diarahkan bertanya", () => {
    expect(tampil(DUA, true)).toMatch(/<a href="\/x\/2025\/berkas"[^>]*>.*Download PDF<\/a>/);
    expect(tampil(DUA, true)).not.toContain("Ask a question");
    expect(tampil(DUA, false)).toMatch(/<a [^>]*href="\/tanya"[^>]*>.*Ask a question<\/a>/);
    expect(tampil(DUA, false)).not.toContain("Download PDF");
  });

  it("versi tanpa berkas tidak menawarkan unduhan", () => {
    expect(tampil([versi("2025", "2025-08-01", null)], true)).not.toContain("Download PDF");
  });

  it("belum ada yang berlaku: menyebut kapan versi pertama mulai", () => {
    const html = tampil([versi("2028", "2028-08-01"), versi("2027", "2027-08-01")], false);
    expect(html).toContain("Belum ada versi berlaku hari ini");
    expect(html).toContain('dateTime="2027-08-01"');
    expect(html).not.toContain("Ask a question");
  });
});
