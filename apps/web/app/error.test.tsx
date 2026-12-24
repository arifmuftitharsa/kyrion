import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Galat from "./error";

const tampil = (error: unknown) => renderToStaticMarkup(<Galat error={error} retry={vi.fn()} />);

describe("halaman galat", () => {
  it("menyebut kode untuk dicocokkan dengan log server, bukan isi galatnya", () => {
    const html = tampil(Object.assign(new Error("password=rahasia"), { digest: "2841907733" }));
    expect(html).toContain("2841907733");
    expect(html).not.toContain("rahasia");
    expect(html).toContain("Try again");
  });

  it("tanpa kode tetap memberi langkah berikutnya", () => {
    const html = tampil("bukan Error");
    expect(html).toContain("Coba lagi sebentar lagi.");
    expect(html).not.toContain("kode");
  });
});
