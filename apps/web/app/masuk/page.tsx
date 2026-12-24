import type { Metadata } from "next";
import { redirect } from "next/navigation";
import FormMasuk from "@/components/FormMasuk";
import LogoKyrion from "@/components/LogoKyrion";
import { KAIT } from "@/components/SimbolKyrion";
import { bacaSesi } from "@/lib/sesi";

export const metadata: Metadata = { title: "Sign in | Kyrion" };

/** Potongan besar simbol Kyrion di separuh kanan layar lebar. */
function Hiasan() {
  return (
    <div aria-hidden="true" className="relative hidden overflow-hidden bg-ink lg:block">
      <svg
        viewBox="-16.2 -16.2 32.4 32.4"
        className="absolute top-1/2 left-1/2 h-auto w-3/2 max-w-none -translate-x-[34%] -translate-y-1/2"
      >
        <g fill="#fff" opacity={0.14}>
          <path d={KAIT} transform="rotate(45)" />
          <path d={KAIT} transform="rotate(225)" />
        </g>
        {/* Biru logo yang diterangkan untuk latar gelap. */}
        <g fill="#2f62ff">
          <path d={KAIT} transform="rotate(135)" />
          <path d={KAIT} transform="rotate(315)" />
        </g>
      </svg>
    </div>
  );
}

export default async function MasukPage() {
  const sesi = await bacaSesi();
  if (sesi) redirect(sesi.role === "ADMIN" ? "/admin/regulasi" : "/");

  return (
    <div data-halaman-masuk className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
      <div className="grid grid-cols-1 grid-rows-[auto_1fr] px-4 py-5 md:px-8 md:py-7">
        <LogoKyrion tinggi={26} />
        <div className="w-full max-w-92 justify-self-center pt-[12vh] pb-8 md:self-center md:pt-8">
          <FormMasuk />
        </div>
      </div>
      <Hiasan />
    </div>
  );
}
