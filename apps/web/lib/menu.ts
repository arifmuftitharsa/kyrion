// Isi menu dan penanda halaman aktif. Murni; hanya tampilan, bukan otorisasi.
import type { NamaIkon } from "@/components/Ikon";

export interface ItemMenu {
  href: string;
  label: string;
  ikon: NamaIkon;
}

/** Percakapan baru. */
export const ALAMAT_TANYA = "/tanya";

export const MENU_UTAMA: ItemMenu[] = [
  { href: ALAMAT_TANYA, label: "New chat", ikon: "square-pen" },
  { href: "/", label: "Regulations", ikon: "book-open" },
];

export const MENU_ADMIN: ItemMenu[] = [
  { href: "/admin/regulasi", label: "Manage regulations", ikon: "files" },
  { href: "/admin/kategori", label: "Categories", ikon: "tags" },
  { href: "/admin/verifikasi", label: "Verify file", ikon: "shield-check" },
  { href: "/admin/percakapan", label: "User chats", ikon: "messages-square" },
  { href: "/admin/audit", label: "Audit log", ikon: "scroll-text" },
];

/** Menu dengan alamat `href` menyala di halaman `jalur`? */
export function menuAktif(href: string, jalur: string): boolean {
  if (jalur === href) return true;
  if (href === ALAMAT_TANYA) return false; // percakapan lama punya barisnya sendiri
  return jalur.startsWith(href === "/" ? "/regulasi/" : `${href}/`);
}
