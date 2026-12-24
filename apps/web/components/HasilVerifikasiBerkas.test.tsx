import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import HasilVerifikasiBerkas from "./HasilVerifikasiBerkas";

const versi = { regulasi: "Aturan Uji", nomorVersi: "2", tanggalBerlaku: "2025-01-01" };

describe("HasilVerifikasiBerkas (F-33)", () => {
  it("hasil dinyatakan dengan kata, beserta versi yang cocok", () => {
    const html = renderToStaticMarkup(
      <HasilVerifikasiBerkas hasil={[{ hasil: "asli-sah", alasan: "berlaku", versi: { ...versi, status: "SAH" } }]} />,
    );
    expect(html).toMatch(/<h2[^>]*>Asli dan sah<\/h2>/);
    expect(html).toContain("Berkas asli dan sah: versi ini berlaku saat ini.");
    for (const isi of ["Aturan Uji", "1 Januari 2025", ">Sah<"]) expect(html).toContain(isi);
  });

  it("berkas yang tidak dikenal tampil tanpa rincian versi", () => {
    const html = renderToStaticMarkup(
      <HasilVerifikasiBerkas hasil={[{ hasil: "tidak-cocok", alasan: "berkas-tidak-dikenal" }]} />,
    );
    expect(html).toMatch(/<h2[^>]*>Tidak cocok<\/h2>/);
    expect(html).not.toContain("<dl");
  });

  it("status versi hanya tampil bila diketahui", () => {
    const html = renderToStaticMarkup(
      <HasilVerifikasiBerkas hasil={[{ hasil: "tidak-cocok", alasan: "integritas-gagal", versi }]} />,
    );
    expect(html).toContain("Aturan Uji");
    expect(html).not.toContain("Status");
  });
});
