import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import TautanTombol from "./TautanTombol";
import Tombol from "./Tombol";

describe("Tombol", () => {
  it("berlabel Inggris secara bawaan; istilah resmi bisa memilih bahasa Indonesia", () => {
    expect(renderToStaticMarkup(<Tombol>Cancel</Tombol>)).toContain('lang="en"');
    expect(renderToStaticMarkup(<Tombol lang="id">Sahkan versi</Tombol>)).toContain('lang="id"');
    expect(renderToStaticMarkup(<TautanTombol href="/">Regulations</TautanTombol>)).toContain('lang="en"');
  });

  // Atribut disabled melepas fokus ke awal halaman saat permintaan berjalan.
  it("saat menunggu tetap bisa difokus: aria-disabled, bukan disabled", () => {
    const html = renderToStaticMarkup(<Tombol menunggu>Saving…</Tombol>);
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toMatch(/\sdisabled/);
    expect(renderToStaticMarkup(<Tombol>Save</Tombol>)).not.toContain('aria-disabled="');
  });

  it("bukan tombol kirim kecuali diminta", () => {
    expect(renderToStaticMarkup(<Tombol>Cancel</Tombol>)).toContain('type="button"');
    expect(renderToStaticMarkup(<Tombol type="submit">Save</Tombol>)).toContain('type="submit"');
  });
});
