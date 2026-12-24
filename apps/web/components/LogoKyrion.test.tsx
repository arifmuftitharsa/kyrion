import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import LogoKyrion from "./LogoKyrion";

// Logo menggantikan teks "Kyrion" pada tautan beranda, jadi namanya harus tetap diumumkan pembaca layar.
it("diumumkan sebagai gambar bernama Kyrion", () => {
  expect(renderToStaticMarkup(<LogoKyrion />)).toMatch(/^<svg [^>]*role="img"[^>]*aria-label="Kyrion"/);
});

it("lebar mengikuti tinggi dengan perbandingan tetap", () => {
  expect(renderToStaticMarkup(<LogoKyrion tinggi={20} />)).toMatch(/width="100" height="20"/);
});
