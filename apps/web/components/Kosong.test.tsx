import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Kosong from "./Kosong";

it("di dalam halaman judulnya h2; sebagai seluruh halaman judulnya h1", () => {
  const isi = { ikon: "text-search", judul: "Tidak ada yang cocok", children: "Coba kata lain." } as const;
  expect(renderToStaticMarkup(<Kosong {...isi} />)).toMatch(/<h2[^>]*>Tidak ada yang cocok<\/h2>/);
  expect(renderToStaticMarkup(<Kosong {...isi} halaman />)).toMatch(/<h1[^>]*>Tidak ada yang cocok<\/h1>/);
});
