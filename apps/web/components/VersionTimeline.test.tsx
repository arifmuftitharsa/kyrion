import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import VersionTimeline from "@/components/VersionTimeline";
import { hitungMasaBerlaku } from "@/lib/domain/versi";
import type { Version } from "@/lib/types";

const versi = (versionNumber: string, effectiveDate: string, fileSize: number | null = 100): Version => ({
  id: `id-${versionNumber}`,
  versionNumber,
  effectiveDate,
  status: "SAH",
  fileSize,
});

const tampil = (versions: Version[], tautanBerkas?: (id: string) => string) =>
  renderToStaticMarkup(
    <VersionTimeline masa={hitungMasaBerlaku(versions, "2026-12-24")} tautanBerkas={tautanBerkas} />,
  );
const teks = (html: string) => (html.match(/<li.*?<\/li>/g) ?? []).map((li) => li.replace(/<[^>]+>/g, " ").trim());

describe("VersionTimeline", () => {
  it("menulis rentang berlaku setiap versi, terbaru lebih dulu", () => {
    const [nanti, kini, lalu] = teks(
      tampil([versi("2024", "2024-08-01"), versi("2025", "2025-08-01"), versi("2027", "2027-08-01")]),
    );
    expect(nanti).toMatch(/^Versi 2027.*Mulai berlaku\s+1 Agustus 2027$/);
    expect(kini).toMatch(/^Versi 2025.*Berlaku hari ini\s+1 Agustus 2025\s+–\s+31 Juli 2027$/);
    expect(lalu).toMatch(/^Versi 2024.*1 Agustus 2024\s+–\s+31 Juli 2025$/);
  });

  it("versi yang berlaku tanpa pengganti ditulis sampai sekarang", () => {
    expect(teks(tampil([versi("2025", "2025-08-01")]))[0]).toMatch(/1 Agustus 2025\s+– sekarang$/);
  });
});

describe("VersionTimeline: tautan unduh menurut prop tautanBerkas", () => {
  it("tanpa tautanBerkas: tidak ada tautan unduh", () => {
    const html = tampil([versi("a", "2026-01-01")]);
    expect(html).not.toContain("Download PDF");
    expect(html).not.toContain("/berkas");
  });

  it("dengan tautanBerkas: tautannya bernama lengkap, karena yang terlihat hanya ikon", () => {
    const html = tampil([versi("a", "2026-01-01")], (id) => `/x/${id}/berkas`);
    expect(html).toContain('href="/x/id-a/berkas"');
    expect(html).toContain('aria-label="Download PDF, a"');
  });

  it("versi tanpa berkas (fileSize null): tidak ada tautan walau tautanBerkas ada", () => {
    expect(tampil([versi("a", "2026-01-01", null)], (id) => `/x/${id}/berkas`)).not.toContain("/berkas");
  });
});
