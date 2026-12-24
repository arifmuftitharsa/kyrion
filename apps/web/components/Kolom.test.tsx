import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Kolom from "./Kolom";

const tampil = (isi: { opsional?: boolean; bantu?: string; galat?: string }) =>
  renderToStaticMarkup(
    <Kolom id="email" label="Email kampus" {...isi}>
      {(atribut) => <input {...atribut} name="email" />}
    </Kolom>,
  );

describe("Kolom", () => {
  it("label menunjuk ke isiannya", () => {
    expect(tampil({})).toContain('<label for="email"');
    expect(tampil({})).toContain('<input id="email"');
  });

  it("isian yang boleh kosong diberi tanda di labelnya", () => {
    expect(tampil({ opsional: true })).toMatch(/<label[^>]*>Email kampus<span[^>]*> \(opsional\)<\/span><\/label>/);
    expect(tampil({})).not.toContain("opsional");
  });

  it("tanpa galat, isian hanya menunjuk ke petunjuknya dan tidak ditandai salah", () => {
    const html = tampil({ bantu: "Untuk mahasiswa." });
    expect(html).toContain('aria-describedby="email-bantu"');
    expect(html).toMatch(/<p id="email-bantu"[^>]*>Untuk mahasiswa\.<\/p>/);
    expect(html).not.toContain("aria-invalid");
  });

  it("galat menandai isian salah dan dibacakan bersama petunjuknya", () => {
    const html = tampil({ bantu: "Untuk mahasiswa.", galat: "Gunakan email kampus." });
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="email-bantu email-galat"');
    expect(html).toMatch(/<p id="email-galat"/);
  });

  it("tanpa petunjuk dan galat, tidak menunjuk ke mana pun", () => {
    expect(tampil({})).not.toContain("aria-describedby");
  });

  it.each([
    ["Nama wajib diisi", "Nama wajib diisi."],
    ["Percobaan habis. Minta kode baru.", "Percobaan habis. Minta kode baru."],
  ])("galat %j selalu diakhiri satu titik", (galat, tampilan) => {
    expect(tampil({ galat })).toContain(`</span>${tampilan}</p>`);
  });
});
