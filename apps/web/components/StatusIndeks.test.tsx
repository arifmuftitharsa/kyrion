import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StatusIndeks from "./StatusIndeks";

describe("StatusIndeks (F-44 butir 1)", () => {
  it.each([
    ["MENUNGGU", "Indeks: menunggu"],
    ["BERJALAN", "Indeks: diproses"],
    ["SELESAI", "Indeks: selesai"],
  ] as const)("%s tampil sebagai %j", (status, teks) => {
    expect(renderToStaticMarkup(<StatusIndeks indeks={{ status, failureReason: null }} />)).toContain(teks);
  });

  it("GAGAL menyebut alasannya dengan kata", () => {
    const html = renderToStaticMarkup(
      <StatusIndeks indeks={{ status: "GAGAL", failureReason: "tag-integritas-tidak-cocok" }} />,
    );
    expect(html).toContain("Indeks: gagal, tag integritas tidak cocok");
  });

  it("versi yang belum masuk antrean (Draf, Dibatalkan) tidak menampilkan apa pun", () => {
    expect(renderToStaticMarkup(<StatusIndeks indeks={null} />)).toBe("");
  });
});
