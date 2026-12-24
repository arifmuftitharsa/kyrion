import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Ikon from "./Ikon";

// Nama aksi datang dari teks atau aria-label tombolnya; ikon yang ikut dibacakan hanya mengulang.
it("disembunyikan dari pembaca layar dan mengikuti ukuran yang diminta", () => {
  const html = renderToStaticMarkup(<Ikon nama="menu" ukuran={20} />);
  expect(html).toMatch(/^<svg [^>]*aria-hidden="true"/);
  expect(html).toContain('width="20"');
  expect(html).toContain('stroke="currentColor"');
});
