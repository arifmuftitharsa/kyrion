import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import StatusBadge from "./StatusBadge";

describe("StatusBadge", () => {
  it.each([
    ["DRAF", "Draf"],
    ["SAH", "Sah"],
    ["DIGANTIKAN", "Digantikan"],
    ["DIBATALKAN", "Dibatalkan"],
  ] as const)("%s ditulis %s", (status, label) => {
    expect(renderToStaticMarkup(<StatusBadge status={status} />)).toContain(`</svg>${label}</span>`);
  });

  it("versi yang berlaku disebut Berlaku hari ini, bukan Sah", () => {
    expect(renderToStaticMarkup(<StatusBadge status="SAH" berlaku />)).toContain("</svg>Berlaku hari ini</span>");
  });

  it("keempat status dibedakan ikonnya, bukan hanya warnanya", () => {
    const ikon = (["DRAF", "SAH", "DIGANTIKAN", "DIBATALKAN"] as const).map(
      (status) => renderToStaticMarkup(<StatusBadge status={status} />).match(/<svg.*<\/svg>/)?.[0],
    );
    expect(new Set(ikon).size).toBe(4);
  });
});
