import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import LogoKyrion from "./LogoKyrion";

// Logo menggantikan teks "Kyrion" pada tautan beranda, jadi namanya harus tetap diumumkan pembaca layar.
it("diumumkan sebagai gambar bernama Kyrion", () => {
  expect(renderToStaticMarkup(<LogoKyrion />)).toMatch(/^<svg [^>]*role="img"[^>]*aria-label="Kyrion"/);
});
