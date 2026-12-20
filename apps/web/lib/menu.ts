// Pemilihan menu header menurut peran. Murni; hanya tampilan, bukan otorisasi.
import type { Tautan } from "@/components/TautanNav";

const daftar: Tautan = { href: "/", label: "Daftar Regulasi" };
const tanya: Tautan = { href: "/tanya", label: "Tanya" };
const sesi: Tautan = { href: "/akun/sesi", label: "Sesi" };

export function pilihMenu(peran: "ADMIN" | "SIVITAS" | null): { tautan: Tautan[]; bisaKeluar: boolean } {
  if (peran === "ADMIN") {
    return {
      tautan: [
        daftar,
        tanya,
        { href: "/admin/regulasi", label: "Kelola Regulasi" },
        { href: "/admin/verifikasi", label: "Periksa Berkas" },
        { href: "/admin/percakapan", label: "Percakapan" },
        { href: "/admin/audit", label: "Log audit" },
        sesi,
      ],
      bisaKeluar: true,
    };
  }
  if (peran === "SIVITAS") return { tautan: [daftar, tanya, sesi], bisaKeluar: true };
  return { tautan: [{ href: "/masuk", label: "Masuk" }], bisaKeluar: false };
}
