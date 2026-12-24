import type { Metadata } from "next";
import Halaman from "@/components/Halaman";
import Kosong from "@/components/Kosong";
import TautanTombol from "@/components/TautanTombol";

// Root layout tidak memakai title.template, jadi judul ditulis lengkap.
export const metadata: Metadata = { title: "Halaman tidak ditemukan | Kyrion" };

// Dipakai untuk alamat yang tidak ada dan untuk halaman yang ditolak penjaga: keduanya sengaja sama.
export default function NotFound() {
  return (
    <Halaman>
      <Kosong
        halaman
        ikon="text-search"
        judul="Halaman tidak ditemukan"
        aksi={<TautanTombol href="/">Regulations</TautanTombol>}
      >
        Alamatnya salah, atau halaman ini tidak dapat dibuka dengan akun Anda.
      </Kosong>
    </Halaman>
  );
}
