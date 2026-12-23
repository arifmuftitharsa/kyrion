import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import FormMasuk from "./FormMasuk";

// Tanpa DOM: state langkah dipaksa ke "kode" agar formulir kode bisa dirender statis.
vi.mock("react", async (asli) => {
  const react = await asli<typeof import("react")>();
  return { ...react, useState: (awal: unknown) => react.useState(awal === "email" ? "kode" : awal) };
});

describe("FormMasuk langkah kode", () => {
  it("meminta kode 8 digit", () => {
    const html = renderToStaticMarkup(<FormMasuk />);
    expect(html).toContain('pattern="[0-9]{8}"');
    expect(html).toContain('maxLength="8"');
    expect(html).toContain("Kode 8 digit");
  });
});
