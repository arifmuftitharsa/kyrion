import Link from "next/link";
import { keluar } from "@/app/masuk/actions";
import Ikon from "@/components/Ikon";
import Laci from "@/components/Laci";
import LogoKyrion from "@/components/LogoKyrion";
import Menu from "@/components/Menu";
import TautanPanel from "@/components/TautanPanel";
import { MENU_ADMIN, MENU_UTAMA, type ItemMenu } from "@/lib/menu";
import type { SesiPengguna } from "@/lib/sesi";
import { KELAS_TOMBOL_IKON } from "@/lib/styles";

const ID_PANEL = "panel";

function DaftarMenu({ isi }: { isi: ItemMenu[] }) {
  return (
    <ul>
      {isi.map((m) => (
        <li key={m.href}>
          <TautanPanel href={m.href}>
            <Ikon nama={m.ikon} />
            <span className="truncate">{m.label}</span>
          </TautanPanel>
        </li>
      ))}
    </ul>
  );
}

function MenuAkun({ email, admin }: { email: string; admin: boolean }) {
  return (
    <Menu
      className="flex min-h-12 w-full items-center gap-2.5 rounded-lg px-2 py-1 text-left text-sm hover:bg-fill-2"
      kelasMenu="md:w-[anchor-size(width)] md:min-w-0 md:[position-area:block-start]"
      pemicu={
        <>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-white">
            <Ikon nama="user" ukuran={16} />
          </span>
          <span className="sr-only" lang="en">Account menu</span>
          <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate font-medium">{email.split("@")[0]}</span>
            <span className="text-xs text-ink-3">{admin ? "Admin" : "Sivitas"}</span>
          </span>
          <Ikon nama="ellipsis" />
        </>
      }
    >
      <p className="px-2.5 pt-1.5 pb-2 text-xs wrap-anywhere text-ink-2">{email}</p>
      <Link href="/akun/sesi">
        <Ikon nama="monitor-smartphone" />
        Active sessions
      </Link>
      <hr className="mx-1 my-1.5 border-line" />
      {/* Keluar mengubah keadaan, jadi POST lewat Server Action, bukan tautan GET. */}
      <form action={keluar}>
        <button type="submit">
          <Ikon nama="log-out" />
          Sign out
        </button>
      </form>
    </Menu>
  );
}

/**
 * Bilah atas (di bawah 1024 px) dan panel menu untuk pengguna yang sudah masuk.
 * Hanya tampilan: otorisasi tetap di wajibMasuk() dan wajibAdmin() pada setiap halaman dan aksi.
 */
export default function Kerangka({ email, role }: Pick<SesiPengguna, "email" | "role">) {
  const admin = role === "ADMIN";

  return (
    <>
      <header
        data-kerangka
        className={
          "sticky top-0 z-10 flex h-14 items-center gap-1 border-b border-line bg-surface/95 px-1.5 lg:hidden"
        }
      >
        <button type="button" popoverTarget={ID_PANEL} aria-label="Open menu" lang="en" className={KELAS_TOMBOL_IKON}>
          <Ikon nama="menu" ukuran={20} />
        </button>
        <div className="flex min-w-0 flex-1 justify-center">
          <LogoKyrion tinggi={20} />
        </div>
        <Link href="/tanya" aria-label="New chat" lang="en" className={KELAS_TOMBOL_IKON}>
          <Ikon nama="square-pen" ukuran={20} />
        </Link>
      </header>

      <Laci id={ID_PANEL}>
        <div className="flex h-14 shrink-0 items-center justify-between pr-2 pl-4.5">
          <Link href="/" className="flex min-h-kontrol items-center">
            <LogoKyrion tinggi={23} />
          </Link>
          <button
            type="button"
            popoverTarget={ID_PANEL}
            popoverTargetAction="hide"
            autoFocus
            aria-label="Close menu"
            lang="en"
            className={`${KELAS_TOMBOL_IKON} lg:hidden`}
          >
            <Ikon nama="x" ukuran={20} />
          </button>
        </div>

        <nav
          aria-label="Main"
          lang="en"
          className={
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pt-1 pb-4 [scrollbar-width:thin]"
          }
        >
          <DaftarMenu isi={MENU_UTAMA} />
          {admin && (
            <>
              <p className="mx-2 mt-5 mb-1 text-xs font-medium text-ink-3">Admin</p>
              <DaftarMenu isi={MENU_ADMIN} />
            </>
          )}
        </nav>

        <div className="shrink-0 border-t border-line px-2.5 py-2">
          <MenuAkun email={email} admin={admin} />
        </div>
      </Laci>
    </>
  );
}
