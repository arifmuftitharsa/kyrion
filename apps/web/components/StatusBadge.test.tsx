import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StatusBadge from "./StatusBadge";

const teks = (elemen: React.ReactNode) => renderToStaticMarkup(elemen).replace(/<[^>]+>/g, "");

describe("StatusBadge", () => {
  it.each([
    ["DRAF", "Draf"],
    ["SAH", "Sah"],
    ["DIGANTIKAN", "Digantikan"],
    ["DIBATALKAN", "Dibatalkan"],
  ] as const)("%s ditulis %s", (status, label) => {
    expect(teks(<StatusBadge status={status} />)).toBe(label);
  });

  it("versi yang berlaku disebut Berlaku hari ini, bukan Sah", () => {
    expect(teks(<StatusBadge status="SAH" berlaku />)).toBe("Berlaku hari ini");
  });

  it("keempat status dibedakan ikonnya, bukan hanya warnanya", () => {
    const ikon = (["DRAF", "SAH", "DIGANTIKAN", "DIBATALKAN"] as const).map(
      (status) => renderToStaticMarkup(<StatusBadge status={status} />).match(/<svg.*<\/svg>/)?.[0],
    );
    expect(new Set(ikon).size).toBe(4);
  });
});
