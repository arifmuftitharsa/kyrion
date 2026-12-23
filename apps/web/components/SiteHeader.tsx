import { Suspense } from "react";
import Link from "next/link";
import { keluar } from "@/app/masuk/actions";
import LogoKyrion from "@/components/LogoKyrion";
import TautanNav, { type Tautan } from "@/components/TautanNav";
import { pilihMenu } from "@/lib/menu";
import { bacaSesi } from "@/lib/sesi";
import { focusRing } from "@/lib/styles";

// Hanya tampilan: otorisasi tetap di wajibAdmin() pada setiap halaman dan action admin.
export default async function SiteHeader() {
  const sesi = await bacaSesi();
  const { tautan: navItems, bisaKeluar } = pilihMenu(sesi?.role ?? null);

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/"
          className={`w-fit rounded ${focusRing}`}
        >
          <LogoKyrion />
        </Link>
        {/* aria-label membedakan navigasi utama dari <nav> lain (mis. filter kategori). */}
        <nav aria-label="Navigasi utama" className="flex flex-wrap items-center gap-4">
          <Suspense fallback={<TautanPolos tautan={navItems} />}>
            <TautanNav tautan={navItems} />
          </Suspense>
          {/* Keluar lewat POST (Server Action), bukan tautan GET. */}
          {bisaKeluar && (
            <form action={keluar}>
              <button
                type="submit"
                className={`rounded font-medium text-slate-700 underline-offset-4 hover:text-blue-800 hover:underline ${focusRing}`}
              >
                Keluar
              </button>
            </form>
          )}
        </nav>
      </div>
    </header>
  );
}

// Fallback: tautan yang sama tanpa penanda halaman aktif.
function TautanPolos({ tautan }: { tautan: Tautan[] }) {
  return (
    <ul className="flex flex-wrap gap-4">
      {tautan.map((t) => (
        <li key={t.href}>
          <Link
            href={t.href}
            className={`rounded font-medium text-slate-700 underline-offset-4 hover:text-blue-800 hover:underline ${focusRing}`}
          >
            {t.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}